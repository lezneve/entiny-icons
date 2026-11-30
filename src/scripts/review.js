import { entries } from "../lib/catalog.js";
import { createGlyph, loadPack, registerSymbols, renderIconSource } from "../lib/pack.js";
import {
  exportRatingsJson,
  importRatingsJson,
  isValidSvg,
  loadRatings,
  saveRatings,
} from "./review/store.js";
import { renderRatingsList } from "./review/list.js";

const PAGE_SIZE = 80;
const byName = new Map(entries.map((entry) => [entry.name, entry]));
const $ = (s) => document.querySelector(s);

const image = $("#current-icon");
const title = $("#current-title");
const progress = $("#progress");
const emptyState = $("#empty-state");
const skipButton = $("#skip");
const feedback = $("#feedback");
const ratingForm = $("#rating-form");
const noteInput = $("#rating-note");
const submitRating = $("#submit-rating");
const filters = [...document.querySelectorAll("[data-filter]")];

const ratings = loadRatings(byName);
let current = null;
let filter = "all";
let shown = PAGE_SIZE;
let feedbackTimer;

const say = (text) => {
  clearTimeout(feedbackTimer);
  feedback.textContent = text;
  if (text) feedbackTimer = setTimeout(() => { feedback.textContent = ""; }, 3200);
};

function nextUnrated(afterName) {
  if (!entries.length) return null;
  const start = afterName ? entries.findIndex((entry) => entry.name === afterName) + 1 : 0;
  for (let offset = 0; offset < entries.length; offset += 1) {
    const index = (start + offset) % entries.length;
    if (!ratings.has(entries[index].name)) return entries[index];
  }
  return null;
}

function updateSubmitLabel() {
  const hasNote = Boolean(noteInput.value.trim());
  submitRating.textContent = hasNote ? "говно · Enter" : "норм · Enter";
  submitRating.classList.toggle("decision--junk", hasNote);
  submitRating.classList.toggle("decision--good", !hasNote);
}

function renderCurrent() {
  progress.textContent = `${ratings.size.toLocaleString("uk-UA")} / ${entries.length.toLocaleString("uk-UA")} оцінено`;
  submitRating.disabled = !current;
  skipButton.disabled = !current;
  noteInput.disabled = !current;
  emptyState.hidden = Boolean(current);

  if (!current) {
    title.textContent = "усе переглянуто";
    noteInput.value = "";
    updateSubmitLabel();
    image.replaceChildren();
    return;
  }

  title.textContent = current.name;
  noteInput.value = ratings.get(current.name)?.note ?? "";
  updateSubmitLabel();
  registerSymbols([current.name]);
  image.replaceChildren(createGlyph(current.name, "glyph"));
}

function renderRatings() {
  renderRatingsList({
    ratings,
    byName,
    filter,
    shown,
    listEl: $("#rating-list"),
    countEl: $("#rating-count"),
    emptyEl: $("#rating-empty"),
    moreEl: $("#show-more"),
    onSelect(name) {
      current = byName.get(name) ?? current;
      renderCurrent();
      noteInput.focus({ preventScroll: true });
    },
  });
}

async function rate(value, note = "") {
  if (!current) return;
  const ratedIcon = current;
  const ratedName = ratedIcon.name;
  submitRating.disabled = true;
  skipButton.disabled = true;
  noteInput.disabled = true;

  let baseSvg = "";
  if (value === "junk") {
    baseSvg = renderIconSource(ratedName) ?? "";
    if (!baseSvg) {
      try {
        const res = await fetch(`/outline/${encodeURIComponent(ratedName)}.svg`, { cache: "no-cache" });
        if (res.ok) baseSvg = await res.text();
      } catch {}
    }
  }

  ratings.set(ratedName, {
    name: ratedName,
    path: `icons/outline/${ratedName}.svg`,
    category: ratedIcon.category,
    rating: value,
    ratedAt: new Date().toISOString(),
    ...(note ? { note } : {}),
    ...(value === "junk" && isValidSvg(baseSvg) ? { baseSvg } : {}),
  });
  saveRatings(ratings, say);
  current = nextUnrated(ratedName);
  renderCurrent();
  renderRatings();
}

ratingForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const note = noteInput.value.trim().slice(0, 240);
  rate(note ? "junk" : "good", note);
});
noteInput.addEventListener("input", updateSubmitLabel);
skipButton.addEventListener("click", () => { current = nextUnrated(current?.name); renderCurrent(); });
$("#export-json").addEventListener("click", () => exportRatingsJson(ratings, say));
$("#import-json").addEventListener("click", () => $("#json-file").click());
$("#json-file").addEventListener("change", (e) => {
  const file = e.currentTarget.files?.[0];
  if (file) {
    importRatingsJson(
      file,
      ratings,
      byName,
      (imported) => {
        saveRatings(ratings, say);
        current = nextUnrated();
        shown = PAGE_SIZE;
        renderCurrent();
        renderRatings();
        say(`імпортовано оцінок: ${imported}`);
      },
      say
    );
  }
  e.currentTarget.value = "";
});
$("#show-more").addEventListener("click", () => { shown += PAGE_SIZE; renderRatings(); });
filters.forEach((btn) =>
  btn.addEventListener("click", () => {
    filter = btn.dataset.filter;
    shown = PAGE_SIZE;
    filters.forEach((item) => item.setAttribute("aria-pressed", String(item === btn)));
    renderRatings();
  })
);
document.addEventListener("click", (e) => {
  const t = e.target;
  if (!(t instanceof Element) || t.closest("button,a,input,select,textarea,label,[contenteditable='true']")) return;
  noteInput.focus({ preventScroll: true });
});
document.addEventListener("keydown", (e) => {
  if (!current || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
  const active = document.activeElement;
  const typing = active instanceof Element && active.matches("input,textarea,select,[contenteditable='true']");
  const control = active instanceof Element && active.matches("button,a");
  if (e.key === "Enter" && !typing && !control) {
    e.preventDefault();
    ratingForm.requestSubmit();
  } else if (e.key.length === 1 && !typing) {
    e.preventDefault();
    noteInput.focus({ preventScroll: true });
    noteInput.value = `${noteInput.value}${e.key}`.slice(0, 240);
    noteInput.setSelectionRange(noteInput.value.length, noteInput.value.length);
    updateSubmitLabel();
  } else if (e.key === "Backspace" && !typing) {
    e.preventDefault();
    noteInput.focus({ preventScroll: true });
    noteInput.value = noteInput.value.slice(0, -1);
    updateSubmitLabel();
  }
});

const requestedName = new URLSearchParams(location.search).get("icon");
current = byName.get(requestedName) ?? nextUnrated();

loadPack()
  .catch(() => null)
  .then(() => {
    renderCurrent();
    renderRatings();
    noteInput.focus({ preventScroll: true });
  });
