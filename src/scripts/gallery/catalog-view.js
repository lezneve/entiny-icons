import { entries, matchesSearch, recentIcons } from "../../lib/catalog.js";
import { createGlyph, hasStyle, registerSymbols } from "../../lib/pack.js";

const collator = new Intl.Collator("en");

export function renderCatalogGrid({
  catalog,
  countEl,
  emptyEl,
  loadMoreEl,
  topicButtons,
  category,
  style = "outline",
  searchValue,
  sortMode,
  visibleCount,
  preferred,
  selected,
  i18n,
  onSelect,
}) {
  const rawSearch = searchValue.toLowerCase().trim();
  const words = rawSearch.split(/\s+/).filter(Boolean);

  for (const button of topicButtons) {
    const active = Boolean(rawSearch) && (button.textContent === rawSearch || button.dataset.en === rawSearch);
    button.setAttribute("aria-pressed", String(active));
  }

  const matches = entries.filter(
    (icon) =>
      (style !== "filled" || hasStyle(icon.name, "filled")) &&
      (category === "all" || icon.category === category) &&
      matchesSearch(icon, words)
  );
  if (sortMode === "recent") {
    const recentOrder = new Map(recentIcons.map((name, index) => [name, index]));
    matches.sort((a, b) => (recentOrder.get(a.name) ?? Infinity) - (recentOrder.get(b.name) ?? Infinity));
  } else if (sortMode === "asc") matches.sort((a, b) => collator.compare(a.name, b.name));
  else if (sortMode === "desc") matches.sort((a, b) => collator.compare(b.name, a.name));

  const nextIcon = matches.includes(preferred) ? preferred : matches[0];
  const visible = matches.slice(0, visibleCount);
  countEl.textContent = `${visible.length} / ${matches.length} ${i18n.countLabel(matches.length)}`;
  emptyEl.hidden = Boolean(nextIcon);
  loadMoreEl.hidden = visible.length >= matches.length;

  registerSymbols(visible.map((icon) => icon.name), style);

  const frag = document.createDocumentFragment();
  for (const icon of visible) {
    const button = document.createElement("button");
    button.className = "catalog-item";
    button.type = "button";
    button.setAttribute("aria-pressed", String(icon === nextIcon));
    button.dataset.icon = icon.name;

    const glyph = createGlyph(icon.name, "glyph", style);
    const label = document.createElement("span");
    label.className = "catalog-name";
    label.textContent = icon.name;
    button.append(glyph, label);

    button.addEventListener("click", () => onSelect(icon, button));
    frag.append(button);
  }
  catalog.replaceChildren(frag);
  return nextIcon;
}
