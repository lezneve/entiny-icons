import { createGlyph, getPackedEntry, registerSymbols } from "../../lib/pack.js";
import { packIcon, serializeSvg, svgFromMarkup } from "../../lib/svg/index.js";

function sameSvg(left, right) {
  try {
    return JSON.stringify(packIcon(left)) === JSON.stringify(packIcon(right));
  } catch {
    return false;
  }
}

function createRow(item, byName, onSelect) {
  const row = document.createElement("div");
  row.className = "rating-row";
  const icon = byName.get(item.name);
  const currentEntry = getPackedEntry(item.name);
  const currentSource = currentEntry ? serializeSvg(currentEntry) : "";
  const changed = Boolean(item.baseSvg && currentSource && !sameSvg(item.baseSvg, currentSource));
  if (changed) row.classList.add("rating-row--changed");

  const preview = document.createElement("button");
  preview.type = "button";
  preview.className = "rating-row__icon";
  preview.setAttribute("aria-label", `відкрити ${item.name}`);

  const glyphWrap = document.createElement("span");
  glyphWrap.className = "rating-row__glyph";
  glyphWrap.setAttribute("aria-hidden", "true");
  glyphWrap.append(createGlyph(item.name, "glyph"));
  preview.append(glyphWrap);

  const main = document.createElement("button");
  main.type = "button";
  main.className = "rating-row__main";
  const name = document.createElement("span");
  name.className = "rating-row__name";
  name.textContent = item.name;
  const path = document.createElement("span");
  path.className = "rating-row__path";
  path.textContent = `icons/outline/${item.name}.svg${icon ? ` · ${icon.category}` : ""}`;
  main.append(name, path);

  if (item.note) {
    const note = document.createElement("span");
    note.className = "rating-row__note";
    note.textContent = item.note;
    main.append(note);
  }

  const status = document.createElement("span");
  status.className = `rating-status rating-status--${item.rating}`;
  status.textContent = item.rating === "good" ? "норм" : "говно";
  row.append(preview, main, status);

  preview.addEventListener("click", () => onSelect(item.name));
  main.addEventListener("click", () => onSelect(item.name));

  if (changed) {
    try {
      const comparison = document.createElement("div");
      comparison.className = "rating-compare";
      for (const [label, src] of [["до", serializeSvg(item.baseSvg)], ["після", currentSource]]) {
        const figure = document.createElement("figure");
        const picture = document.createElement("span");
        picture.className = "rating-compare__glyph";
        picture.append(svgFromMarkup(src));
        const caption = document.createElement("figcaption");
        caption.textContent = label;
        figure.append(picture, caption);
        comparison.append(figure);
      }
      row.append(comparison);
    } catch {}
  }

  return row;
}

export function renderRatingsList({ ratings, byName, filter, shown, listEl, countEl, emptyEl, moreEl, onSelect }) {
  const items = [...ratings.values()].sort((a, b) => b.ratedAt.localeCompare(a.ratedAt));
  const filtered = filter === "all" ? items : items.filter((item) => item.rating === filter);
  const visible = filtered.slice(0, shown);
  registerSymbols(visible.map((item) => item.name));

  listEl.replaceChildren(...visible.map((item) => createRow(item, byName, onSelect)));
  countEl.textContent = items.length.toLocaleString("uk-UA");
  emptyEl.hidden = visible.length > 0;
  emptyEl.textContent = items.length
    ? "за цим фільтром оцінок немає"
    : "тут з’являться твої оцінки та вибіркові позначки";
  moreEl.hidden = filtered.length <= visible.length;
}
