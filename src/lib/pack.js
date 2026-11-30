import {
  OUTLINE_ATTRS,
  SVG_NS,
  serializeSvg,
  serializeSymbolBody,
  svgFromMarkup,
  unpackIcon,
} from "./svg/index.js";

let loading = null;
let packData = null;
let spriteEl = null;
const registered = new Set();

function ensureSprite() {
  if (spriteEl && spriteEl.isConnected) return spriteEl;
  spriteEl = document.getElementById("ei-sprite");
  if (spriteEl) return spriteEl;
  spriteEl = document.createElementNS(SVG_NS, "svg");
  spriteEl.id = "ei-sprite";
  spriteEl.setAttribute("aria-hidden", "true");
  spriteEl.style.cssText =
    "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";
  document.body.prepend(spriteEl);
  return spriteEl;
}

export async function loadPack() {
  if (packData) return packData;
  loading ??= fetch("/pack.json")
    .then((res) => {
      if (!res.ok) throw new Error("pack");
      return res.json();
    })
    .then((data) => {
      packData = data;
      return data;
    })
    .catch((err) => {
      loading = null;
      throw err;
    });
  return loading;
}

export function getPackedEntry(name) {
  return packData?.icons?.[name] ?? null;
}

export function getUnpackedIcon(name) {
  const entry = getPackedEntry(name);
  return entry ? unpackIcon(entry) : null;
}

export function renderIconSource(name, options) {
  const entry = getPackedEntry(name);
  return entry ? serializeSvg(entry, options) : null;
}

export function renderIconElement(name, options) {
  const src = renderIconSource(name, options);
  return src ? svgFromMarkup(src) : null;
}

function appendSymbols(names, icons) {
  const symbolsXml = names
    .map((name) => {
      const entry = icons[name];
      const viewBox = typeof entry === "object" && entry.v ? entry.v : "0 0 24 24";
      return `<symbol id="ei-${name}" viewBox="${viewBox}">${serializeSymbolBody(entry)}</symbol>`;
    })
    .join("");

  const parsed = svgFromMarkup(`<svg xmlns="${SVG_NS}">${symbolsXml}</svg>`);
  const frag = document.createDocumentFragment();
  for (const symbol of Array.from(parsed.children)) {
    frag.appendChild(document.importNode(symbol, true));
  }
  ensureSprite().appendChild(frag);
}

/**
 * Lazily parse and register a batch of <symbol> nodes into `#ei-sprite`
 * using ONE DOMParser XML parse per batch (falling back per-icon on error).
 */
export function registerSymbols(names) {
  const icons = packData?.icons;
  if (!icons) return;

  const missing = [];
  for (const name of names) {
    if (!registered.has(name) && icons[name] !== undefined) {
      registered.add(name);
      missing.push(name);
    }
  }
  if (!missing.length) return;

  try {
    appendSymbols(missing, icons);
  } catch {
    for (const name of missing) {
      try {
        appendSymbols([name], icons);
      } catch {}
    }
  }
}

/** Create a lightweight <svg><use href="#ei-name"/></svg> glyph element. */
export function createGlyph(name, className = "glyph") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", OUTLINE_ATTRS.fill);
  svg.setAttribute("stroke", OUTLINE_ATTRS.stroke);
  svg.setAttribute("stroke-width", OUTLINE_ATTRS["stroke-width"]);
  svg.setAttribute("stroke-linecap", OUTLINE_ATTRS["stroke-linecap"]);
  svg.setAttribute("stroke-linejoin", OUTLINE_ATTRS["stroke-linejoin"]);
  svg.setAttribute("aria-hidden", "true");

  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#ei-${name}`);
  svg.appendChild(use);
  return svg;
}
