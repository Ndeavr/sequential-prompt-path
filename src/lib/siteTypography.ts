// Display layer only: keeps punctuation, units and quotation marks on the same
// line as the word or number they belong to. It never adds or removes a space;
// it only turns an existing ordinary space into a no-break space (U+00A0), so
// stored data, input values and English copy without such spaces are untouched.
const NBSP = "\u00a0";
const CLOSING = "[:;!?»›%‰…]";
const NOTE = "\\*(?!\\*)";
const AFTER = "(?:[\\s.,;:!?)\\]}»”\"'’]|$)";
// word␠: word␠? word␠» 30␠% note␠*
const beforeClosing = new RegExp("(?<=\\S) (?=(?:" + CLOSING + ")" + AFTER + ")", "gu");
// note␠* (never a multiplication or a Markdown marker)
const beforeNote = new RegExp("(?<=[^\\s\\d*]) (?=" + NOTE + AFTER + ")", "gu");
// «␠word
const afterOpening = /(?<=[«‹]) (?=\S)/gu;
// 350␠$ 12␠h 40␠km
const beforeUnit = /(?<=\d) (?=(?:[kMG]?\$|¢|€|°[CF]|km|kg|kWh|kW|m²|pi²|h|min)(?![\p{L}\p{N}]))/gu;
const candidate = /\S [:;!?»›%‰…*$¢€°kMGhm]|[«‹] \S/u;
const leading = new RegExp("^ (?=(?:" + CLOSING + "|" + NOTE + "|[kMG]?\\$)" + AFTER + ")", "u");
const excluded = "script,style,noscript,pre,code,kbd,samp,textarea,select,option,svg,math,[contenteditable]:not([contenteditable=false]),[data-typo-raw]";

/** Binds punctuation, units and quotation marks to their neighbour. Pure and idempotent. */
export function bindTypography(value: string): string {
  if (!value || !candidate.test(value)) return value;
  return value.replace(beforeClosing, NBSP).replace(beforeNote, NBSP).replace(afterOpening, NBSP).replace(beforeUnit, NBSP);
}

const inlineFlow = (el: Element) => !/^(?:block|flex|grid|table|list-item|flow-root|none)/.test(getComputedStyle(el).display);
const boxLayout = (el: Element) => /flex|grid/.test(getComputedStyle(el).display);

/** A fragment such as <strong>Label</strong> : text, or {count} %, starts with the space to bind. */
function bindFragmentStart(node: Text, value: string): string {
  if (!leading.test(value)) return value;
  const prev = node.previousSibling;
  const parent = node.parentElement;
  if (!prev || !parent || !/\S$/u.test(prev.textContent ?? "")) return value;
  if (prev instanceof Element && (prev.matches(excluded) || !inlineFlow(prev) || boxLayout(parent))) return value;
  if (!(prev instanceof Element) && !(prev instanceof Text)) return value;
  return NBSP + value.slice(1);
}

export function installSiteTypography(root: HTMLElement = document.body) {
  const apply = (node: Text) => {
    const parent = node.parentElement;
    const value = node.data;
    if (!parent || value.length < 2 || !value.includes(" ")) return;
    if (!candidate.test(value) && !leading.test(value)) return;
    if (parent.closest(excluded) || parent.isContentEditable) return;
    const shown = bindFragmentStart(node, bindTypography(value));
    if (shown !== value) node.data = shown;
  };
  const scan = (node: Node) => {
    if (node instanceof Text) return apply(node);
    if (!(node instanceof HTMLElement) || node.matches(excluded)) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const found: Text[] = [];
    let text: Node | null;
    while ((text = walker.nextNode())) found.push(text as Text);
    found.forEach(apply);
  };
  const observer = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === "characterData") apply(r.target as Text);
      else {
        for (const n of Array.from(r.addedNodes)) {
          scan(n);
          // A node inserted before a fragment can make that fragment bindable.
          if (n.nextSibling instanceof Text) apply(n.nextSibling);
        }
      }
    }
  });
  scan(root);
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}
