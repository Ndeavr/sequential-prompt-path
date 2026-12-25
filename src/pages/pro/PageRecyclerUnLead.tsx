import {useSearchParams} from "react-router-dom";
import {useBenefits,benefitCall} from "@/lib/referralBenefits";
import {BenefitCase,nameFor,LeadSource} from "@/components/entrepreneur/BenefitCase";
import {ShareConsent,Progress} from "./ReferralProgress";
import {historyRows,type RecordView} from "@/lib/reciprocal";
import { SuggestedInput } from "@/components/ui/SuggestedInput";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import ContractorLayout from "@/layouts/ContractorLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/ui/LanguageToggle";
import {
  EMPTY_LEAD_REFERRAL, TRANSFER_REASONS, submitLeadReferral, validateLeadReferral, type LeadReferralForm,
} from "@/lib/leadReferral";

const DRAFT_KEY = "unpro_lead_referral_draft";
type Row = { reference: string; service_requested: string; city_or_postal: string; status: string; credit_status: string; created_at: string };

const T = {
  fr: {
    title: "Transmettre un lead", intro: "Vous ne pouvez pas prendre ce projet? Clara cherche un autre entrepreneur avec l’accord du propriétaire.",
    credit: "Un contrat signé et vérifié peut donner droit à un crédit UNPRO sans valeur en argent.",
    name: "Nom du client", phone: "Téléphone", email: "Courriel", contactHint: "Téléphone ou courriel au choix.",
    city: "Ville ou code postal", address: "Adresse exacte (facultatif)", service: "Service recherché", desc: "Description du projet",
    timeline: "Échéancier (facultatif)", reason: "Raison du transfert", other: "Précisez la raison",
    reasons: { out_of_territory: "Hors territoire", out_of_specialty: "Hors spécialité", no_availability: "Pas de disponibilité", other: "Autre" },
    attest: "Le propriétaire m’autorise à transmettre ses coordonnées et son projet à UNPRO.",
    attestNote: "Après l’envoi, partagez le lien avec le propriétaire pour qu’il confirme son accord.",
    agreeDate: "Date de l’accord (facultatif)", agreeMode: "Mode de l’accord (facultatif)",
    modes: { "": "—", verbal: "En personne", phone: "Téléphone", written: "Écrit", email: "Courriel", other: "Autre" },
    submit: "Transmettre à UNPRO", sending: "Envoi…", fix: "Vérifiez les champs indiqués.",
    ok: "Demande reçue", dup: "Cette demande avait déjà été transmise", ref: "Référence", again: "Transmettre un autre lead",
    fail: "La demande n’a pas été enregistrée. Vos réponses sont conservées; réessayez.", noProfile: "Aucune fiche entrepreneur n’est liée à ce compte.",
    history: "Mes leads transmis", empty: "Aucun lead transmis pour le moment.", loading: "Chargement…", loadErr: "Historique indisponible.", retry: "Réessayer",
    status: { received: "Reçue", in_review: "En évaluation", accepted: "Acceptée", refused: "Refusée" },
    creditS: { to_evaluate: "Crédit : à évaluer", granted: "Crédit : accordé", not_granted: "Crédit : non accordé" },
    back: "Retour à mon espace",
  },
  en: {
    title: "Refer a lead", intro: "Can’t take this job? With the homeowner’s consent, Clara looks for another contractor.",
    credit: "A verified signed contract may earn you a UNPRO credit with no cash value.",
    name: "Client name", phone: "Phone", email: "Email", contactHint: "Enter a phone number or an email address.",
    city: "City or postal code", address: "Exact address (optional)", service: "Service needed", desc: "Project description",
    timeline: "Timeline (optional)", reason: "Reason for transfer", other: "Specify the reason",
    reasons: { out_of_territory: "Outside territory", out_of_specialty: "Outside specialty", no_availability: "No availability", other: "Other" },
    attest: "The homeowner authorized me to share their contact details and project with UNPRO.",
    attestNote: "After submitting, share the link with the homeowner so they can confirm consent.",
    agreeDate: "Date of agreement (optional)", agreeMode: "How agreement was given (optional)",
    modes: { "": "—", verbal: "In person", phone: "Phone", written: "Written", email: "Email", other: "Other" },
    submit: "Send to UNPRO", sending: "Sending…", fix: "Check the highlighted fields.",
    ok: "Request received", dup: "This request was already sent", ref: "Reference", again: "Send another lead",
    fail: "The request was not saved. Your answers are kept; try again.", noProfile: "No contractor profile is linked to this account.",
    history: "My sent leads", empty: "No leads sent yet.", loading: "Loading…", loadErr: "History unavailable.", retry: "Retry",
    status: { received: "Received", in_review: "In review", accepted: "Accepted", refused: "Refused" },
    creditS: { to_evaluate: "Credit: to be assessed", granted: "Credit: granted", not_granted: "Credit: not granted" },
    back: "Back to my dashboard",
  },
} as const;

