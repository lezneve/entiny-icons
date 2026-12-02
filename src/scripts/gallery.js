import { entries } from "../lib/catalog.js";
import { loadPack } from "../lib/pack.js";
import { createI18n } from "./gallery/i18n.js";
import { createInspector } from "./gallery/inspector.js";
import { renderCatalogGrid } from "./gallery/catalog-view.js";

const PAGE_SIZE = 180;
const $ = (s) => document.querySelector(s);

const catalog = $("#catalog");
const loadMore = $("#load-more");
const search = $("#search");
const categories = $(".categories");
const galleryStyles = $("#gallery-styles");
const sort = $("#sort");
const languagePicker = $("#language");
const topicButtons = [...document.querySelectorAll("#topics button")];
let visibleCount = PAGE_SIZE;
let activeStyle = "outline";
let searchTimer;

const i18n = createI18n(languagePicker);

const syncUrl = (icon, style = activeStyle) => {
  const url = new URL(location.href);
  if (i18n.lang === "en") url.searchParams.set("lang", "en");
  else url.searchParams.delete("lang");
  if (style === "filled") url.searchParams.set("style", "filled");
  else url.searchParams.delete("style");
  if (icon) url.searchParams.set("icon", icon.name);
  else url.searchParams.delete("icon");
  history.replaceState(null, "", url);
};

const inspector = createInspector(i18n, {
  onSyncUrl: syncUrl,
  onTagClick(keyword) {
    inspector.closeModalIfOpen();
    search.value = keyword;
    categories.querySelector('[value="all"]').checked = true;
    visibleCount = PAGE_SIZE;
    renderCatalog();
    search.focus();
  },
  onCategoryClick(category) {
    inspector.closeModalIfOpen();
    search.value = "";
    categories.querySelector(`[value="${category}"]`).checked = true;
    visibleCount = PAGE_SIZE;
    renderCatalog();
    search.focus();
  },
});

function renderCatalog(preferred = inspector.selected, keepDetail = false) {
  const nextIcon = renderCatalogGrid({
    catalog,
    countEl: $("#count"),
    emptyEl: $("#empty"),
    loadMoreEl: loadMore,
    topicButtons,
    category: categories.querySelector(":checked").value,
    style: activeStyle,
    searchValue: search.value,
    sortMode: sort.value,
    visibleCount,
    preferred,
    selected: inspector.selected,
    i18n,
    onSelect(icon, button) {
      if (inspector.selected === icon && !document.querySelector(".mobile-detail")?.open) {
        inspector.showModalIfStacked();
        return;
      }
      catalog.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      inspector.open(icon, activeStyle);
      inspector.showModalIfStacked();
    },
  });

  inspector.setEmpty(!nextIcon);
  if (!nextIcon) {
    inspector.selected = null;
    syncUrl(null, activeStyle);
    return;
  }
  if (!keepDetail || nextIcon !== inspector.selected) return inspector.open(nextIcon, activeStyle);
  syncUrl(nextIcon, activeStyle);
}

search.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { visibleCount = PAGE_SIZE; renderCatalog(); }, 60);
});
categories.addEventListener("change", () => { visibleCount = PAGE_SIZE; renderCatalog(); });
galleryStyles.addEventListener("change", (e) => {
  activeStyle = e.target.value === "filled" ? "filled" : "outline";
  visibleCount = PAGE_SIZE;
  renderCatalog();
});
sort.addEventListener("change", () => { visibleCount = PAGE_SIZE; renderCatalog(); });
loadMore.addEventListener("click", () => { visibleCount += PAGE_SIZE; renderCatalog(inspector.selected, true); });
for (const btn of topicButtons) {
  btn.addEventListener("click", () => {
    const active = btn.getAttribute("aria-pressed") === "true";
    search.value = active ? "" : btn.textContent;
    categories.querySelector('[value="all"]').checked = true;
    visibleCount = PAGE_SIZE;
    renderCatalog();
    search.focus();
  });
}
$("#reset-filters").addEventListener("click", () => {
  search.value = "";
  categories.querySelector('[value="all"]').checked = true;
  visibleCount = PAGE_SIZE;
  renderCatalog();
  search.focus();
});
languagePicker.addEventListener("change", () => {
  i18n.apply(languagePicker.value);
  renderCatalog(inspector.selected, true);
});
document.addEventListener("keydown", (event) => {
  const editing = event.target.matches?.("input, textarea, select, [contenteditable]");
  const slash = event.key === "/" && !editing && !event.ctrlKey && !event.metaKey;
  const chord = event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey);
  if (!slash && !chord) return;
  event.preventDefault();
  search.focus();
  search.select();
});

const params = new URLSearchParams(location.search);
i18n.apply(params.get("lang"));
if (params.get("style") === "filled") {
  activeStyle = "filled";
  const radio = galleryStyles.querySelector('[value="filled"]');
  if (radio) radio.checked = true;
}
const linkedIcon = entries.find((icon) => icon.name === params.get("icon"));

loadPack()
  .catch(() => null)
  .then(() => {
    renderCatalog(linkedIcon);
    if (linkedIcon) {
      catalog.querySelector(`[data-icon="${linkedIcon.name}"]`)?.scrollIntoView({ block: "nearest" });
    }
  });
