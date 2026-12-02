import { serializeSvg } from "./svg/index.js";

export const STYLES = { outline: "outline", filled: "filled" };

export const defaults = {
  color: "#ff4d6d",
  bg: "tile",
  bgOpacity: 0.22,
  radius: 6,
  scale: 0.62,
  weight: 1,
  size: 96,
};

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const num = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function normalize(input = {}) {
  const rawColor = String(input.color ?? "").trim();
  const color = rawColor === "currentColor" || HEX.test(rawColor) ? rawColor : defaults.color;
  const bg = input.bg === "none" ? "none" : "tile";
  const bgOpacity = num(input.bgOpacity, 0, 1, defaults.bgOpacity);
  const radius = num(input.radius, 0, 12, defaults.radius);
  const scale = num(input.scale, 0.35, 1, defaults.scale);
  const weight = num(input.weight, 0.5, 2, defaults.weight);
  const size = Math.round(num(input.size, 16, 1024, defaults.size));
  return { color, bg, bgOpacity, radius, scale, weight, size };
}

export function compose(source, options = {}) {
  return serializeSvg(source, normalize(options));
}
