import { watch } from "node:fs";
import { cp, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { STYLES, compose } from "../lib/compose.js";
import { OUTLINE_ATTRS, packIcon } from "../lib/svg/index.js";

const PACK_DIRS = ["outline", "fonts"];
const SAFE_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(svg|woff2)$/;
const ICON_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MIME = { svg: "image/svg+xml", woff2: "font/woff2" };

function send(res, status, type, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.end(body);
}

export function packFiles(rootUrl) {
  const root = fileURLToPath(rootUrl);
  const diskDir = (dir) => resolve(root, dir === "fonts" ? "fonts" : join("icons", dir));

  let cache = null;
  let watching = false;

  const ensureWatcher = () => {
    if (watching) return;
    watching = true;
    try {
      watch(diskDir("outline"), { persistent: false }, () => {
        cache = null;
      });
    } catch {}
  };

  const loadAll = async () => {
    ensureWatcher();
    cache ??= (async () => {
      const dir = diskDir("outline");
      const files = (await readdir(dir)).filter((f) => f.endsWith(".svg")).sort();
      const pairs = await Promise.all(
        files.map(async (f) => [f.slice(0, -4), (await readFile(resolve(dir, f), "utf8")).trim()])
      );
      const raw = Object.fromEntries(pairs);
      const packed = Object.fromEntries(pairs.map(([name, src]) => [name, packIcon(src)]));
      return {
        names: pairs.map(([name]) => name),
        raw,
        packed,
        namesJson: JSON.stringify({ styles: ["outline"], icons: pairs.map(([n]) => n) }),
        bundleJson: JSON.stringify({ outline: raw }),
        packJson: JSON.stringify({
          defaults: { viewBox: "0 0 24 24", ...OUTLINE_ATTRS },
          icons: packed,
        }),
      };
    })().catch((err) => {
      cache = null;
      throw err;
    });
    return cache;
  };

  const handleApi = async (url, res) => {
    const data = await loadAll();
    if (url.pathname === "/api/icons") {
      return send(res, 200, "application/json; charset=utf-8", data.namesJson);
    }
    const name = url.searchParams.get("name") ?? "";
    const style = STYLES[url.searchParams.get("style") ?? "outline"];
    if (!ICON_NAME.test(name) || !style) {
      return send(res, 400, "text/plain; charset=utf-8", "name and style are required, see /editor");
    }
    const entry = data.packed[name];
    if (!entry) {
      return send(res, 404, "text/plain; charset=utf-8", `icon not found: ${style}/${name}`);
    }
    const p = url.searchParams;
    return send(
      res,
      200,
      MIME.svg,
      compose(entry, {
        color: p.get("color") ?? undefined,
        bg: p.get("bg") ?? undefined,
        bgOpacity: p.get("opacity") ?? undefined,
        radius: p.get("radius") ?? undefined,
        scale: p.get("scale") ?? undefined,
        weight: p.get("weight") ?? undefined,
        size: p.get("size") ?? undefined,
      })
    );
  };

  return {
    name: "pack-files",
    hooks: {
      "astro:server:setup": ({ server }) => {
        server.middlewares.use(async (req, res, next) => {
          const url = new URL(req.url ?? "/", "http://localhost");
          if (url.pathname === "/pack.json") {
            return send(res, 200, "application/json; charset=utf-8", (await loadAll()).packJson);
          }
          if (url.pathname === "/bundle.json") {
            return send(res, 200, "application/json; charset=utf-8", (await loadAll()).bundleJson);
          }
          if (url.pathname === "/api/icon" || url.pathname === "/api/icons") {
            return handleApi(url, res);
          }
          const [, dir, file] = url.pathname.split("/");
          if (!PACK_DIRS.includes(dir) || !file || !SAFE_FILE.test(file)) return next();
          if (dir === "outline") {
            const raw = (await loadAll()).raw[file.slice(0, -4)];
            return raw ? send(res, 200, MIME.svg, raw) : next();
          }
          try {
            const path = resolve(diskDir(dir), file);
            if (!(await stat(path)).isFile()) return next();
            send(res, 200, MIME[file.split(".").pop()], await readFile(path));
          } catch {
            next();
          }
        });
      },
      "astro:build:done": async ({ dir }) => {
        const out = fileURLToPath(dir);
        const { bundleJson, packJson } = await loadAll();
        await Promise.all([
          writeFile(join(out, "pack.json"), packJson),
          writeFile(join(out, "bundle.json"), bundleJson),
          ...PACK_DIRS.map((name) => cp(diskDir(name), join(out, name), { recursive: true })),
        ]);
      },
    },
  };
}
