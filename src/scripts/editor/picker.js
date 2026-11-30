import { entries, matchesSearch } from "../../lib/catalog.js";
import { createGlyph, registerSymbols } from "../../lib/pack.js";

const BATCH = 180;

export function createPicker({ catalogEl, countEl, emptyEl, searchEl, getActiveName, onPick }) {
  let matches = entries;
  let rendered = 0;

  const makeButton = (icon) => {
    const button = document.createElement("button");
    button.className = "catalog-item";
    button.type = "button";
    button.setAttribute("aria-pressed", String(icon.name === getActiveName()));
    button.dataset.icon = icon.name;

    const glyph = createGlyph(icon.name, "glyph");
    const label = document.createElement("span");
    label.className = "catalog-name";
    label.textContent = icon.name;
    const check = createGlyph("check", "glyph picker-check");
    button.append(glyph, label, check);

    button.addEventListener("click", () => {
      for (const item of catalogEl.children) {
        item.setAttribute("aria-pressed", String(item === button));
      }
      onPick(icon.name);
    });
    return button;
  };

  const appendBatch = (targetCount = rendered + BATCH) => {
    const end = Math.min(matches.length, targetCount);
    if (end <= rendered) return;
    const slice = matches.slice(rendered, end);
    registerSymbols(["check", ...slice.map((i) => i.name)]);
    const frag = document.createDocumentFragment();
    for (const icon of slice) frag.append(makeButton(icon));
    catalogEl.append(frag);
    rendered = end;
  };

  const render = () => {
    const words = searchEl.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    matches = entries.filter((icon) => matchesSearch(icon, words));
    countEl.textContent = `${matches.length} / ${entries.length}`;
    emptyEl.hidden = matches.length > 0;

    catalogEl.replaceChildren();
    rendered = 0;
    const activeIdx = matches.findIndex((icon) => icon.name === getActiveName());
    const initial = activeIdx >= BATCH ? Math.min(matches.length, activeIdx + 40) : BATCH;
    appendBatch(initial);
  };

  catalogEl.addEventListener("scroll", () => {
    if (rendered >= matches.length) return;
    if (catalogEl.scrollTop + catalogEl.clientHeight >= catalogEl.scrollHeight - 160) {
      appendBatch();
    }
  });

  searchEl.addEventListener("input", render);
  return { render };
}
