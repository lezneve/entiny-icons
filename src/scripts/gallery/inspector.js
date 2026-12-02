import { categoryLabels } from "../../lib/catalog.js";
import { getUnpackedIcon, hasStyle, renderIconElement, renderIconSource } from "../../lib/pack.js";

const $ = (s) => document.querySelector(s);

export function createInspector(i18n, { onTagClick, onCategoryClick, onSyncUrl }) {
  const stage = $(".stage");
  const stageArt = $("#stage-art");
  const workbench = $(".workbench");
  const loadStatus = $("#load-status");
  const stylesField = $(".preview-tools .styles");
  const size = $("#size");
  const sizeValue = $("#size-value");
  const stroke = $("#stroke");
  const strokeValue = $("#stroke-value");
  const feedback = $("#feedback");
  const download = $("#download");
  const copy = $("#copy");
  const copyLink = $("#copy-link");
  const iconName = $("#icon-name");
  const categoryTag = $("#category-tag");
  const keywordTags = $("#keyword-tags");
  const detail = $(".detail");
  const detailContent = $("#detail-content");
  const dialog = $(".mobile-detail");
  const stacked = matchMedia("(max-width: 860px)");

  let selected = null;
  let currentStyle = "outline";
  let request = 0;
  let usesStroke = true;
  let strokeDefault = "1.5";
  let strokeTouched = false;
  let fallbackSvg = "";
  let downloadUrl = "";
  let feedbackTimer;

  const showFeedback = (text) => {
    clearTimeout(feedbackTimer);
    feedback.textContent = text;
    if (text) feedbackTimer = setTimeout(() => { feedback.textContent = ""; }, 2600);
  };

  const exportSource = () => {
    if (!selected) return "";
    const opts = {
      size: Number(size.value),
      ...(usesStroke && strokeTouched ? { strokeWidth: Number(stroke.value) } : {}),
    };
    return renderIconSource(selected.name, opts, currentStyle) ?? fallbackSvg;
  };

  const refreshDownload = () => {
    const source = exportSource();
    if (!source) return;
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }));
    download.href = downloadUrl;
  };

  const syncStroke = (svg) => {
    stroke.disabled = !usesStroke;
    if (!usesStroke) {
      strokeValue.value = "—";
      return;
    }
    const applied = strokeTouched ? stroke.value : strokeDefault;
    if (!strokeTouched) stroke.value = strokeDefault;
    strokeValue.value = `${Number(applied)} px`;
    svg.setAttribute("stroke-width", String(applied));
  };

  const placeDetail = () => {
    if (!stacked.matches && dialog.open) dialog.close();
    (stacked.matches ? dialog : detail).append(detailContent);
  };

  const open = async (icon, preferredStyle = currentStyle) => {
    selected = icon;
    const hasFilled = hasStyle(icon.name, "filled");
    currentStyle = preferredStyle === "filled" && hasFilled ? "filled" : "outline";
    stylesField.hidden = !hasFilled;
    const activeRadio = stylesField.querySelector(`[value="${currentStyle}"]`);
    if (activeRadio) activeRadio.checked = true;

    onSyncUrl(icon, currentStyle);
    const id = ++request;
    const url = `/${currentStyle}/${icon.name}.svg`;

    iconName.textContent = icon.name;
    $("#file-name").textContent = url.slice(1);
    categoryTag.textContent = categoryLabels[i18n.lang]?.[icon.category] ?? icon.category;
    keywordTags.replaceChildren(
      ...(icon.tags[i18n.lang] ?? []).map((kw) => {
        const tag = document.createElement("button");
        tag.type = "button";
        tag.textContent = kw;
        tag.addEventListener("click", () => onTagClick(kw));
        return tag;
      })
    );
    download.download = currentStyle === "filled" ? `${icon.name}-filled.svg` : `${icon.name}.svg`;
    $("#edit-icon").href = `/editor?${new URLSearchParams({ icon: icon.name, style: currentStyle })}`;

    const unpacked = getUnpackedIcon(icon.name, currentStyle);
    let svg = unpacked ? renderIconElement(icon.name, {}, currentStyle) : null;
    fallbackSvg = "";

    if (svg) {
      usesStroke = unpacked.usesStroke;
      strokeDefault = unpacked.attrs["stroke-width"] ?? "1.5";
    } else {
      copy.disabled = true;
      copyLink.disabled = true;
      loadStatus.hidden = false;
      loadStatus.textContent = i18n.msg("завантажую іконку…", "loading icon…");
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error("fetch");
        fallbackSvg = await res.text();
        if (id !== request) return;
        const doc = new DOMParser().parseFromString(fallbackSvg, "image/svg+xml");
        const root = doc.documentElement;
        if (root.localName !== "svg" || doc.querySelector("parsererror")) throw new Error("svg");
        svg = document.importNode(root, true);
        usesStroke = root.getAttribute("fill") !== "currentColor" || root.hasAttribute("stroke");
        strokeDefault = root.getAttribute("stroke-width") ?? "1.5";
      } catch {
        if (id === request) {
          loadStatus.textContent = i18n.msg(
            `не вдалося відкрити ${icon.name}. вибери іконку ще раз.`,
            `could not open ${icon.name}. select the icon again.`
          );
          loadStatus.hidden = false;
        }
        return;
      }
    }

    stageArt.replaceChildren(svg);
    stageArt.classList.remove("stage-art-enter");
    void stageArt.offsetWidth;
    stageArt.classList.add("stage-art-enter");

    syncStroke(svg);
    refreshDownload();
    copy.disabled = false;
    copyLink.disabled = false;
    loadStatus.hidden = true;
  };

  const updateSize = () => {
    sizeValue.value = `${size.value} px`;
    stage.style.setProperty("--icon-size", `${size.value}px`);
    if (selected) refreshDownload();
  };

  const copyText = async (text, ok, err) => {
    try {
      await navigator.clipboard.writeText(text);
      showFeedback(ok);
    } catch {
      showFeedback(err);
    }
  };

  size.addEventListener("input", updateSize);
  stroke.addEventListener("input", () => {
    strokeTouched = true;
    const svg = stageArt.querySelector("svg");
    if (svg) syncStroke(svg);
    if (selected) refreshDownload();
  });
  $(".surfaces").addEventListener("change", (e) => { stage.dataset.surface = e.target.value; });
  stylesField.addEventListener("change", (e) => {
    if (selected) open(selected, e.target.value);
  });
  $("#toggle-guides").addEventListener("click", (e) => {
    const btn = e.currentTarget;
    const on = btn.getAttribute("aria-pressed") === "false";
    btn.setAttribute("aria-pressed", String(on));
    stage.dataset.guides = on ? "on" : "off";
  });
  categoryTag.addEventListener("click", () => { if (selected) onCategoryClick(selected.category); });
  $("#back-to-results").addEventListener("click", () => dialog.close());
  stacked.addEventListener("change", placeDetail);
  copy.addEventListener("click", () => copyText(
    exportSource(),
    i18n.msg("svg скопійовано", "svg copied"),
    i18n.msg("буфер обміну недоступний. збережи svg файлом.", "clipboard unavailable. download the svg instead.")
  ));
  copyLink.addEventListener("click", () => copyText(
    location.href,
    i18n.msg("посилання скопійовано", "link copied"),
    i18n.msg("не вдалося скопіювати посилання.", "could not copy the link.")
  ));

  updateSize();
  placeDetail();

  return {
    get selected() { return selected; },
    set selected(val) { selected = val; },
    setEmpty(empty) { workbench.hidden = empty; },
    open,
    showModalIfStacked() { if (stacked.matches) dialog.showModal(); },
    closeModalIfOpen() { if (dialog.open) dialog.close(); },
  };
}
