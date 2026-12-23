import { useState } from "react";
import { Calculator, HelpCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AREA_STEPS, ATTIC_MATERIALS, ATTIC_SOURCES, estimateAttic, estimateCurrentR, type AtticDraft, type AtticLanguage, type AtticMaterial } from "@/lib/atticIntelligence";

export function MaterialSelect({ value, onChange, lang, current = false, id }: { value: AtticMaterial; onChange: (v: AtticMaterial) => void; lang: AtticLanguage; current?: boolean; id: string }) {
  return <select id={id} className="min-h-12 w-full rounded-md border border-input bg-background px-3 text-foreground" value={value} onChange={e => onChange(e.target.value as AtticMaterial)}>
    <option value="unknown">{current ? lang === "fr" ? "Inconnu" : "Unknown" : lang === "fr" ? "À déterminer avec l’entrepreneur" : "To determine with the contractor"}</option>
    {ATTIC_MATERIALS.map(m => <option key={m.id} value={m.id}>{m[lang]}</option>)}
    {current && <><option value="mixed">{lang === "fr" ? "Mélange de matériaux" : "Mixed materials"}</option><option value="vermiculite">{lang === "fr" ? "Vermiculite soupçonnée" : "Suspected vermiculite"}</option><option value="foil">{lang === "fr" ? "Feuille réfléchissante" : "Reflective foil"}</option><option value="other">{lang === "fr" ? "Autre produit" : "Other product"}</option></>}
  </select>;
}
function NumericControl({ id, label, value, onChange, min, max, steps }: { id: string; label: string; value: string; onChange: (s: string) => void; min?: number; max?: number; steps?: number[] }) {
  const n = Number(value.replace(",", "."));
  const rangeValue = steps ? steps.reduce((best, v, i) => Math.abs(v - n) < Math.abs((steps[best] ?? v) - n) ? i : best, 0) : Math.max(min ?? 0, Math.min(max ?? 100, Number.isFinite(n) ? n : min ?? 0));
  return <div className="space-y-3"><label htmlFor={id} className="font-medium">{label}</label>
    <Input id={id} inputMode="decimal" value={value} onChange={e => onChange(e.target.value)} className="min-h-12 text-base" />
    {max !== undefined && <input type="range" aria-label={`${label} — ${id === "attic-area" ? "600–2000" : `${min}–${max}`}`} min={steps ? 0 : min} max={steps ? steps.length - 1 : max} step={1} value={rangeValue} onChange={e => onChange(String(steps ? steps[Number(e.target.value)] : e.target.value))} className="w-full accent-primary min-h-8" />}
  </div>;
}
export default function AtticCalculator({ draft, onChange, lang, onFind, onReset }: { draft: AtticDraft; onChange: (d: AtticDraft) => void; lang: AtticLanguage; onFind: () => void; onReset: () => void }) {
  const fr = lang === "fr"; const t = (f: string, e: string) => fr ? f : e;
  const [rate, setRate] = useState("");
  const unit = Number(rate.replace(",", "."));
  const e = estimateAttic(draft); const [popup, setPopup] = useState(false);
  const [measurement, setMeasurement] = useState({ material: draft.currentMaterial, thickness: draft.thickness, unit: draft.thicknessUnit });
  const measured = estimateCurrentR(measurement.material, measurement.thickness, measurement.unit);
  const update = (patch: Partial<AtticDraft>) => onChange({ ...draft, ...patch, illustration: false });
  const decimal = (n: number) => new Intl.NumberFormat(fr ? "fr-CA" : "en-CA", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);
  const money = (n: number) => new Intl.NumberFormat(fr ? "fr-CA" : "en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 2 }).format(n);
  const currentName = ATTIC_MATERIALS.find(m => m.id === draft.currentMaterial)?.[lang] ?? t("Non identifié", "Not identified");
  const chosen = ATTIC_MATERIALS.find(m => m.id === draft.preferredMaterial);
  return <section id="attic-calculator" aria-labelledby="attic-calculator-title" className="border-y border-border py-8 space-y-6">
    <div className="flex items-start justify-between gap-3"><div><h2 id="attic-calculator-title" className="text-2xl font-semibold flex items-center gap-2"><Calculator aria-hidden="true" />{t("Votre entretoit, en chiffres", "Your attic, in numbers")}</h2>
      <p className="mt-2 text-muted-foreground">{draft.illustration ? t("Exemple illustratif : maison de 1 000 pi², R-20 actuel, R-60 final.", "Illustrative example: 1,000 ft² house, existing R-20, final R-60.") : t("Estimation selon vos réponses, à faire confirmer.", "Estimate based on your answers, subject to confirmation.")}</p></div>
      <Button variant="ghost" size="icon" title={t("Nouvelle recherche", "New search")} aria-label={t("Nouvelle recherche", "New search")} onClick={() => { setRate(""); onReset(); }}><RotateCcw /></Button></div>
    <div className="grid gap-6 md:grid-cols-2">
      <NumericControl id="attic-area" label={t("Surface à isoler (pi²)", "Insulated area (ft²)")} value={draft.area} onChange={area => update({ area, areaMethod: undefined })} min={600} max={2000} steps={AREA_STEPS} />
      <div className="space-y-3"><label htmlFor="attic-dwelling" className="font-medium">{t("Habitation", "Dwelling")}</label><select id="attic-dwelling" value={draft.dwelling} onChange={ev => update({ dwelling: ev.target.value as AtticDraft["dwelling"] })} className="min-h-12 w-full rounded-md border border-input bg-background px-3"><option value="house">{t("Maison", "House")}</option><option value="multi">{t("Duplex, triplex ou multilogement", "Duplex, triplex or multi-unit")}</option></select></div>
      <div className="space-y-3"><NumericControl id="attic-current-r" label={t("Valeur R actuelle", "Existing R-value")} value={draft.currentR} onChange={currentR => update({ currentR, currentRSource: "entered" })} min={0} max={40} />
        <p className="text-sm text-muted-foreground">{currentName} · {draft.currentRSource === "estimated" ? t("R estimé", "Estimated R") : t("R saisi", "Entered R")}</p>
        <Button variant="outline" onClick={() => { setMeasurement({ material: draft.currentMaterial, thickness: draft.thickness, unit: draft.thicknessUnit }); setPopup(true); }}><HelpCircle />{t("Estimer mon R actuel", "Estimate my existing R")}</Button></div>
      <NumericControl id="attic-target-r" label={t("Valeur R finale prévue", "Planned final R-value")} value={draft.targetR} onChange={targetR => update({ targetR })} min={51} max={60} />
      <div className="space-y-3"><label htmlFor="attic-new-material" className="font-medium">{t("Nouvel isolant préféré", "Preferred new insulation")}</label><MaterialSelect id="attic-new-material" value={draft.preferredMaterial} onChange={preferredMaterial => update({ preferredMaterial })} lang={lang} /></div>
      <NumericControl id="attic-cost" label={t("Coût admissible avant taxes (CAD, facultatif)", "Eligible pre-tax cost (CAD, optional)")} value={draft.cost} onChange={cost => update({ cost })} />
    </div>
    <label className="block">{t("Tarif obtenu de votre entrepreneur ($/pi², facultatif)", "Contractor rate ($/ft², optional)")}
      <Input inputMode="decimal" value={rate} onChange={ev => setRate(ev.target.value)} />
    </label>
    {rate && <p aria-live="polite">{e.area && unit > 0 && Number.isFinite(unit * e.area)
      ? t("Budget indicatif avant taxes selon votre tarif, extras exclus · ", "Budget before tax at your rate, excluding extras · ") + money(unit * e.area)
      : t("Vérifiez la surface et le tarif.", "Check area and rate.")}</p>}
    <div aria-live="polite" className="space-y-4 border-t border-border pt-6">
      <p className="font-semibold text-lg">{e.currentR === null || e.targetR === null ? t("Précisez les valeurs R.", "Enter both R-values.") : `R-${e.currentR} + R-${e.addedR} = R-${e.targetR}`}</p>
      {!e.valid && <p className="text-destructive">{t("Saisissez des nombres positifs ou zéro; le R final ne peut pas être inférieur au R actuel. Un champ manquant n’est pas zéro.", "Enter finite nonnegative numbers; final R cannot be below existing R. A missing field is not zero.")}</p>}
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2"><span>{t("Aide Rénoclimat conditionnelle", "Conditional Rénoclimat assistance")}</span><strong className="text-3xl whitespace-nowrap" data-testid="attic-grant">{e.grant === null ? "—" : money(e.grant)}</strong></div>
      <p>{t("Minimum : 300 pi², R-60 final et R-20 ajouté. Plafond :", "Minimum: 300 ft², final R-60 and R-20 added. Cap:")} <span className="whitespace-nowrap">{money(e.cap)}</span>. {t("Admissibilité et coût à valider; aucun versement garanti.", "Eligibility and cost must be confirmed; payment is not guaranteed.")}</p>
      {e.requiredTarget !== null && <div className="flex flex-wrap items-center gap-3"><p>{t("Cible répondant aux seuils R :", "Target meeting the R thresholds:")} <strong>R-{e.requiredTarget}</strong></p><Button variant="outline" disabled={e.targetR === e.requiredTarget} onClick={() => update({ targetR: String(e.requiredTarget) })}>{t("Appliquer cette cible", "Apply this target")}</Button></div>}
      {e.addedThickness && chosen && <div className="space-y-2"><p>{t("Épaisseur ajoutée indicative", "Indicative added thickness")}{chosen.id === "cellulose" ? t(" (tassée)", " (settled)") : ""} : ≈ {decimal(e.addedThickness.average)} {t("po", "in")} ({decimal(e.addedThickness.min)}–{decimal(e.addedThickness.max)} {t("po", "in")}).</p><p className="text-muted-foreground">{t("Plage estimée seulement : le tableau de couverture, la densité et les consignes du fabricant déterminent l’épaisseur installée.", "Estimated range only: manufacturer coverage, density and instructions determine installed thickness.")}</p></div>}
      {chosen?.assembly === "designed" && <p className="font-medium">{t("Mousse ou panneau : compatibilité du plancher d’entretoit, gestion air/vapeur et protection incendie à confirmer par un professionnel.", "Foam or board: attic-floor suitability, air/vapour control and fire protection require professional confirmation.")}</p>}
      <Button className="min-h-12" disabled={!e.valid || !e.area} onClick={onFind}>{t("Trouver un entrepreneur", "Find a contractor")}</Button>
    </div>
    <Dialog open={popup} onOpenChange={setPopup}><DialogContent className="home-light max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{t("Quel est l’isolant actuel?", "What is the existing insulation?")}</DialogTitle><DialogDescription>{t("Estimation représentative, pas une prescription d’installation.", "Representative estimate, not an installation specification.")}</DialogDescription></DialogHeader>
      <label htmlFor="attic-existing-material">{t("Matériau existant", "Existing material")}</label><MaterialSelect id="attic-existing-material" current value={measurement.material} onChange={material => setMeasurement(m => ({ ...m, material }))} lang={lang} />
      <label htmlFor="attic-thickness">{t("Épaisseur mesurée", "Measured thickness")}{measurement.material === "cellulose" ? t(" (tassée)", " (settled)") : ""}</label><Input id="attic-thickness" inputMode="decimal" value={measurement.thickness} onChange={ev => setMeasurement(m => ({ ...m, thickness: ev.target.value }))} />
      <label htmlFor="attic-thickness-unit">{t("Unité", "Unit")}</label><select id="attic-thickness-unit" className="min-h-11 border border-input rounded-md bg-background px-3" value={measurement.unit} onChange={ev => setMeasurement(m => ({ ...m, unit: ev.target.value as "in" | "cm" }))}><option value="in">{t("Pouces", "Inches")}</option><option value="cm">{t("Centimètres", "Centimetres")}</option></select>
      {measured ? <p>≈ R-{decimal(measured.average)} (R-{decimal(measured.min)}–R-{decimal(measured.max)})</p> : <p>{measurement.material === "other" ? t("Utilisez la valeur documentée du produit et faites-la confirmer. Aucun coefficient inventé.", "Use documented product data and have it confirmed. No coefficient is invented.") : t("Aucune estimation fiable ici. Matériau inconnu, mélange ou vermiculite : évaluation professionnelle. Feuille réfléchissante : pas de R autonome équivalent.", "No reliable estimate here. Unknown, mixed or suspected vermiculite: professional assessment. Reflective foil: no equivalent standalone R.")}</p>}
      <a href={ATTIC_SOURCES.materials} target="_blank" rel="noopener noreferrer" className="underline">Keeping the Heat In — {t("tableau", "Table")} 3-1</a>
      <Button disabled={!measured} onClick={() => { if (!measured) return; update({ currentMaterial: measurement.material, thickness: measurement.thickness, thicknessUnit: measurement.unit, currentR: String(Math.round(measured.average * 10) / 10), currentRSource: "estimated" }); setPopup(false); }}>{t("Appliquer ce R estimé", "Apply this estimated R")}</Button>
      <Button variant="outline" onClick={() => { update({ currentMaterial: measurement.material, thickness: measurement.thickness, thicknessUnit: measurement.unit, currentRSource: "entered" }); setPopup(false); }}>{t("Garder mon R saisi et ces renseignements", "Keep my entered R and these details")}</Button>
    </DialogContent></Dialog>
  </section>;
}