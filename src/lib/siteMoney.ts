// Display layer only. Keep the original text per node so React can update
// interpolated prices without losing siblings or double-formatting them.
const gap = "[ \\u00a0\\u202f\\t]";
const number = "(?:\\d{1,3}(?:[ ,.'\\u00a0\\u202f]\\d{3})+|\\d+)(?:[.,]\\d{1,2})?";
const pattern = new RegExp(
  "(?<![\\d.,])(?:(CA|US|C)?\\$" + gap + "*([+−-]?" + number + ")(?!\\d)|(" +
  number + ")" + gap + "*\\$(?![0-9])(?:" + gap + "*(CA|US|CAD|USD)\\b)?)", "g"
);
const space = "\u00a0";
const excluded = "script,style,noscript,pre,code,kbd,samp,textarea,select,option,svg,math,input,[role=\"textbox\"],[data-typography-raw],[contenteditable]:not([contenteditable=false]),[data-money-raw]";
type Language = "fr" | "en";

// Length-preserving: retain the editorial spacing but prevent a line break
// next to closing punctuation or immediately inside an opening delimiter.
// Never insert spaces, remove characters, or reinterpret an amount.
const horizontal = "[ \\t\\u00a0\\u202f]";
const closing = "[:;!?%,.)\\]\\}»”’…*]";
const opening = "[«“‘(\\[\\{]";
const beforeClosing = new RegExp("(\\S)(" + horizontal + "+)(?=" + closing + ")", "gu");
const afterOpening = new RegExp("(" + opening + ")(" + horizontal + "+)(?=\\S)", "gu");
const beforeCurrency = new RegExp("(\\d)(" + horizontal + "+)(?=[$€£¥](?!\\d))", "gu");
const afterCurrency = new RegExp("([$€£¥])(" + horizontal + "+)(?=\\d)", "gu");
const glue = (_match: string, previous: string, spaces: string) => previous + spaces.replace(/[ \t]/g, "\u00a0");

export function protectDisplayTypography(value: string) {
  return value
    .replace(beforeClosing, glue)
    .replace(afterOpening, glue)
    .replace(beforeCurrency, glue)
    .replace(afterCurrency, glue);
}

const inlineTags = new Set(["SPAN", "STRONG", "B", "EM", "I", "A", "ABBR", "SMALL", "SUP", "SUB", "MARK"]);
function inlineText(node: Node | null): string {
  if (node instanceof Text) return node.data;
  if (!(node instanceof HTMLElement) || !inlineTags.has(node.tagName) || node.matches(excluded)) return "";
  // The common JSX case is inline text (not a flex/grid item or block).
  const display = getComputedStyle(node).display;
  if (display && display !== "inline" && display !== "contents") return "";
  return node.textContent ?? "";
}
function protectTextRun(value: string, first: Text, last: Text) {
  const before = inlineText(first.previousSibling).at(-1) ?? "";
  const after = inlineText(last.nextSibling)[0] ?? "";
  return protectDisplayTypography(before + value + after).slice(before.length, before.length + value.length);
}
function needsTextUpdate(node: Text) {
  const value = node.data;
  return value.includes("$") || protectDisplayTypography(value) !== value ||
    (/(^[ \t\u00a0\u202f]|[ \t\u00a0\u202f]$)/.test(value) &&
      protectTextRun(value, node, node) !== value);
}


function formatted(source: string, language: Language) {
  const sign = source.match(/^[+−-]/)?.[0] ?? "";
  const digits = source.slice(sign.length);
  const cents = digits.match(/[.,](\d{1,2})$/);
  const whole = (cents ? digits.slice(0, cents.index) : digits).replace(/\D/g, "");
  const group = language === "fr" ? space : ",";
  return sign + whole.replace(/\B(?=(\d{3})+(?!\d))/g, group) +
    (cents ? (language === "fr" ? "," : ".") + cents[1] : "");
}

export function formatMoneyText(value: string, language?: Language) {
  if (!value.includes("$")) return value;
  return value.replace(pattern, (match, prefix, before, after, suffix, offset) => {
    // Keep explicit currency designations. No currency conversion or rounding.
    const lang = language ?? (before ? "en" : "fr");
    const amount = formatted(before ?? after, lang);
    const code = prefix ?? suffix;
    const symbol = code ? (code.startsWith("US") ? "US" : "CA") : "";
    if (before && !prefix && /(?:CA|US|C)$/.test(value.slice(Math.max(0, offset - 2), offset))) return match;
    return lang === "fr"
      ? amount + space + "$" + (symbol ? space + symbol : "")
      : symbol + "$" + amount;
  });
}

