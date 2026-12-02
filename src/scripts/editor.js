import { entries } from "../lib/catalog.js";
import { compose, defaults } from "../lib/compose.js";
import { getPackedEntry, hasStyle, loadPack } from "../lib/pack.js";
import { svgFromMarkup, unpackIcon } from "../lib/svg/index.js";
import { createExporter } from "./editor/export.js";
import { createPicker } from "./editor/picker.js";

const $ = (s) => document.querySelector(s);
const packPreview = entries
  .filter(({ category }) => ["chat", "media", "interface"].includes(category))
  .slice(0, 21);

const state = { ...defaults, name: "entinygram", style: "outline", surface: "dark" };
let request = 0;
let svgNow = "";

const options = () => ({
  color: state.color,
  bg: state.bg,
  bgOpacity: state.bgOpacity,
  radius: state.radius,
  scale: state.scale,
  weight: state.weight,
  size: state.size,
});

const rawFallback = new Map();
async function getSource(name, style = state.style) {
  const entry = getPackedEntry(name, style);
  if (entry) return entry;
  const url = `/${style}/${name}.svg`;
  if (!rawFallback.has(url)) {
    rawFallback.set(
      url,
      fetch(url).then((r) => {
        if (!r.ok) throw new Error("fetch");
        return r.text();
      })
    );
  }
  return rawFallback.get(url);
}

const apiUrl = () => {
  const p = new URLSearchParams({
    name: state.name,
    style: state.style,
    color: state.color,
    bg: state.bg,
    opacity: String(state.bgOpacity),
    radius: String(state.radius),
    scale: String(state.scale),
    weight: String(state.weight),
    size: String(state.size),
  });
  return `${location.origin}/api/icon?${p}`;
};

function syncUrl() {
  const url = new URL(location.href);
  url.search = new URLSearchParams({
    icon: state.name,
    style: state.style,
    color: state.color.slice(1),
  }).toString();
  history.replaceState(null, "", url);
}

async function renderStage() {
  const id = ++request;
  const icon = entries.find((item) => item.name === state.name) ?? entries[0];
  if (!icon) return;
  state.name = icon.name;
  const hasFilled = hasStyle(icon.name, "filled");
  if (state.style === "filled" && !hasFilled) state.style = "outline";
  $("#styles").hidden = !hasFilled;
  const styleRadio = $("#styles").querySelector(`[value="${state.style}"]`);
  if (styleRadio) styleRadio.checked = true;

  $("#edit-title").textContent = icon.name;
  $("#file-name").textContent = `${state.style}/${icon.name}.svg`;
  $("#api-url").textContent = apiUrl();
  $("#stage").dataset.surface = state.surface;
  syncUrl();

  try {
    const entry = await getSource(icon.name, state.style);
    if (id !== request) return;
    const { usesStroke } = unpackIcon(entry);
    $("#weight").disabled = !usesStroke;
    $("#weight-value").textContent = usesStroke ? `${Math.round(state.weight * 100)}%` : "—";
    const svg = compose(entry, options());
    $("#art").replaceChildren(svgFromMarkup(svg));
    svgNow = svg;
  } catch {
    if (id === request) $("#art").textContent = "не вдалося відкрити іконку";
  }
}

async function renderPack() {
  const cells = await Promise.all(
    packPreview.map(async (icon) => {
      try {
        const s = state.style === "filled" && hasStyle(icon.name, "filled") ? "filled" : "outline";
        return [icon.name, compose(await getSource(icon.name, s), { ...options(), size: 64 })];
      } catch {
        return null;
      }
    })
  );
  const frag = document.createDocumentFragment();
  for (const pair of cells) {
    if (!pair) continue;
    const cell = document.createElement("div");
    cell.className = "pack-cell";
    cell.title = pair[0];
    cell.replaceChildren(svgFromMarkup(pair[1]));
    frag.append(cell);
  }
  $("#pack-grid").replaceChildren(frag);
}

const render = () => {
  renderStage();
  renderPack();
};

const setColor = (hex) => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
  state.color = hex.toLowerCase();
  $("#color").value = state.color;
  $("#hex").value = state.color;
  render();
};

const { downloadBlob, copyText, exportPng } = createExporter($("#feedback"));
const picker = createPicker({
  catalogEl: $("#catalog"),
  countEl: $("#count"),
  emptyEl: $("#picker-empty"),
  searchEl: $("#search"),
  getActiveName: () => state.name,
  onPick: (name) => { state.name = name; render(); },
});

const ranges = {
  opacity: ["bgOpacity", (v) => v / 100, (v) => `${v}%`],
  radius: ["radius", Number, (v) => v],
  scale: ["scale", (v) => v / 100, (v) => `${v}%`],
  weight: ["weight", (v) => v / 100, (v) => `${v}%`],
  size: ["size", Number, (v) => `${v} px`],
};
for (const [id, [key, convert, label]] of Object.entries(ranges)) {
  $(`#${id}`).addEventListener("input", (e) => {
    state[key] = convert(e.target.value);
    $(`#${id}-value`).textContent = label(e.target.value);
    render();
  });
}

$("#bg").addEventListener("change", (e) => { state.bg = e.target.value; render(); });
$("#styles").addEventListener("change", (e) => { state.style = e.target.value === "filled" ? "filled" : "outline"; render(); });
$("#surface").addEventListener("change", (e) => { state.surface = e.target.value; render(); });
$("#color").addEventListener("input", (e) => setColor(e.target.value));
$("#hex").addEventListener("input", (e) => {
  const v = e.target.value.trim();
  setColor(v.startsWith("#") ? v : `#${v}`);
});
$("#presets").addEventListener("click", (e) => {
  const color = e.target.closest("[data-color]")?.dataset.color;
  if (color) setColor(color);
});
$("#copy").addEventListener("click", () => copyText(svgNow, "svg скопійовано"));
$("#download-svg").addEventListener("click", () =>
  downloadBlob(new Blob([svgNow], { type: "image/svg+xml" }), `${state.name}.svg`)
);
$("#download-png").addEventListener("click", () => exportPng(svgNow, state.name, state.size));
$("#api-url").addEventListener("click", () => copyText(apiUrl(), "посилання скопійовано"));

const params = new URLSearchParams(location.search);
if (entries.some((icon) => icon.name === params.get("icon"))) state.name = params.get("icon");
if (params.get("style") === "filled") state.style = "filled";
if (/^[0-9a-f]{6}$/i.test(params.get("color") ?? "")) {
  state.color = `#${params.get("color").toLowerCase()}`;
  $("#color").value = state.color;
  $("#hex").value = state.color;
}

loadPack()
  .catch(() => null)
  .then(() => {
    picker.render();
    render();
    $("#catalog").querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
  });
