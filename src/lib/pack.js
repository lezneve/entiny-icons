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

export function hasStyle(name, style = "outline") {
  return Boolean(style === "filled" ? packData?.filled?.[name] : packData?.icons?.[name]);
}

export function getPackedEntry(name, style = "outline") {
  if (style === "filled") return packData?.filled?.[name] ?? null;
  return packData?.icons?.[name] ?? null;
}

export function getUnpackedIcon(name, style = "outline") {
  const entry = getPackedEntry(name, style);
  return entry ? unpackIcon(entry) : null;
}

export function renderIconSource(name, options, style = "outline") {
  const entry = getPackedEntry(name, style);
  return entry ? serializeSvg(entry, options) : null;
}

export function renderIconElement(name, options, style = "outline") {
  const src = renderIconSource(name, options, style);
  return src ? svgFromMarkup(src) : null;
}

function appendSymbols(names, icons, prefix = "ei-") {
  const symbolsXml = names
    .map((name) => {
      const entry = icons[name];
      const viewBox = typeof entry === "object" && entry.v ? entry.v : "0 0 24 24";
      return `<symbol id="${prefix}${name}" viewBox="${viewBox}">${serializeSymbolBody(entry)}</symbol>`;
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
export function registerSymbols(names, style = "outline") {
  const icons = style === "filled" ? packData?.filled : packData?.icons;
  if (!icons) return;

  const prefix = style === "filled" ? "ei-filled-" : "ei-";
  const missing = [];
  for (const name of names) {
    const key = `${style}:${name}`;
    if (!registered.has(key) && icons[name] !== undefined) {
      registered.add(key);
      missing.push(name);
    }
  }
  if (!missing.length) return;

  try {
    appendSymbols(missing, icons, prefix);
  } catch {
    for (const name of missing) {
      try {
        appendSymbols([name], icons, prefix);
      } catch {}
    }
  }
}

/** Create a lightweight <svg><use href="#ei-name"/></svg> glyph element. */
export function createGlyph(name, className = "glyph", style = "outline") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 24 24");
  if (style === "filled") {
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("stroke", "none");
  } else {
    svg.setAttribute("fill", OUTLINE_ATTRS.fill);
    svg.setAttribute("stroke", OUTLINE_ATTRS.stroke);
    svg.setAttribute("stroke-width", OUTLINE_ATTRS["stroke-width"]);
    svg.setAttribute("stroke-linecap", OUTLINE_ATTRS["stroke-linecap"]);
    svg.setAttribute("stroke-linejoin", OUTLINE_ATTRS["stroke-linejoin"]);
  }
  svg.setAttribute("aria-hidden", "true");

  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#${style === "filled" ? "ei-filled-" : "ei-"}${name}`);
  svg.appendChild(use);
  return svg;
}
