export function createExporter(feedbackEl) {
  let timer;
  const notify = (text) => {
    clearTimeout(timer);
    feedbackEl.textContent = text;
    if (text) timer = setTimeout(() => { feedbackEl.textContent = ""; }, 2200);
  };

  const downloadBlob = (blob, filename) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const copyText = async (text, okMsg) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(okMsg);
    } catch {
      notify("не вдалося скопіювати");
    }
  };

  const exportPng = async (svgMarkup, name, size) => {
    if (!svgMarkup) return;
    const image = new Image();
    const url = URL.createObjectURL(new Blob([svgMarkup], { type: "image/svg+xml" }));
    image.src = url;
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(url);
      notify("не вдалося зібрати png");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    canvas.getContext("2d").drawImage(image, 0, 0, size, size);
    URL.revokeObjectURL(url);
    canvas.toBlob((blob) => blob && downloadBlob(blob, `${name}.png`));
  };

  return { downloadBlob, copyText, exportPng };
}