type RecordText = { source: string; shown: string };
export function installSiteMoney(root: HTMLElement = document.body) {
  const originals = new WeakMap<Text, RecordText>();
  // Split price typography (e.g. <strong>5000</strong> $) keeps both elements.
  const splitAmount = (el: HTMLElement) => {
    if (!el.children.length || el.children.length > 3 || el.childNodes.length > 5) return false;
    // React may replace the digits while reusing a symbol hidden on locale reversal.
    const text = Array.from(el.childNodes, node => {
      const leaf = node instanceof Text ? node : node.childNodes.length === 1 ? node.firstChild : null;
      return leaf instanceof Text ? sourceOf(leaf) : node.textContent ?? "";
    }).join("").trim();
    return text.includes("$") && text.length <= 32 && text.replace(pattern, "") === "" && !el.querySelector("input,select,button,textarea");
  };
  const sourceOf = (node: Text) => {
    const saved = originals.get(node);
    return saved?.shown === node.data ? saved.source : node.data;
  };
  let route = location.pathname;
  const language = (el: HTMLElement): Language | undefined => {
    const local = el.closest("[lang]") as HTMLElement | null;
    if (local && local !== document.documentElement) return local.lang.startsWith("en") ? "en" : "fr";
    if (/^\/en(?:\/|$)/.test(location.pathname)) return "en";
    if (/^\/fr(?:\/|$)/.test(location.pathname)) return "fr";
    // Shared routes such as /entrepreneurs retain the shell's fr-CA metadata.
    // Prefer the active UI language, including immediately after a toggle.
    const pref = root.dataset.moneyLocale;
    if (pref === "en" || pref === "fr") return pref;
    const page = document.documentElement.lang;
    if (/^en\b/i.test(page)) return "en";
    if (/^fr-/i.test(page)) return "fr";
    return undefined;
  };
  const setText = (n: Text, source: string, shown: string) => {
    if (source !== shown) originals.set(n, { source, shown });
    else originals.delete(n);
    if (n.data !== shown) n.data = shown;
  };
  function update(el: HTMLElement) {
    if (!el.isConnected || el.closest(excluded) || el.isContentEditable) return;
    if (el.parentElement && splitAmount(el.parentElement) && !el.children.length &&
        Array.from(el.childNodes).some(n => n instanceof Text && /^\s*\$\s*$/.test(sourceOf(n)))) {
      update(el.parentElement);
      return;
    }
    if (splitAmount(el)) {
      const nodes = Array.from(el.childNodes).map(node =>
        node instanceof Text ? node : node.childNodes.length === 1 ? node.firstChild : null
      ).filter((n): n is Text => n instanceof Text);
      const digits = nodes.find(n => /^\s*\d[\d ,.'\u00a0\u202f]*\s*$/.test(sourceOf(n)));
      const symbol = nodes.find(n => sourceOf(n).trim() === "$");
      if (digits && symbol) {
        const lang = language(el) ?? (nodes.indexOf(digits) < nodes.indexOf(symbol) ? "fr" : "en");
        const original = sourceOf(digits);
        const price = formatted(original.trim(), lang);
        const reversed = (nodes.indexOf(digits) < nodes.indexOf(symbol)) !== (lang === "fr");
        setText(digits, original, reversed ? formatMoneyText(price + space + "$", lang) : price);
        setText(symbol, sourceOf(symbol), reversed ? "" : lang === "fr" ? space + "$" : "$");
      }
      el.dataset.moneyLayout = "amount";
      return;
    }
    let run: Text[] = [];
    let money = false;
    const flush = () => {
      if (!run.length) return;
      const raw = run.map(sourceOf);
      const joined = raw.join("");
      const lang = language(el);
      const result = formatMoneyText(joined, lang);
      const display = protectTextRun(result, run[0], run[run.length - 1]);
      pattern.lastIndex = 0;
      if (pattern.test(joined)) money = true;
      // Map each formatted character back to its original text node.
      // Splitting by digit count preserves dynamic React number boundaries.
      let start = 0;
      let wanted = 0;
      let seen = 0;
      for (let i = 0; i < run.length; i++) {
        wanted += raw[i].match(/\d/g)?.length ?? 0;
        let end = start;
        if (result === joined) end += raw[i].length;
        else if (i === run.length - 1) end = result.length;
        else {
          while (end < result.length && seen < wanted) {
            if (/\d/.test(result[end++])) seen++;
          }
          if (seen === wanted && !/\d$/.test(raw[i])) {
            while (end < result.length && !/\d/.test(result[end])) end++;
          }
        }
        setText(run[i], raw[i], display.slice(start, end));
        start = end;
      }
      run = [];
    };
    for (const node of Array.from(el.childNodes)) {
      if (node instanceof Text) run.push(node);
      else flush();
    }
    flush();
    const only = money && el.childElementCount === 0 && el.textContent!.trim().replace(pattern, "").length === 0;
    if (money) el.dataset.moneyLayout = only ? "amount" : "inline";
    else delete el.dataset.moneyLayout;
  }
  const pending = new Set<HTMLElement>();
  function scan(node: Node) {
    if (node instanceof Text) {
      if (node.parentElement) pending.add(node.parentElement);
      return;
    }
    if (!(node instanceof HTMLElement) || node.matches(excluded)) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let text: Node | null;
    while ((text = walker.nextNode())) {
      if (text.parentElement && (needsTextUpdate(text as Text) || originals.has(text as Text))) pending.add(text.parentElement);
    }
  }
  // Fit large, isolated prices inside narrow cards. Never truncate the cents.
  let frame = 0;
  const sizes = new Set<HTMLElement>();
  function scheduleFit(el: HTMLElement) {
    sizes.add(el);
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const list = Array.from(sizes).filter(n => n.isConnected);
      sizes.clear();
      for (const n of list) n.style.removeProperty("--unpro-price-size");
      const changes: [HTMLElement, number][] = [];
      for (const n of list) {
        if (n.dataset.moneyLayout !== "amount" || !n.parentElement) continue;
        const parent = n.parentElement;
        const style = getComputedStyle(parent);
        const available = parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const width = Math.max(n.scrollWidth, n.getBoundingClientRect().width);
        const limit = Math.min(available || Infinity, n.clientWidth || Infinity);
        if (limit > 0 && width > limit + 1) {
          changes.push([n, Math.max(11, Math.floor(parseFloat(getComputedStyle(n).fontSize) * limit / width))]);
        }
      }
      for (const [n, px] of changes) n.style.setProperty("--unpro-price-size", px + "px");
    });
  }
  const resize = () => root.querySelectorAll<HTMLElement>('[data-money-layout="amount"]').forEach(scheduleFit);
  window.addEventListener("resize", resize, { passive: true });
  const drain = () => {
    for (const el of pending) {
      update(el);
      const parent = el.parentElement;
      if (parent && (parent.dataset.moneyLayout || (el.textContent?.trim() === "$" && splitAmount(parent)))) update(parent);
      if (el.dataset.moneyLayout === "amount" || el.style?.getPropertyValue("--unpro-price-size")) scheduleFit(el);
      if (parent?.dataset.moneyLayout === "amount") scheduleFit(parent);
    }
    pending.clear();
  };
  const observer = new MutationObserver(records => {
    if (route !== location.pathname || records.some(r => r.type === "attributes")) {
      route = location.pathname;
      scan(root);
    }
    for (const r of records) {
      if (r.type === "characterData") {
        const text = r.target as Text;
        if (originals.get(text)?.shown === text.data) continue;
        if (needsTextUpdate(text) || originals.has(text) || text.parentElement?.hasAttribute("data-money-layout") || text.parentElement?.parentElement?.dataset.moneyLayout === "amount" ||
            text.previousSibling instanceof Text || text.nextSibling instanceof Text) scan(text);
      } else if (r.type === "childList") {
        if (r.target instanceof HTMLElement && r.target.hasAttribute("data-money-layout")) pending.add(r.target);
        for (const n of Array.from(r.addedNodes)) scan(n);
        if (r.target instanceof HTMLElement && Array.from(r.target.childNodes).some(n => n instanceof Text && needsTextUpdate(n))) pending.add(r.target);
      }
    }
    drain();
  });
  scan(root);
  drain();
  observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["lang","data-money-locale"] });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", resize);
    cancelAnimationFrame(frame);
  };
}
