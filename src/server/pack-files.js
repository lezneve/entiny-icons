import { existsSync, watch } from "node:fs";
import { cp, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { STYLES, compose } from "../lib/compose.js";
import { OUTLINE_ATTRS, packIcon } from "../lib/svg/index.js";

const PACK_DIRS = ["outline", "filled", "fonts"];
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
    for (const dir of ["outline", "filled"]) {
      try {
        if (existsSync(diskDir(dir))) {
          watch(diskDir(dir), { persistent: false }, () => {
            cache = null;
          });
        }
      } catch {}
    }
  };

  const readStyleDir = async (dir) => {
    const full = diskDir(dir);
    if (!existsSync(full)) return [];
    const files = (await readdir(full)).filter((f) => f.endsWith(".svg")).sort();
    return Promise.all(
      files.map(async (f) => [f.slice(0, -4), (await readFile(resolve(full, f), "utf8")).trim()])
    );
  };

  const loadAll = async () => {
    ensureWatcher();
    cache ??= (async () => {
      const [outlinePairs, filledPairs] = await Promise.all([
        readStyleDir("outline"),
        readStyleDir("filled"),
      ]);
      const rawOutline = Object.fromEntries(outlinePairs);
      const rawFilled = Object.fromEntries(filledPairs);
      const packedOutline = Object.fromEntries(outlinePairs.map(([name, src]) => [name, packIcon(src)]));
      const packedFilled = Object.fromEntries(filledPairs.map(([name, src]) => [name, packIcon(src)]));
      return {
        names: outlinePairs.map(([name]) => name),
        raw: { outline: rawOutline, filled: rawFilled },
        packed: { outline: packedOutline, filled: packedFilled },
        namesJson: JSON.stringify({
          styles: ["outline", "filled"],
          icons: outlinePairs.map(([n]) => n),
          filled: filledPairs.map(([n]) => n),
        }),
        bundleJson: JSON.stringify({ outline: rawOutline, filled: rawFilled }),
        packJson: JSON.stringify({
          defaults: { viewBox: "0 0 24 24", ...OUTLINE_ATTRS },
          icons: packedOutline,
          filled: packedFilled,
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
    const entry = data.packed[style]?.[name];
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
          if (dir === "outline" || dir === "filled") {
            const raw = (await loadAll()).raw[dir]?.[file.slice(0, -4)];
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
          ...PACK_DIRS.filter((name) => existsSync(diskDir(name))).map((name) =>
            cp(diskDir(name), join(out, name), { recursive: true })
          ),
        ]);
      },
    },
  };
}
