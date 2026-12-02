import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseSvg, PRESENTATION_ATTRS } from "./src/lib/svg/index.js";

const check = process.argv.includes("--check");
const strictVariants = process.argv.includes("--strict-variants");
const sources = [
  ["outline", ""],
  ["filled", "-filled"],
];
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const errors = [];
const warnings = [];
const icons = {};

const list = (directory) => {
  const dirUrl = new URL(`./icons/${directory}/`, import.meta.url);
  if (!existsSync(dirUrl)) return [];
  return readdirSync(dirUrl).filter((file) => file.endsWith(".svg")).sort();
};
const baseFiles = list("outline");
const sourceFiles = sources.flatMap(([directory, suffix]) => {
  const files = list(directory);
  if (suffix) {
    if (strictVariants) {
      for (const file of baseFiles) {
        if (!files.includes(file)) errors.push(`${directory}/${file}: missing style variant`);
      }
    }
    for (const file of files) {
      if (!baseFiles.includes(file)) errors.push(`${directory}/${file}: missing base icon`);
    }
  }
  return files.map((file) => [directory, file, suffix]);
});

for (const [directory, file, suffix] of sourceFiles) {
  const name = file.slice(0, -4) + suffix;
  const dir = new URL(`./icons/${directory}/`, import.meta.url);
  const src = readFileSync(new URL(file, dir), "utf8");
  const fail = (m) => errors.push(`${directory}/${file}: ${m}`);
  const warn = (m) => warnings.push(`${directory}/${file}: ${m}`);
  if (Object.hasOwn(icons, name)) fail("duplicate name in icons.json");
  if (!NAME.test(name)) fail("name must be lowercase latin, digits, dashes");
  let parsed;
  try {
    parsed = parseSvg(src);
  } catch {
    fail("no <svg> root");
    continue;
  }
  const inner = parsed.body;
  if (parsed.viewBox !== "0 0 24 24") fail('viewBox must be "0 0 24 24"');
  if (/<(image|text|style|script|foreignObject|use|defs|symbol)\b/i.test(inner)) {
    fail("raster, text, style, script, <defs>, <symbol> and <use> are not allowed");
  }
  if (/(href|url\(\s*['"]?(?!#))/i.test(inner)) fail("external references are not allowed");
  if (/\bclass=|\bstyle=/.test(inner) || parsed.allAttrs.class || parsed.allAttrs.style) {
    warn("class/style attributes are ignored by the android converter");
  }
  if (parsed.hasTransform) warn("transform is not supported by the android converter, flatten the geometry");
  if (/<(linearGradient|radialGradient|filter|mask|clipPath)\b/i.test(inner)) {
    warn("gradients, masks and filters do not survive the android converter");
  }
  if (/\b(fill|stroke)="#(?!0{3,6}\b)[0-9a-f]{3,8}"/i.test(inner)) {
    warn("hardcoded colors, use currentColor so the app can tint the icon");
  }
  const pres = PRESENTATION_ATTRS
    .filter((key) => parsed.presAttrs[key] !== undefined)
    .map((key) => `${key}="${parsed.presAttrs[key]}"`);
  icons[name] = { body: pres.length ? `<g ${pres.join(" ")}>${inner}</g>` : inner };
}

const catalogDir = new URL("./catalog/", import.meta.url);
const catNames = new Set();
for (const file of readdirSync(catalogDir).filter((f) => f.endsWith(".json")).sort()) {
  const group = JSON.parse(readFileSync(new URL(file, catalogDir), "utf8"));
  for (const name of Object.keys(group)) {
    if (catNames.has(name)) errors.push(`catalog/${file}: duplicate entry "${name}"`);
    catNames.add(name);
  }
}
for (const name of Object.keys(icons)) {
  const baseName = name.replace(/-filled$/, "");
  if (!catNames.has(baseName)) errors.push(`catalog: missing entry for "${name}"`);
}
for (const name of catNames) {
  if (!Object.hasOwn(icons, name)) errors.push(`catalog: orphaned entry "${name}"`);
}

for (const w of warnings) console.warn("warn ", w);
for (const e of errors) console.error("error", e);
if (errors.length) process.exit(1);
if (check) {
  console.log(`ok, ${Object.keys(icons).length} icons`);
  process.exit(0);
}

const pack = {
  prefix: "entiny",
  info: { name: "entinyGram icons", author: { name: "entaytion" }, license: { title: "MIT", spdx: "MIT" } },
  width: 24,
  height: 24,
  icons,
};
writeFileSync(new URL("./icons.json", import.meta.url), JSON.stringify(pack) + "\n");
console.log(`icons.json, ${Object.keys(icons).length} icons`);
