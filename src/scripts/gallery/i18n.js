const plurals = new Intl.PluralRules("uk");
const nouns = { one: "іконка", few: "іконки", many: "іконок", other: "іконки" };
const ATTRS = ["aria-label", "placeholder", "title"];

export function createI18n(languagePicker) {
  let language = "uk";
  const nodes = Array.from(
    document.querySelectorAll(["[data-en]", ...ATTRS.map((n) => `[data-en-${n}]`)].join(",")),
    (node) => ({
      node,
      text: node.dataset.en ? [node.textContent, node.dataset.en] : null,
      attrs: ATTRS.flatMap((n) =>
        node.hasAttribute(`data-en-${n}`)
          ? [[n, node.getAttribute(n), node.getAttribute(`data-en-${n}`)]]
          : []
      ),
    })
  );

  const msg = (uk, en) => (language === "uk" ? uk : en);
  const countLabel = (n) => msg(nouns[plurals.select(n)], n === 1 ? "icon" : "icons");

  const apply = (next) => {
    language = next === "en" ? "en" : "uk";
    document.documentElement.lang = language;
    document.title = msg("бібліотека іконок · entiny icons", "icon library · entiny icons");
    languagePicker.value = language;
    for (const { node, text, attrs } of nodes) {
      if (text) node.textContent = msg(...text);
      for (const [name, uk, en] of attrs) node.setAttribute(name, msg(uk, en));
    }
  };

  return {
    get lang() { return language; },
    msg,
    countLabel,
    apply,
  };
}
