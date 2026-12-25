import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { editMoney, moneyDraft } from "@/lib/formatting";

type Props = Omit<ComponentProps<"input">, "type" | "onChange" | "value" | "ref"> & {
  value: number | string | undefined | null;
  onAmount: (raw: string) => void;
  monetary?: boolean;
  locale?: "fr" | "en";
};

/** Keep typed separators out of form state, including during partial decimal edits. */
export function MoneyInput({ value, onAmount, monetary = true, locale, ...props }: Props) {
  const { lang } = useLanguage();
  const english = (locale ?? (/^\/en(?:\/|$)/.test(location.pathname) ? "en" : lang)) === "en";
  const [draft, setDraft] = useState<{ raw: string; display: string; english: boolean } | null>(null);
  if (!monetary) return <Input {...props} type="number" value={value ?? ""} onChange={e => onAmount(e.target.value)} />;
  const raw = String(value ?? "");
  const same = draft && draft.english === english && (draft.raw === raw ||
    (raw !== "" && draft.raw !== "" && Number(draft.raw) === Number(raw)));
  const format = (s: string) => moneyDraft(s, english);
  const placeholder = props.placeholder;
  const shown = same && draft ? draft.display : format(raw);
  const dollar = <span aria-hidden="true" className="shrink-0">$</span>;
  return <span className="flex w-full min-w-0 flex-nowrap items-baseline gap-1" style={{ containerType: "inline-size" }}>
    {english && dollar}
    <Input {...props} type="text" inputMode={props.inputMode ?? "decimal"} data-money-input=""
    placeholder={placeholder && /^[\d .,\u00a0]+$/.test(placeholder) ? format(placeholder) : placeholder}
    value={shown}
    style={{ minWidth: 0, ...props.style, ...(shown.length > 7 ? {
      fontSize: `clamp(12px, calc((100cqi - 3rem) / ${shown.length * 0.63}), 16px)`
    } : {}) }}
    onBlur={e => { setDraft(null); props.onBlur?.(e); }}
    onChange={e => {
      const display = editMoney(e.currentTarget, english);
      const next = english ? display.replace(/,/g, "") : display.replace(/\s/g, "").replace(",", ".");
      if (!/^-?\d*(?:\.\d{0,2})?$/.test(next)) return;
      const amount = /\d/.test(next) ? next : "";
      if (amount && ((props.max != null && Number(amount) > Number(props.max)) ||
          (props.min != null && Number(amount) < Number(props.min)))) return;
      setDraft({ raw: amount, display, english });
      onAmount(amount);
    }}
    />
    {!english && dollar}
  </span>;
}
