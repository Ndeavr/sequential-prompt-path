import { forwardRef, useState, useId, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { Input } from "./input";
import { useLanguage } from "./LanguageToggle";
import {
  normalizeChoice,
  suggest,
  type ChoiceKind,
} from "@/lib/expectedChoices";

type Props = React.ComponentPropsWithoutRef<"input"> & {
  kind?: ChoiceKind;
  bare?: boolean;
  many?: boolean;
  onPick?: (value: string) => void;
};
// Explicitly enabled only for free-text fields. Do not infer from translated labels.
export const SuggestedInput = forwardRef<HTMLInputElement, Props>(
  function SuggestedInput(
    {
      kind,
      bare,
      many,
      onPick,
      onFocus,
      onBlur,
      onChange,
      onKeyDown,
      ...props
    },
    ref,
  ) {
    const { lang } = useLanguage();
    const uid = useId();
    const [el, setEl] = useState<HTMLInputElement | null>(null);
    const [value, setValue] = useState("");
    const [active, setActive] = useState(0);
    const [open, setOpen] = useState(false);
    const [box, position] = useState<React.CSSProperties>({});
    const list = useRef<HTMLDivElement>(null);
    const [complete, mark] = useState(false);
    const pieces = many ? value.split(",").map((x) => x.trim()) : [value];
    const query = complete ? "" : pieces.pop() || "";
    const chosen = pieces.filter(Boolean);
    const options = kind
      ? suggest(kind, query, lang === "en", chosen).filter(
          (x) => !props.maxLength || x.length <= props.maxLength,
        )
      : [];
    const visible = !!(el && open && kind && (options.length || chosen.length));
    useLayoutEffect(() => {
      if (!el || !visible) return;
      const vv = window.visualViewport;
      // The menu renders inside the dialog (focus trap, scroll lock and pointer
      // events stay valid). A dialog that is transformed or animated becomes the
      // containing block of fixed descendants and may clip them, so coordinates
      // are measured against the real origin and kept inside the visible area.
      const host = (el.closest('[role="dialog"],dialog') as HTMLElement | null) || null;
      let last = "";
      const probe = host ? document.createElement("div") : null;
      if (probe) {
        probe.setAttribute("aria-hidden", "true");
        probe.style.cssText =
          "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none";
        host!.appendChild(probe);
      }
      const place = () => {
        const r = el.getBoundingClientRect();
        let ox = 0,
          oy = 0;
        let top = vv?.offsetTop || 0,
          bottom = top + (vv?.height || innerHeight),
          left = 0,
          right = innerWidth;
        if (host) {
          const o = probe!.getBoundingClientRect();
          ox = o.left;
          oy = o.top;
          const cs = getComputedStyle(host);
          if (ox || oy || cs.overflowY !== "visible" || cs.overflowX !== "visible") {
            const h = host.getBoundingClientRect();
            top = Math.max(top, h.top);
            bottom = Math.min(bottom, h.bottom);
            left = Math.max(left, h.left);
            right = Math.min(right, h.right);
          }
        }
        const above = r.top - top,
          below = bottom - r.bottom;
        const up = below < 155 && above > below;
        const room = Math.max(120, right - left - 20);
        const width = Math.min(Math.max(220, r.width), room);
        const x = Math.max(left + 10, Math.min(r.left, right - width - 10));
        const y = up ? r.top - 4 : r.bottom + 4;
        const maxHeight = Math.min(245, Math.max(45, (up ? above : below) - 10));
        const key = [x - ox, y - oy, width, maxHeight, up].map((n) => (typeof n === "number" ? Math.round(n) : n)).join("|");
        if (key === last) return;
        last = key;
        position({
          position: "fixed",
          zIndex: 2147483600,
          left: x - ox,
          top: y - oy,
          width,
          maxHeight,
          transform: up ? "translateY(-100%)" : undefined,
        });
      };
      place();
      // Follows scroll, resize, the on-screen keyboard and the dialog's own
      // opening animation while the menu is open.
      let frame = requestAnimationFrame(function tick() {
        place();
        frame = requestAnimationFrame(tick);
      });
      const targets = [window, vv];
      targets.forEach((t) => {
        t?.addEventListener("resize", place);
        t?.addEventListener("scroll", place, true);
      });
      // Escape closes the menu only; the surrounding dialog stays open.
      const escape = (e: KeyboardEvent) => {
        if (e.key !== "Escape" || e.target !== el || e.isComposing) return;
        e.preventDefault();
        setOpen(false);
      };
      window.addEventListener("keydown", escape, true);
      return () => {
        cancelAnimationFrame(frame);
        probe?.remove();
        window.removeEventListener("keydown", escape, true);
        targets.forEach((t) => {
          t?.removeEventListener("resize", place);
          t?.removeEventListener("scroll", place, true);
        });
      };
    }, [el, visible]);
    function write(next: string, committed: boolean) {
      if (!el || (props.maxLength && next.length > props.maxLength)) return;
      // Use the same input event as typing so masks, validation and registered forms still run.
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(el, next);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      setValue(el.value);
      mark(committed);
      setActive(0);
      setOpen(!!many);
    }
    function accept(label: string) {
      if (onPick) {
        onPick(label);
        setOpen(false);
        return;
      }
      write(many ? [...chosen, label].join(", ") : label, !!many);
    }
    const Control = bare ? "input" : Input;
    return (
      <>
        <Control
          {...props}
          ref={ref}
          {...(kind
            ? {
                role: "combobox",
                "aria-expanded": visible,
                "aria-autocomplete": "list" as const,
                "aria-controls": visible ? uid : undefined,
                "aria-activedescendant":
                  visible && options[active] ? uid + "-" + active : undefined,
                autoComplete: props.autoComplete ?? "off",
              }
            : {})}
          onFocus={(e) => {
            onFocus?.(e);
            if (!kind) return;
            setEl(e.currentTarget);
            setValue(e.currentTarget.value);
            mark(!!many && !!e.currentTarget.value);
            setActive(0);
            setOpen(true);
          }}
          onBlur={(e) => {
            setOpen(false);
            onBlur?.(e);
          }}
          onChange={(e) => {
            const input = e.currentTarget;
            if (
              many &&
              complete &&
              value &&
              input.value.startsWith(value) &&
              input.value.length > value.length &&
              !input.value.slice(value.length).startsWith(",")
            ) {
              input.value = value + ", " + input.value.slice(value.length);
            }
            setValue(input.value);
            setActive(0);
            mark(false);
            setOpen(true);
            onChange?.(e);
          }}
          onKeyDown={(e) => {
            if (!e.nativeEvent.isComposing && kind) {
              if (e.key === "Escape" && visible) {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                return;
              }
              if (options.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
                e.preventDefault();
                setOpen(true);
                const n = !open
                  ? 0
                  : (active +
                      (e.key === "ArrowDown" ? 1 : -1) +
                      options.length) %
                    options.length;
                setActive(n);
                document
                  .getElementById(uid + "-" + n)
                  ?.scrollIntoView({ block: "nearest" });
                return;
              }
              if (
                visible &&
                e.key === "Enter" &&
                query.trim() &&
                options[active] &&
                (many ||
                  onPick ||
                  normalizeChoice(options[active]) !== normalizeChoice(query) ||
                  options[active] !== query)
              ) {
                e.preventDefault();
                e.stopPropagation();
                accept(options[active]);
                return;
              }
            }
            onKeyDown?.(e);
          }}
        />
        {el &&
          visible &&
          createPortal(
            <div
              ref={list}
              id={uid}
              role="listbox"
              aria-label={lang === "en" ? "Suggestions" : "Suggestions"}
              style={{ ...box, pointerEvents: "auto" }}
              className="overflow-y-auto overscroll-contain rounded-xl border border-slate-300 bg-white p-1 text-left text-base text-slate-950 shadow-xl"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => e.stopPropagation()}
            >
              {options.map((x, i) => (
                <button
                  key={x}
                  type="button"
                  role="option"
                  id={uid + "-" + i}
                  tabIndex={-1}
                  aria-selected={active === i}
                  className={
                    "block min-h-11 w-full rounded-lg px-3 py-2 text-left hover:bg-sky-100 " +
                    (i === active ? "bg-sky-100 font-semibold" : "")
                  }
                  onClick={() => accept(x)}
                >
                  {x}
                </button>
              ))}
              {chosen.map((x, i) => (
                <button
                  type="button"
                  key={"remove-" + i}
                  tabIndex={-1}
                  className="m-1 min-h-11 rounded-xl bg-slate-100 px-3"
                  onClick={() =>
                    write(
                      [...chosen.filter((_, j) => j !== i), query]
                        .filter(Boolean)
                        .join(", "),
                      !query,
                    )
                  }
                >
                  {x} ×
                </button>
              ))}
            </div>,
            el.closest('[role="dialog"],dialog') || document.body,
          )}
      </>
    );
  },
);
