import { useLanguage } from "@/components/ui/LanguageToggle";
/**
 * UNPRO — Ajuster l'objectif du plan personnalisé (route plan-personnalise).
 *
 * Objectif de chiffre d'affaires OU de profit, horizon, panier, conversion,
 * marge (obligatoire pour le profit), capacité en RENDEZ-VOUS par mois,
 * répartition facultative par taille de projet. Curseur + saisie numérique :
 * chaque changement recalcule l'estimation et demande un nouveau devis
 * serveur. Les réponses tardives sont ignorées; le paiement reste bloqué
 * tant que le devis affiché ne correspond pas aux entrées.
 * Hypothèses ≠ déclarations; aucun revenu n'est promis.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fetchPricingQuote, type PricingQuote } from "@/services/contractorPricingQuoteService";
import { editMoney, moneyDraft, formatQuebecNumber, parseQuebecNumber } from "@/lib/formatting";
import {
  SIZE_LABELS, activeMix, appointmentOutcome, goalNeeds, goalQuotePatch, goalSignature, initialAppointments, normalizeSizeMix, sizeMixTotal, validateGoal, weightedEconomics,
  type GoalError, type GoalInputs, type ProjectSizeCode, type ProjectSizeEntry, type SizeStance,
} from "@/lib/pricing/planGoalModel";

const ERR: Record<GoalError, string> = {
  invalid_amount: "L'objectif doit être supérieur à 0 $.",
  invalid_horizon: "L'horizon doit être entre 1 et 36 mois.",
  invalid_basket: "Indiquez un panier moyen supérieur à 0 $.",
  invalid_conversion: "La conversion doit être entre 1 % et 100 %.",
  missing_margin: "Indiquez votre marge pour un objectif de profit.",
  invalid_margin: "La marge doit être supérieure à 0 % et au plus 100 %.",
  invalid_capacity: "Indiquez une capacité entière d'au moins 1 rendez-vous par mois.",
  invalid_appointments: "Choisissez au moins 1 rendez-vous par mois.",
  invalid_size_mix: "Chaque part doit être entre 0 % et 100 %.",
  invalid_size_share: "Chaque taille retenue doit avoir une part de rendez-vous entre 0 % et 100 %.",
  invalid_size_basket: "Chaque taille retenue doit avoir une valeur de contrat supérieure à 0 $.",
  invalid_size_conversion: "Chaque taille retenue doit avoir une conversion entre 1 % et 100 %.",
  invalid_size_range: "Une fourchette doit avoir un minimum inférieur au maximum.",
  size_mix_total: "Les parts des rendez-vous doivent totaliser 100 %.",
};

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const money = (n: number) => formatQuebecNumber(Math.round(n), "$");
const SIZE_CODES: ProjectSizeCode[] = ["small", "medium", "large"];

export function inputsFromQuote(quote: Pick<PricingQuote, "input_payload" | "target_monthly_appointments">, now = new Date()): GoalInputs {
  const p = (quote.input_payload ?? {}) as Record<string, unknown>;
  const qual = (p.qualification ?? {}) as Record<string, unknown>;
  const conv = num(p.conversion_pct) ?? (num(p.close_rate_estimate) && (p.close_rate_estimate as number) > 0 ? Math.round((p.close_rate_estimate as number) * 10000) / 100 : null);
  const basket = num(p.avg_sale) ?? (num(p.average_project_value) && (p.average_project_value as number) > 0 ? (p.average_project_value as number) : null);
  const yearEnd = Math.max(1, 12 - now.getMonth());
  const capacity = num(p.monthly_capacity) ?? num(qual.capacity_max);
  const mix = (p.project_size_mix as { sizes?: ProjectSizeEntry[] } | undefined)?.sizes;
  return {
    kind: p.goal_kind === "profit" ? "profit" : "sales",
    amount: num(p.goal_amount),
    horizonMonths: num(p.horizon_months) ?? (p.horizon === "year_end" ? yearEnd : 12),
    basket,
    conversionPct: conv,
    marginPct: num(p.margin_pct),
    capacityPerMonth: capacity && capacity >= 1 ? Math.round(capacity) : null,
    appointmentsPerMonth: num(p.target_monthly_appointments) ?? num(quote.target_monthly_appointments),
    sizes: Array.isArray(mix) ? mix : [],
  };
}

function NumField(props: { id: string; label: string; value: number | null; onChange: (v: number | null) => void; unit?: string; hint?: string; testId?: string }) {
  const { lang: uiLang } = useLanguage();
  const englishMoney = /^\/en(?:\/|$)/.test(window.location.pathname) || uiLang === "en";
  const en = props.unit === "$" && englishMoney;
  const read = (s: string) => parseQuebecNumber(en ? s.replace(/,/g, "") : s);
  const external = props.value === null ? "" : props.unit === "$" ? moneyDraft(String(props.value), en) : String(props.value).replace(".", ",");
  const [raw, setRaw] = useState(external);
  useEffect(() => {
    const parsed = read(raw);
    if (parsed !== props.value) setRaw(external);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.value]);
  useEffect(() => { setRaw(external); }, [en]);
  return (
    <div>
      <label htmlFor={props.id} className="mb-1 block text-sm font-medium text-white/90">{props.label}</label>
      <div className="flex items-center gap-2">
        {en && <span className="shrink-0 text-sm text-white/70">$</span>}
        <input id={props.id} data-testid={props.testId} inputMode="decimal" enterKeyHint="done" autoComplete="off" value={raw}
          onChange={(e) => { const next = props.unit === "$" ? editMoney(e.currentTarget, en) : e.target.value;
            setRaw(next);
            props.onChange(read(next)); }}
          onBlur={() => { if (props.unit === "$" && props.value !== null) setRaw(external); }}
          className="min-h-12 min-w-0 w-full tabular-nums rounded-xl border border-white/25 bg-white/[0.06] px-4 text-[16px] text-white focus:outline-none focus:ring-2 focus:ring-amber-400" />
        {props.unit && !en && <span className="shrink-0 whitespace-nowrap text-sm text-white/70">{props.unit}</span>}
      </div>
      {props.hint && <p className="mt-1 text-[12px] text-white/60">{props.hint}</p>}
    </div>
  );
}

export interface GoalAdjusterState { dirty: boolean; recomputing: boolean; valid: boolean; error: string | null }

export function PlanGoalAdjuster({ quote, onQuote, onState }: {
  quote: PricingQuote;
  onQuote: (q: PricingQuote) => void;
  onState: (s: GoalAdjusterState) => void;
}) {
  const explicitTier = typeof quote.input_payload?.entry_tier_cents === "number";
  const legacy = !explicitTier && quote.input_payload?.personalized_volume !== true;
  const [requestedTier, requestVolume] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [inputs, setInputs] = useState<GoalInputs>(() => {
    const i = inputsFromQuote(quote);
    return { ...i, appointmentsPerMonth: initialAppointments(legacy && goalNeeds(i) ? { ...i, appointmentsPerMonth: null } : i) };
  });
  const [recomputing, setRecomputing] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sizesOpen, setSizesOpen] = useState((inputs.sizes ?? []).length > 0);
  const reqId = useRef(0);
  const set = (p: Partial<GoalInputs>) => setInputs((cur) => {
    const next = { ...cur, ...p };
    // A financial edit requests the required pace. A direct slider edit stays explicit.
    if (!("appointmentsPerMonth" in p) && goalNeeds(next)) {
      next.appointmentsPerMonth = initialAppointments({ ...next, appointmentsPerMonth: null });
    }
    return next;
  });

  const errors = validateGoal(inputs);
  const needs = goalNeeds(inputs);
  const appts = inputs.appointmentsPerMonth;
  const outcome = appts ? appointmentOutcome(inputs, appts) : null;
  const eco = weightedEconomics(inputs);
  const valid = errors.length === 0 && !!appts && !!inputs.capacityPerMonth && appts <= inputs.capacityPerMonth;
  const patch = useMemo(() => (valid && appts ? goalQuotePatch(inputs, appts) : null), [inputs, appts, valid]);
  const wanted = patch ? goalSignature(patch) : null;
  const current = goalSignature(quote.input_payload as Record<string, unknown>);
  const dirty = !!wanted && (wanted !== current || legacy || requestedTier === quote.id && explicitTier);

  useEffect(() => { onState({ dirty: dirty || !valid, recomputing, valid, error: serverError }); }, [dirty, valid, recomputing, serverError, onState]);

  // Recalcul serveur (anti-rebond) : seule la dernière demande peut s'appliquer.
  useEffect(() => {
    const id = ++reqId.current;
    setServerError(null);
    setRecomputing(false);
    if (!dirty || !patch) return;
    const timeout = setTimeout(() => {
      if (id !== reqId.current) return;
      reqId.current++;
      setServerError("Le calcul prend trop de temps. Réessayez.");
      setRecomputing(false);
    }, 20000);
    const t = setTimeout(async () => {
      setRecomputing(true);
      setServerError(null);
      try {
        const { data, error } = await supabase.functions.invoke("compute-pricing-quote", {
          body: { ...(quote.input_payload ?? {}), ...patch, personalized_volume: true, entry_tier_cents: undefined, quote_id: undefined },
        });
        const newId = (data as { quote_id?: string } | null)?.quote_id;
        if (error || !newId) throw new Error("quote");
        const q = await fetchPricingQuote(newId);
        if (id !== reqId.current) return; // réponse périmée : ignorée
        if (!q || q.pricing_explanation?.entry_tier ||
            (q.pricing_explanation as { personalized_volume?: boolean } | null)?.personalized_volume !== true ||
            q.input_payload?.personalized_volume !== true || goalSignature(q.input_payload) !== wanted ||
            q.target_monthly_appointments !== patch.target_monthly_appointments ||
            (q.guaranteed_appointments && q.guaranteed_appointments !== patch.target_monthly_appointments)) {
          throw new Error("quote");
        }
        onQuote(q);
      } catch {
        if (id === reqId.current) setServerError("La proposition n'a pas pu être recalculée. Vos valeurs sont conservées; réessayez.");
      } finally {
        clearTimeout(timeout);
        if (id === reqId.current) setRecomputing(false);
      }
    }, 600);
    return () => { clearTimeout(timeout); clearTimeout(t); reqId.current++; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, retry, dirty]);

  const cap = inputs.capacityPerMonth ?? 0;
  const setSize = (code: ProjectSizeCode, p: Partial<ProjectSizeEntry>) => {
    const list = [...(inputs.sizes ?? [])];
    const i = list.findIndex((s) => s.code === code);
    if (i >= 0) list[i] = { ...list[i], ...p }; else list.push({ code, ...p });
    set({ sizes: list });
  };

  return (
    <section className="rounded-[28px] border border-white/10 bg-white/[0.04] p-5 mb-4" data-testid="goal-adjuster" aria-labelledby="goal-adjuster-title">
      <h2 id="goal-adjuster-title" className="text-lg font-semibold">Ajuster mon objectif</h2>
      <p className="mt-1 text-[12px] text-white/65">Vos hypothèses, modifiables. Estimation seulement : aucun revenu n'est garanti.</p>

      <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type d'objectif">
        {(["sales", "profit"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={inputs.kind === k} onClick={() => set({ kind: k })}
            className={`min-h-11 rounded-[18px] border px-3 text-sm ${inputs.kind === k ? "border-amber-400 bg-amber-500/15 text-amber-100" : "border-white/15 bg-white/5 text-white/85"}`}>
            {k === "sales" ? "Chiffre d'affaires ajouté" : "Profit ajouté"}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <NumField id="goal-amount" testId="goal-amount" label={inputs.kind === "sales" ? "Objectif de chiffre d'affaires (CAD HT)" : "Objectif de profit (CAD HT)"} value={inputs.amount} unit="$" onChange={(v) => set({ amount: v })} />
        <NumField id="goal-horizon" testId="goal-horizon" label="Horizon" value={inputs.horizonMonths} unit="mois" onChange={(v) => set({ horizonMonths: v === null ? 0 : Math.round(v) })} />
        <NumField id="goal-basket" testId="goal-basket" label="Panier moyen (hypothèse)" value={inputs.basket} unit="$" onChange={(v) => set({ basket: v })} hint={eco.source === "declared_mix" ? `Remplacé par votre répartition : ${eco.basket ? `${money(eco.basket)} par contrat gagné` : "répartition à corriger"}` : undefined} />
        <NumField id="goal-conversion" testId="goal-conversion" label="Conversion rendez-vous → contrat (hypothèse)" value={inputs.conversionPct} unit="%" onChange={(v) => set({ conversionPct: v })} hint={eco.source === "declared_mix" ? `Remplacée par votre répartition : ${eco.conversionPct !== null ? `${new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 2 }).format(eco.conversionPct)} %` : "répartition à corriger"}` : undefined} />
        <NumField id="goal-margin" testId="goal-margin" label={inputs.kind === "profit" ? "Marge bénéficiaire (requise)" : "Marge bénéficiaire (facultative)"} value={inputs.marginPct} unit="%" onChange={(v) => set({ marginPct: v })} />
        <NumField id="goal-capacity" testId="goal-capacity" label="Capacité déclarée (rendez-vous par mois)" value={inputs.capacityPerMonth} unit="RDV/mois" onChange={(v) => set({ capacityPerMonth: v === null ? null : Math.round(v),...(!inputs.amount ? { appointmentsPerMonth: v && appts && appts > v ? Math.max(1, Math.round(v)) : appts } : {}) })} hint="Des rencontres avec des clients, pas des contrats ni des chantiers." />
      </div>

      {errors.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 text-sm text-amber-200" data-testid="goal-errors">
          {errors.map((e) => <li key={e}>{ERR[e]}</li>)}
        </ul>
      )}

      {needs && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-sm text-white/85" data-testid="goal-needs">
          <p>Pour <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(inputs.amount ?? 0)}</span> sur {inputs.horizonMonths} mois : <strong data-testid="needs-contracts">{needs.contractsTotal} contrats</strong>, <strong data-testid="needs-appointments">{needs.appointmentsTotal} rendez-vous</strong>, soit {(needs.appointmentsTotal / inputs.horizonMonths).toLocaleString("fr-CA", { maximumFractionDigits: 2 })} RDV/mois en moyenne. Pour un rythme fixe, prévoyez <strong data-testid="needs-monthly">{needs.appointmentsPerMonthNeeded} rendez-vous par mois</strong>.</p>
          <p className="mt-1 text-white/70">Valeur commerciale attendue d'un rendez-vous selon vos hypothèses : <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(needs.expectedValuePerAppointment)}</span> ({inputs.kind === "profit" ? "panier × conversion × marge" : "panier × conversion"}). Ce n'est pas le tarif UNPRO.</p>
          {appts !== Math.min(cap, needs.appointmentsPerMonthNeeded) && (
            <button type="button" className="mt-2 min-h-11 rounded-xl border border-amber-300/50 px-3 text-amber-200"
              onClick={() => set({ appointmentsPerMonth: Math.min(cap, needs.appointmentsPerMonthNeeded) })}>
              Recalculer le devis pour {Math.min(cap, needs.appointmentsPerMonthNeeded)} RDV/mois
            </button>
          )}
          {needs.capacityGap > 0 && (
            <div className="mt-2 space-y-2" data-testid="capacity-gap">
              <p className="text-amber-200">Votre capacité déclarée ({cap} RDV/mois) est inférieure au besoin ({needs.appointmentsPerMonthNeeded} RDV/mois). Écart : {needs.capacityGap} RDV/mois.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="min-h-11 rounded-full border border-white/20 px-4 text-sm" data-testid="fit-goal-to-capacity"
                  onClick={() => { const o = appointmentOutcome(inputs, cap); if (o) set({ amount: inputs.kind === "profit" && o.horizonProfit !== null ? o.horizonProfit : o.horizonRevenue, appointmentsPerMonth: cap }); }}>
                  Ajuster l'objectif à ma capacité
                </button>
                <button type="button" className="min-h-11 rounded-full border border-white/20 px-4 text-sm" data-testid="raise-capacity"
                  onClick={() => document.getElementById("goal-capacity")?.focus()}>
                  Modifier ma capacité
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {cap >= 1 && (
        <div className="mt-4">
          <label htmlFor="goal-appointments-range" className="block text-sm font-medium text-white/90">Rendez-vous par mois visés</label>
          <div className="mt-2 flex items-center gap-3">
            <input id="goal-appointments-range" type="range" min={1} max={cap} step={1} value={Math.min(appts ?? 1, cap)} data-testid="goal-appointments-range"
              aria-valuetext={`${appts ?? 1} rendez-vous par mois`}
              onChange={(e) => set({ appointmentsPerMonth: Number(e.target.value) })} className="h-11 w-full accent-amber-400" />
            <input aria-label="Rendez-vous par mois (saisie)" inputMode="numeric" enterKeyHint="done" data-testid="goal-appointments-input"
              value={appts ?? ""} onChange={(e) => { const v = parseQuebecNumber(e.target.value); set({ appointmentsPerMonth: v === null ? null : Math.min(cap, Math.max(1, Math.round(v))) }); }}
              className="min-h-12 w-20 rounded-xl border border-white/25 bg-white/[0.06] px-3 text-center text-[16px] text-white" />
          </div>
          <p className="mt-1 text-[12px] text-white/60">Plafonné à votre capacité déclarée ({cap} RDV/mois).</p>
          {outcome && (
            <p className="mt-2 text-sm text-white/85" data-testid="goal-outcome">
              Avec {outcome.appointmentsPerMonth} RDV/mois : environ <strong data-testid="outcome-contracts">{new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 1 }).format(outcome.contractsPerMonth)} contrats/mois</strong> et <strong data-testid="outcome-revenue"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(outcome.estimatedRevenuePerMonth)}</span></strong> de chiffre d'affaires estimé par mois{outcome.estimatedProfitPerMonth !== null ? <>, profit estimé <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(outcome.estimatedProfitPerMonth)}</span>/mois</> : null}.
            </p>
          )}
        </div>
      )}

      <div className="mt-4">
        <button type="button" className="min-h-11 text-sm text-white/80 underline underline-offset-4" aria-expanded={sizesOpen} onClick={() => setSizesOpen((o) => !o)} data-testid="toggle-sizes">
          Répartition par taille de projet (facultatif)
        </button>
        {sizesOpen && (
          <div className="mt-2 space-y-3" data-testid="size-mix">
            <p className="text-[12px] text-white/65">Vos propres valeurs : aucune fourchette n'est imposée. Les parts sont des parts de vos <strong>rendez-vous</strong>. Sans répartition, votre panier et votre conversion restent une seule hypothèse.</p>
            {SIZE_CODES.map((code) => {
              const e = (inputs.sizes ?? []).find((s) => s.code === code) ?? { code };
              return (
                <fieldset key={code} className="rounded-2xl border border-white/10 p-3" data-testid={`size-${code}`}>
                  <legend className="px-1 text-sm font-medium">{SIZE_LABELS.fr[code]}</legend>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`Intérêt pour ${SIZE_LABELS.fr[code].toLowerCase()}`}>
                    {(["sought", "accepted", "refused"] as SizeStance[]).map((st) => (
                      <button key={st} type="button" role="radio" aria-checked={e.stance === st} onClick={() => setSize(code, { stance: st })} data-testid={`size-${code}-${st}`}
                        className={`min-h-11 rounded-full border px-3 text-sm ${e.stance === st ? "border-amber-400 bg-amber-500/15" : "border-white/15"}`}>
                        {st === "sought" ? "Recherché" : st === "accepted" ? "Accepté" : "Refusé"}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <NumField id={`size-min-${code}`} testId={`size-min-${code}`} label="Valeur min. d'un projet" unit="$" value={e.minValue ?? null} onChange={(v) => setSize(code, { minValue: v })} />
                    <NumField id={`size-max-${code}`} testId={`size-max-${code}`} label="Valeur max. d'un projet" unit="$" value={e.maxValue ?? null} onChange={(v) => setSize(code, { maxValue: v })} />
                  </div>
                  {e.stance !== "refused" && (
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      <NumField id={`size-share-${code}`} testId={`size-share-${code}`} label="Part des RDV" unit="%" value={e.sharePct ?? null} onChange={(v) => setSize(code, { sharePct: v })} />
                      <NumField id={`size-basket-${code}`} testId={`size-basket-${code}`} label="Contrat gagné" unit="$" value={e.basket ?? null} onChange={(v) => setSize(code, { basket: v })} />
                      <NumField id={`size-conv-${code}`} testId={`size-conv-${code}`} label="Conversion" unit="%" value={e.conversionPct ?? null} onChange={(v) => setSize(code, { conversionPct: v })} />
                    </div>
                  )}
                </fieldset>
              );
            })}
            {activeMix(inputs.sizes).length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-white/85" data-testid="size-mix-total">
                <span>Total des parts : {new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 2 }).format(sizeMixTotal(inputs.sizes))} %</span>
                {errors.includes("size_mix_total") && sizeMixTotal(inputs.sizes) > 0 && (
                  <button type="button" className="min-h-11 rounded-full border border-white/20 px-4 text-sm" data-testid="normalize-sizes"
                    onClick={() => set({ sizes: normalizeSizeMix(inputs.sizes ?? []) })}>
                    Ramener à 100 % (mêmes proportions)
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {(serverError || (explicitTier && !dirty && valid)) && (
        <button type="button" className="mt-3 min-h-11 rounded-xl border border-white/25 px-3" onClick={() => { requestVolume(quote.id); setRetry(r => r + 1); }}>
          {serverError ? "Réessayer le calcul" : "Calculer le tarif personnalisé"}
        </button>
      )}
      <p className="mt-4 text-[12px] text-white/70" role="status" data-testid="quote-sync">
        {recomputing ? <span className="inline-flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" />Recalcul de la proposition…</span>
          : serverError ? <span className="text-red-200">{serverError}</span>
          : !valid ? "Corrigez les valeurs pour mettre à jour la proposition."
          : dirty ? "Mise à jour de la proposition…" : "Proposition à jour avec ces valeurs."}
      </p>
    </section>
  );
}
