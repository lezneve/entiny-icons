import {
  DEFAULT_VIEWBOX,
  OUTLINE_ATTRS,
  PRESENTATION_ATTRS,
  SVG_NS,
  escapeAttr,
  round,
} from "./constants.js";
import { packIcon, parseSvg } from "./parse.js";

/** Restore a packed entry (string | { b, a, v }) or raw SVG into normalized descriptors. */
export function unpackIcon(entry) {
  if (typeof entry === "string") {
    const trimmed = entry.trimStart();
    if (trimmed.startsWith("<svg") || trimmed.startsWith("<?xml")) {
      const p = parseSvg(trimmed);
      return {
        viewBox: p.viewBox ?? DEFAULT_VIEWBOX,
        attrs: p.presAttrs,
        body: p.body,
        usesStroke: p.usesStroke,
      };
    }
    return {
      viewBox: DEFAULT_VIEWBOX,
      attrs: { ...OUTLINE_ATTRS },
      body: entry,
      usesStroke: true,
    };
  }

  if (entry && typeof entry === "object" && typeof entry.b === "string") {
    const merged = { ...OUTLINE_ATTRS, ...(entry.a ?? {}) };
    const usesStroke =
      merged.stroke !== "none" &&
      (Boolean(merged.stroke) || merged.fill === "none" || /\bstroke=/.test(entry.b));
    const attrs = usesStroke
      ? merged
      : Object.fromEntries(
          Object.entries(merged).filter(
            ([k]) => !["stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"].includes(k)
          )
        );
    return { viewBox: entry.v ?? DEFAULT_VIEWBOX, attrs, body: entry.b, usesStroke };
  }

  throw new Error("invalid packed icon entry");
}

/** Build the child markup to place inside <symbol id="...">. */
export function serializeSymbolBody(entry) {
  if (typeof entry === "string" && !entry.trimStart().startsWith("<svg")) return entry;
  const unpacked = typeof entry === "string" ? packIcon(entry) : entry;
  if (typeof unpacked === "string") return unpacked;
  const deltaEntries = Object.entries(unpacked.a ?? {});
  if (!deltaEntries.length) return unpacked.b;
  const attrs = deltaEntries.map(([k, v]) => `${k}="${escapeAttr(v)}"`).join(" ");
  return `<g ${attrs}>${unpacked.b}</g>`;
}

/** Serialize an icon (raw SVG or packed entry) into a standalone <svg> string. */
export function serializeSvg(entry, options = {}) {
  const {
    color = "currentColor",
    bg = "none",
    bgOpacity = 0.22,
    radius = 6,
    scale = 1,
    weight = 1,
    strokeWidth = null,
    size = null,
  } = options;

  const { viewBox, attrs, body, usesStroke } = unpackIcon(entry);
  const paint = (text) =>
    color === "currentColor" ? text : String(text).replaceAll("currentColor", color);

  const presEntries = [];
  for (const key of PRESENTATION_ATTRS) {
    if (attrs[key] === undefined) continue;
    let val = attrs[key];
    if (key === "stroke-width" && usesStroke) {
      if (strokeWidth != null) val = String(round(Number(strokeWidth), 2));
      else if (weight !== 1) val = String(round(Number(val) * weight));
    }
    presEntries.push([key, paint(val)]);
  }

  const dim = size != null ? ` width="${size}" height="${size}"` : "";
  const paintedBody = paint(body);

  if (bg === "tile") {
    const tile = `<rect width="24" height="24" rx="${round(radius)}" fill="${escapeAttr(color)}" fill-opacity="${round(bgOpacity)}"/>`;
    const groupAttrs = presEntries.map(([k, v]) => `${k}="${escapeAttr(v)}"`).join(" ");
    const transform =
      scale !== 1 ? ` transform="translate(12 12) scale(${round(scale)}) translate(-12 -12)"` : "";
    return `<svg xmlns="${SVG_NS}" viewBox="${viewBox}"${dim}>${tile}<g${transform}${groupAttrs ? ` ${groupAttrs}` : ""}>${paintedBody}</g></svg>\n`;
  }

  const rootPres = presEntries.map(([k, v]) => ` ${k}="${escapeAttr(v)}"`).join("");
  if (scale !== 1) {
    const transform = `translate(12 12) scale(${round(scale)}) translate(-12 -12)`;
    return `<svg xmlns="${SVG_NS}" viewBox="${viewBox}"${dim}${rootPres}><g transform="${transform}">${paintedBody}</g></svg>\n`;
  }

  return `<svg xmlns="${SVG_NS}" viewBox="${viewBox}"${dim}${rootPres}>${paintedBody}</svg>\n`;
}

/** Browser-only: parse a standalone SVG string via DOMParser into an SVGElement. */
export function svgFromMarkup(markup) {
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  const err = doc.querySelector("parsererror");
  if (err) throw new Error(err.textContent || "svg parse error");
  return doc.documentElement;
}
