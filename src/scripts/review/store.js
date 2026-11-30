import { renderIconSource } from "../../lib/pack.js";
import { svgFromMarkup } from "../../lib/svg/index.js";

const STORAGE_KEY = "entiny-icons-review-v1";

export function isValidSvg(source) {
  if (typeof source !== "string" || source.length > 100_000) return false;
  try {
    return svgFromMarkup(source).localName === "svg";
  } catch {
    return false;
  }
}

export function loadRatings(byName) {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return new Map(
      (value.ratings ?? [])
        .filter((item) => byName.has(item.name) && ["good", "junk"].includes(item.rating))
        .map((item) => [item.name, item])
    );
  } catch {
    return new Map();
  }
}

export function saveRatings(ratings, onError) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, ratings: [...ratings.values()] })
    );
  } catch {
    onError("браузер не зміг зберегти оцінки — завантаж JSON як резервну копію");
  }
}

export function exportRatingsJson(ratings, say) {
  const payload = {
    version: 1,
    source: "entiny-icons",
    exportedAt: new Date().toISOString(),
    ratings: [...ratings.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((item) => ({
        name: item.name,
        path: item.path,
        category: item.category,
        rating: item.rating,
        ratedAt: item.ratedAt,
        ...(item.note ? { note: item.note } : {}),
        ...(item.baseSvg ? { baseSvg: item.baseSvg } : {}),
      })),
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "entiny-icons-review.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  say("JSON з оцінками завантажено");
}

export function importRatingsJson(file, ratings, byName, onDone, onError) {
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const data = JSON.parse(String(reader.result ?? "{}"));
      const incoming = data.ratings ?? data.items;
      if (!Array.isArray(incoming)) throw new Error("ratings");
      let imported = 0;
      for (const item of incoming) {
        if (!byName.has(item.name) || !["good", "junk"].includes(item.rating)) continue;
        const previous = ratings.get(item.name);
        const record = {
          name: item.name,
          path: `icons/outline/${item.name}.svg`,
          category: byName.get(item.name).category,
          rating: item.rating,
          ratedAt: typeof item.ratedAt === "string" ? item.ratedAt : new Date().toISOString(),
          ...(typeof item.note === "string" && item.note.trim() ? { note: item.note.trim().slice(0, 240) } : {}),
        };
        if (item.baseSvg && isValidSvg(item.baseSvg)) record.baseSvg = item.baseSvg;
        else if (previous?.baseSvg) record.baseSvg = previous.baseSvg;
        else if (record.rating === "junk") {
          const fallback = renderIconSource(item.name);
          if (fallback) record.baseSvg = fallback;
        }
        ratings.set(record.name, record);
        imported += 1;
      }
      onDone(imported);
    } catch {
      onError("не вдалося прочитати JSON оцінок");
    }
  });
  reader.readAsText(file);
}