const newKey = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`).replace(/[^A-Za-z0-9-]/g, "");

export default function PageRecyclerUnLead() {
  const { lang } = useLanguage();
  const L = lang === "en" ? "en" : "fr";
  const t = T[L];
  const en=L==="en";
  const [params]=useSearchParams();
  const requested=params.get("programme");
  const program=requested==="guarantee"||requested==="buyback"?requested:undefined;
  const benefits=useBenefits();
  const buy=program==="buyback";
  const [source,setSource]=useState("");
  const [claimFailed,setClaimFailed]=useState(false);
  const eligible=benefits.data?.eligible===true&&!benefits.isError;
  const activeProgram=program&&eligible;
  const hasClaim=(ref:string)=>benefits.data?.claims.some(c=>c.reference===ref);

  const [form, setForm] = useState<LeadReferralForm>(() => {
    try { return { ...EMPTY_LEAD_REFERRAL, ...JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "{}"), attestation: false }; } catch { return EMPTY_LEAD_REFERRAL; }
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; duplicate?: boolean } | null>(null);
  const benefitPanel=(ref:string)=>benefits.data&&!benefits.isError&&<BenefitCase key={ref+program} reference={ref} en={en} overview={benefits.data} program={done?.reference===ref?program:undefined} refresh={()=>void benefits.refetch()}/>;
  const keyRef = useRef(newKey());
  const [rows, setRows] = useState<Row[] | null>(null);
  const [network,setNetwork]=useState<RecordView[]|null>(null);
  const [loadErr, setLoadErr] = useState(false);

  useEffect(() => {
    // Brouillon limité à cet onglet (sessionStorage) : reprise après connexion, jamais l’attestation.
    const { attestation: _a, ...draft } = form;
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* indisponible */ }
  }, [form]);

  const load = useCallback(async () => {
    setLoadErr(false); setRows(null);
    void historyRows().then(setNetwork).catch(()=>setNetwork(null));
    const { data, error } = await supabase.from("contractor_lead_referrals")
      .select("reference, service_requested, city_or_postal, status, credit_status, created_at")
      .order("created_at", { ascending: false }).limit(50);
    if (error) setLoadErr(true); else setRows((data ?? []) as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const set = (patch: Partial<LeadReferralForm>) => { setForm((f) => ({ ...f, ...patch })); setFailure(null); };
  const bad = (k: string) => errors.includes(k);

  const submit = async () => {
    if (sending || (program&&!eligible)) return;
    const entry:LeadReferralForm=buy?{...form,transfer_reason:"other",transfer_reason_other:en?"External referral":"Projet externe",address:"",timeline:"",declared_agreement_date:"",declared_agreement_mode:""}:form;
    const e = validateLeadReferral(entry);
    if(buy&&!source)e.push("source");
    setErrors(e);
    if (e.length) {
      const ids: Record<string,string> = {client_name:"name",client_phone:"phone",client_email:"email",contact:"phone",city_or_postal:"city",service_requested:"service",project_description:"desc"};
      const target = ids[e[0]] ? document.getElementById("lr-"+ids[e[0]]) : document.querySelector<HTMLElement>(e[0]==="attestation"?'[data-testid="lead-referral-attestation"]':e[0]==="transfer_reason_other"?'fieldset input:not([type="radio"])':'input[name="lr-reason"]');
      target?.focus();
      return;
    }
    setSending(true); setFailure(null);
    const r = await submitLeadReferral(entry, keyRef.current, L);
    if (r.ok === false) { setSending(false); setFailure(r.error === "no_contractor_profile" ? t.noProfile : t.fail); return; }
    setClaimFailed(false);
    if(buy&&!hasClaim(r.reference)){
      try {
        await benefitCall("request",r.reference,{kind:"buyback",platform:source});
      } catch {setClaimFailed(true)}
      await benefits.refetch();
    }
    setSending(false);setSource("");
    setDone({ reference: r.reference, duplicate: r.duplicate });
    setForm(EMPTY_LEAD_REFERRAL);
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* */ }
    keyRef.current = newKey();
    void load();
  };

  const field = "min-h-11 min-w-0 max-w-full rounded-xl border-foreground/40 bg-background text-base text-foreground focus-visible:ring-primary";
  const card = "rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3 shadow-sm";
  const heading = "flex items-center gap-2 font-semibold text-base";
  const index = "grid place-items-center size-6 rounded-full bg-primary text-primary-foreground text-sm";
  const label = "block text-sm font-medium text-foreground mb-1";
  const err = (k: string) => (bad(k) ? "border-destructive" : "");

  return (
    <ContractorLayout>
      <Helmet><title>{t.title} · UNPRO</title><meta name="robots" content="noindex" /></Helmet>
      <div className="w-full min-w-0 max-w-xl mx-auto space-y-3 text-foreground pb-[calc(5rem+env(safe-area-inset-bottom))] [overflow-wrap:anywhere] [&_button]:h-auto [&_button]:whitespace-normal [&_button]:max-w-full [&_button]:min-h-11 [&_input]:scroll-m-28 [&_textarea]:scroll-m-28 [&_select]:scroll-m-28">
        <Link to="/pro" className="inline-flex items-center gap-2 min-h-11 text-sm font-medium text-primary"><span aria-hidden>←</span>{t.back}</Link>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-foreground">{program?nameFor(program,en):t.title}</h1>
        {!done && <>
          <p className="text-sm leading-relaxed">{buy
            ? en ? "Clara estimates your lead’s value in UNPRO credits. Use any source, including your website or Facebook." : "Clara estime la valeur de votre lead en crédits UNPRO. Le lead peut venir de votre site Web, de Facebook ou d’ailleurs."
            : program ? en ? "Send the project, then select the original appointment. A confirmed mismatch qualifies for a replacement credit." : "Transmettez le projet, puis sélectionnez le rendez-vous initial. Une incompatibilité validée donne droit à un crédit de remplacement."
            : t.intro}</p>
          {benefits.isError ? <p role="alert">{en?"Unable to verify membership.":"Impossible de vérifier le profil."} <button className="underline" onClick={()=>void benefits.refetch()}>{t.retry}</button></p>
          : !benefits.data ? <p role="status">{t.loading}</p>
          : !eligible && program ? <section className={card}><p>{en?"This program requires an active paid $350 profile.":"Ce programme exige un profil actif payé à 350 $."}</p><Link className="block py-2 text-primary underline" to="/entrepreneurs#contractor-profile-start">{en?"View activation":"Voir l’activation"}</Link>
            <Link className="block py-2 underline" to="/pro/recycler-un-lead">{en?"Refer a project without these benefits":"Transmettre sans ces avantages"}</Link></section>
          : !program && eligible && <nav className="flex flex-wrap gap-2" aria-label={en?"Member benefits":"Avantages membres"}>
            {(["guarantee","buyback"] as const).map(k=><Link key={k} to={"?programme="+k+"&lang="+L} className="inline-flex items-center rounded-xl bg-primary/10 text-primary text-sm font-semibold min-h-11 px-3">{nameFor(k,en)}</Link>)}
          </nav>}
        </>}
        {done ? (
          <section role="status" data-testid="lead-referral-success" className={card}>
            <p className="font-semibold text-foreground">{done.duplicate ? t.dup : t.ok}</p>
            <p className="text-sm text-foreground">{t.ref} : <strong>{done.reference}</strong> · {t.status.received}</p>
            {claimFailed&&!hasClaim(done.reference)&&<p role="alert">{en?"Referral saved. We couldn’t confirm the estimate. Retry below without submitting the lead again.":"Projet enregistré. Estimation non confirmée. Réessayez ci-dessous sans soumettre le projet de nouveau."}</p>}
            {benefitPanel(done.reference)}
            <ShareConsent reference={done.reference} en={L==="en"}/>
            <Button variant="outline" onClick={() => setDone(null)}>{t.again}</Button>
          </section>
        ) : (
          (!program||activeProgram)&&<form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }} aria-label={t.title}>
            <section className={card}>
            <h2 className={heading}><span className={index}>1</span>{en?"Homeowner":"Propriétaire"}</h2>
            {buy&&<LeadSource en={en} platform={source} setPlatform={setSource} disabled={sending}/>}
            <div><label className={label} htmlFor="lr-name">{t.name}</label><Input id="lr-name" className={`${field} ${err("client_name")}`} autoComplete="off" value={form.client_name} onChange={(e) => set({ client_name: e.target.value })} /></div>
            <p className={`text-sm ${bad("contact") ? "text-destructive" : "text-foreground/80"}`}>{t.contactHint}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className={label} htmlFor="lr-phone">{t.phone}</label><Input id="lr-phone" type="tel" inputMode="tel" className={`${field} ${err("client_phone")} ${err("contact")}`} value={form.client_phone} onChange={(e) => set({ client_phone: e.target.value })} /></div>
              <div><label className={label} htmlFor="lr-email">{t.email}</label><Input id="lr-email" type="email" inputMode="email" className={`${field} ${err("client_email")} ${err("contact")}`} value={form.client_email} onChange={(e) => set({ client_email: e.target.value })} /></div>
            </div>
            </section>
            <section className={card}>
            <h2 className={heading}><span className={index}>2</span>{en?"Project":"Projet"}</h2>
            <div className="min-w-0">
              <div><label className={label} htmlFor="lr-city">{t.city}</label><SuggestedInput kind="city" id="lr-city" className={`${field} ${err("city_or_postal")}`} value={form.city_or_postal} onChange={(e) => set({ city_or_postal: e.target.value })} /></div>

            </div>
            <div><label className={label} htmlFor="lr-service">{t.service}</label><SuggestedInput kind="trade" id="lr-service" className={`${field} ${err("service_requested")}`} value={form.service_requested} onChange={(e) => set({ service_requested: e.target.value })} /></div>
            <div><label className={label} htmlFor="lr-desc">{t.desc}</label><Textarea id="lr-desc" rows={3} placeholder={en?"At least 10 characters":"Au moins 10 caractères"} className={`${field} ${err("project_description")}`} value={form.project_description} onChange={(e) => set({ project_description: e.target.value })} /></div>
            {!buy&&<details>
              <summary className="cursor-pointer py-3 text-sm font-medium text-primary">{en?"Address and timeline (optional)":"Adresse et échéancier (facultatif)"}</summary>
              <div className="grid gap-3 sm:grid-cols-2">
              <div><label className={label} htmlFor="lr-address">{t.address}</label><Input id="lr-address" className={field} value={form.address} onChange={(e) => set({ address: e.target.value })} /></div>
              <div><label className={label} htmlFor="lr-timeline">{t.timeline}</label><Input id="lr-timeline" className={field} value={form.timeline} onChange={(e) => set({ timeline: e.target.value })} /></div>
              </div>
            </details>}
            {!buy&&<fieldset>
              <legend className={label}>{t.reason}</legend>
              <div className={`grid min-[400px]:grid-cols-2 gap-2 ${bad("transfer_reason") ? "rounded-lg ring-1 ring-destructive p-1" : ""}`}>
                {TRANSFER_REASONS.map((r) => (
                  <label key={r} className={`min-h-11 flex items-center gap-2 rounded-lg border border-border px-3 text-sm text-foreground ${form.transfer_reason === r ? "bg-primary/15 border-primary" : ""}`}>
                    <input type="radio" name="lr-reason" checked={form.transfer_reason === r} onChange={() => set({ transfer_reason: r })} /> {t.reasons[r]}
                  </label>
                ))}
              </div>
              {form.transfer_reason === "other" && <Input aria-label={t.other} placeholder={t.other} className={`${field} mt-2 ${err("transfer_reason_other")}`} value={form.transfer_reason_other} onChange={(e) => set({ transfer_reason_other: e.target.value })} />}
            </fieldset>}
            </section>
            <section className={card}>
            <h2 className={heading}><span className={index}>3</span>{en?"Consent":"Consentement"}</h2>
            <label className={`flex items-start gap-3 text-sm text-foreground ${bad("attestation") ? "text-destructive" : ""}`}>
              <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-primary" checked={form.attestation} onChange={(e) => set({ attestation: e.target.checked })} data-testid="lead-referral-attestation" />
              <span>{t.attest}<span className="block text-xs text-muted-foreground mt-1">{t.attestNote}</span></span>
            </label>
            {!buy&&<details>
              <summary className="cursor-pointer py-3 text-sm font-medium text-primary">{en?"Consent details (optional)":"Détails de l’accord (facultatif)"}</summary>
              <div className="grid gap-3 sm:grid-cols-2">
              <div><label className={label} htmlFor="lr-adate">{t.agreeDate}</label><Input id="lr-adate" type="date" className={field} value={form.declared_agreement_date} onChange={(e) => set({ declared_agreement_date: e.target.value })} /></div>
              <div><label className={label} htmlFor="lr-amode">{t.agreeMode}</label>
                <select id="lr-amode" className={`${field} w-full rounded-md border border-input px-3`} value={form.declared_agreement_mode} onChange={(e) => set({ declared_agreement_mode: e.target.value })}>
                  {Object.entries(t.modes).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select></div>
            </div></details>}
            </section>
            <p className="text-sm leading-relaxed">{program ? en ? "One credit per project after homeowner consent and review." : "Un seul crédit par projet, après confirmation du propriétaire et validation du dossier." : t.credit}</p>
            {errors.length > 0 && <p role="alert" className="text-sm text-destructive">{t.fix}</p>}
            {failure && <p role="alert" data-testid="lead-referral-failure" className="text-sm text-destructive">{failure}</p>}
            <Button type="submit" size="lg" className="w-full min-h-12 scroll-mb-28" disabled={sending||(buy&&!source)}>{sending ? t.sending : buy?(en?"Ask Clara for an estimate":"Faire évaluer par Clara"):t.submit}</Button>
          </form>
        )}

        <section className={card} aria-label={t.history} data-testid="lead-referral-history">
          <h2 className="font-semibold text-foreground">{t.history}</h2>
          {loadErr ? <div role="alert" className="text-sm text-destructive space-y-2"><p>{t.loadErr}</p><Button variant="outline" size="sm" onClick={() => void load()}>{t.retry}</Button></div>
            : rows === null ? <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>
            : rows.length === 0 ? <p className="text-sm text-muted-foreground">{t.empty}</p>
            : <ul className="space-y-2">{rows.map((r) => (
                <li key={r.reference} className="text-sm text-foreground border-b border-border/40 pb-2">
                  <strong>{r.reference}</strong> · {r.service_requested} · {r.city_or_postal}
                  {done?.reference!==r.reference&&(hasClaim(r.reference)|| (r.status!=="refused"&&r.credit_status!=="granted"))&&benefitPanel(r.reference)}
                  <span className="block text-muted-foreground">{t.status[r.status as keyof typeof t.status] ?? r.status}{!hasClaim(r.reference)&&" · "+(t.creditS[r.credit_status as keyof typeof t.creditS] ?? r.credit_status)} · {new Date(r.created_at).toLocaleDateString(L === "fr" ? "fr-CA" : "en-CA")}</span>
                  {network?.filter(n=>n.reference===r.reference).map(n=><Progress key={n.reference} record={n} en={L==="en"}/>)}
                  {r.status!=="refused"&&done?.reference!==r.reference&&network?.some(n=>n.reference===r.reference&&n.stage==="pending")&&<ShareConsent reference={r.reference} en={L==="en"}/>}
                </li>))}</ul>}
        </section>
      </div>
    </ContractorLayout>
  );
}
