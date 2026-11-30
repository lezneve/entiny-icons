import { DEFAULT_VIEWBOX, OUTLINE_ATTRS, PRESENTATION_ATTRS, unescapeXml } from "./constants.js";

/** Tokenize XML attributes cleanly with quote and whitespace awareness. */
export function scanAttributes(rawAttrs) {
  const attrs = {};
  let i = 0;
  const len = rawAttrs.length;
  while (i < len) {
    while (i < len && /\s/.test(rawAttrs[i])) i++;
    if (i >= len || rawAttrs[i] === "/") break;
    const nameStart = i;
    while (i < len && !/[\s=/>]/.test(rawAttrs[i])) i++;
    const name = rawAttrs.slice(nameStart, i);
    while (i < len && /\s/.test(rawAttrs[i])) i++;
    if (rawAttrs[i] !== "=") {
      if (name) attrs[name] = "";
      continue;
    }
    i++;
    while (i < len && /\s/.test(rawAttrs[i])) i++;
    if (i >= len) break;
    const quote = rawAttrs[i];
    if (quote === '"' || quote === "'") {
      i++;
      const valStart = i;
      while (i < len && rawAttrs[i] !== quote) i++;
      attrs[name] = unescapeXml(rawAttrs.slice(valStart, i));
      if (i < len) i++;
    } else {
      const valStart = i;
      while (i < len && !/[\s>]/.test(rawAttrs[i])) i++;
      attrs[name] = unescapeXml(rawAttrs.slice(valStart, i));
    }
  }
  return attrs;
}

function findOpenTagEnd(text, start) {
  let quote = null;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === ">") return i;
  }
  return -1;
}

function compactMarkup(markup) {
  let out = "";
  let quote = null;
  let pendingSpace = false;
  for (let i = 0; i < markup.length; i++) {
    const ch = markup[i];
    if (quote) {
      if (ch === "\r" || ch === "\n" || ch === "\t") {
        if (!pendingSpace) {
          out += " ";
          pendingSpace = true;
        }
      } else {
        if (ch === quote) quote = null;
        out += ch;
        pendingSpace = ch === " ";
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (pendingSpace) {
        out += " ";
        pendingSpace = false;
      }
      quote = ch;
      out += ch;
    } else if (/\s/.test(ch)) {
      if (out.length && out[out.length - 1] !== ">") pendingSpace = true;
    } else {
      if (pendingSpace && ch !== "<") out += " ";
      pendingSpace = false;
      out += ch;
    }
  }
  return out.trim();
}

/** Parse a full SVG document string structurally into metadata + compact body. */
export function parseSvg(source) {
  const cleaned = String(source)
    .replace(/^\uFEFF/, "")
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

  const openMatch = /<svg(?=[\s/>])/i.exec(cleaned);
  if (!openMatch) throw new Error("invalid svg: missing <svg> root");

  const tagStart = openMatch.index + 4;
  const tagEnd = findOpenTagEnd(cleaned, tagStart);
  if (tagEnd === -1) throw new Error("invalid svg: unclosed <svg> tag");

  const selfClosing = cleaned[tagEnd - 1] === "/";
  const allAttrs = scanAttributes(cleaned.slice(tagStart, selfClosing ? tagEnd - 1 : tagEnd));

  let rawBody = "";
  if (!selfClosing) {
    const closeIdx = cleaned.toLowerCase().lastIndexOf("</svg>");
    if (closeIdx === -1 || closeIdx < tagEnd) throw new Error("invalid svg: missing </svg>");
    rawBody = cleaned.slice(tagEnd + 1, closeIdx);
  }

  const viewBox = allAttrs.viewBox ?? allAttrs.viewbox ?? null;
  const presAttrs = {};
  for (const key of PRESENTATION_ATTRS) {
    if (allAttrs[key] !== undefined) presAttrs[key] = allAttrs[key];
  }

  const body = compactMarkup(rawBody);
  const usesStroke =
    presAttrs.stroke !== "none" &&
    (Boolean(presAttrs.stroke) || presAttrs.fill === "none" || /\bstroke=/.test(body));

  return {
    viewBox,
    allAttrs,
    presAttrs,
    body,
    usesStroke,
    hasTransform: Boolean(allAttrs.transform) || /\btransform=/.test(body),
  };
}

/** Compress raw SVG into `{ b, a?, v? }` or bare body string when matching outline defaults. */
export function packIcon(source) {
  const parsed = typeof source === "string" ? parseSvg(source) : source;
  const { viewBox, presAttrs, body } = parsed;
  const delta = {};

  for (const key of PRESENTATION_ATTRS) {
    const val = presAttrs[key];
    const def = OUTLINE_ATTRS[key];
    if (val !== undefined) {
      if (val !== def) delta[key] = val;
    } else if (def !== undefined && key === "stroke" && presAttrs.fill && presAttrs.fill !== "none") {
      delta.stroke = "none";
    }
  }

  const hasDelta = Object.keys(delta).length > 0;
  const customViewBox = viewBox && viewBox !== DEFAULT_VIEWBOX ? viewBox : null;
  if (!hasDelta && !customViewBox) return body;

  const packed = { b: body };
  if (hasDelta) packed.a = delta;
  if (customViewBox) packed.v = customViewBox;
  return packed;
}
