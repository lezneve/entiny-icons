export const SVG_NS = "http://www.w3.org/2000/svg";
export const DEFAULT_VIEWBOX = "0 0 24 24";

export const PRESENTATION_ATTRS = Object.freeze([
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "fill-rule",
  "fill-opacity",
  "stroke-opacity",
  "opacity",
]);

export const OUTLINE_ATTRS = Object.freeze({
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "1.5",
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
});

export const round = (n, p = 3) => {
  const f = 10 ** p;
  return Math.round(n * f) / f;
};

export const unescapeXml = (text) =>
  text
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

export const escapeAttr = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
