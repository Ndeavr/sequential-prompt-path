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
      const place = () => {
        const r = el.getBoundingClientRect();
        const top = vv?.offsetTop || 0,
          bottom = top + (vv?.height || innerHeight);
        const above = r.top - top,
          below = bottom - r.bottom;
        const up = below < 155 && above > below;
        const width = Math.min(Math.max(220, r.width), innerWidth - 20);
        position({
          position: "fixed",
          zIndex: 2147483600,
          left: Math.max(10, Math.min(r.left, innerWidth - width - 10)),
          width,
          maxHeight: Math.min(245, Math.max(45, (up ? above : below) - 10)),
          ...(up ? { bottom: innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
        });
      };
      place();
      const targets = [window, vv];
      targets.forEach((t) => {
        t?.addEventListener("resize", place);
        t?.addEventListener("scroll", place, true);
      });
      return () =>
        targets.forEach((t) => {
          t?.removeEventListener("resize", place);
          t?.removeEventListener("scroll", place, true);
        });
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
              style={box}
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
