import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { buildPreviewActivation350Url } from "@/lib/activation350Links";
import type { summarizeReviews } from "../../../supabase/functions/_shared/reputationSample";
import type { ClaraAssessment } from "../../../supabase/functions/_shared/reputationRegulatory";
type Summary = NonNullable<ReturnType<typeof summarizeReviews>>;
type Candidate = {name:string; address:string; rating:number|null;total:number|null;source:string;token:string};
const topics:Record<string,[string,string]>={quality:["Qualité des travaux","Work quality"],communication:["Communication","Communication"],timing:["Délais","Timing"],price:["Prix et devis","Pricing and quotes"],cleanliness:["Propreté","Cleanliness"],service:["Service","Service"]};
const card="rounded-3xl border border-white/15 bg-white/5 p-5 space-y-4";
const btn="rounded-xl bg-sky-500 text-slate-950 font-semibold px-4 py-3 disabled:opacity-50";
function CompanyPanel({fr,compare=false}:{fr:boolean;compare?:boolean}){
  const [query,setQuery]=useState("");
  const [busy,setBusy]=useState(false);
  const [searched,setSearched]=useState(false);
  const [results,setResults]=useState<Candidate[]>([]);
  const [selected,setSelected]=useState<Candidate|null>(null);
  const [report,setReport]=useState<{summary:Summary|null;observedAt:string;clara?:ClaraAssessment}|null>(null);
  const [error,setError]=useState("");
  async function call(body:Record<string,unknown>){
    const {data,error}=await supabase.functions.invoke("reputation-public",{body});
    if(error||!data||data.error) throw new Error("unavailable");
    return data;
  }
  async function search(){
    setBusy(true);setError("");setSelected(null);setResults([]);setReport(null);setSearched(false);
    try {const d=await call({action:"search",query:query.trim()});setResults(d.results);setSearched(true);}
    catch{setError(fr?"Recherche indisponible ou limite gratuite atteinte. Réessayez plus tard.":"Search unavailable or free limit reached. Try again later.");}
    finally{setBusy(false);}
  }
  async function analyze(c:Candidate){
    setSelected(c);setReport(null);setError("");setBusy(true);
    try{setReport(await call({action:"review",token:c.token}));}
    catch{setError(fr?"Avis indisponibles ou limite gratuite atteinte. Aucun verdict calculé.":"Reviews unavailable or free limit reached. No verdict was calculated.");}
    finally{setBusy(false);}
  }
  const s=report?.summary;
  return <section className={card} aria-label={compare?(fr?"Compétiteur":"Competitor"):(fr?"Entreprise":"Business")}>
    <h2 className="text-xl font-semibold">{compare?(fr?"Comparer un compétiteur":"Compare a competitor"):(fr?"Votre entreprise":"Your business")}</h2>
    <form className="space-y-2" onSubmit={e=>{e.preventDefault();if(!busy&&query.trim().length>=3)void search();}}>
      <label className="block text-sm">{fr?"Nom de l’entreprise et ville":"Business name and city"}<input value={query} onChange={e=>setQuery(e.target.value)} maxLength={120} required className="block w-full rounded-xl bg-slate-900 border border-white/20 mt-2 px-3 py-3 text-base" /></label>
      <button className={btn} disabled={busy||query.trim().length<3}>{busy?(fr?"Chargement…":"Loading…"):(fr?"Rechercher":"Search")}</button>
    </form>
    {error&&<p role="alert" className="text-amber-200">{error}</p>}
    {searched&&!results.length&&<p>{fr?"Aucun résultat identifié.":"No matching business found."}</p>}
    {!!results.length&&<ul className="space-y-2">{results.map(c=><li key={c.token}><button type="button" disabled={busy} onClick={()=>void analyze(c)} className="w-full text-left rounded-xl border border-white/15 p-3 hover:bg-white/10 disabled:opacity-50"><strong>{c.name}</strong><span className="block text-sm break-words">{c.address}</span><span className="text-sm text-sky-200">{fr?"Confirmer et analyser":"Confirm and analyze"}</span></button></li>)}</ul>}
    {selected&&<div className="space-y-3"><h3 className="text-xl font-bold break-words">{selected.name}</h3><a href={selected.source} target="_blank" rel="noopener noreferrer" className="text-sky-200 underline">{fr?"Source : Google Maps":"Source: Google Maps"}</a>
    {selected.rating!==null&&<p>{fr?"Note de la fiche":"Listing rating"}: {selected.rating.toLocaleString(fr?"fr-CA":"en-CA")} / 5{selected.total!==null&&(" · "+selected.total+" "+(fr?"avis au total":"total reviews"))}</p>}
    <section className="rounded-xl border border-amber-300/30 p-3 space-y-2" aria-label={fr?"Vérification réglementaire":"Regulatory verification"}><h4 className="font-bold">{fr?"Note pondérée Clara":"Clara weighted score"}</h4><p>{report?.clara?.score!=null?`${report.clara.score.toLocaleString(fr?"fr-CA":"en-CA")} / 5`:(fr?"Non calculée — vérifications réglementaires et données suffisantes requises.":"Not calculated — regulatory checks and sufficient data required.")}</p><p className="text-sm">{fr?"Confirmez l’identité juridique (NEQ et licence), le statut actuel, les antécédents et les décisions. Une absence de résultat ne signifie pas une absence de plainte.":"Confirm legal identity (NEQ and licence), current status, history and decisions. No search result does not mean no complaints."}</p><div className="flex flex-wrap gap-3 text-sm"><a href="https://www.rbq.gouv.qc.ca/registre" target="_blank" rel="noopener noreferrer" className="underline text-sky-200">{fr?"Registre RBQ":"RBQ register"}</a><a href="https://www.rbq.gouv.qc.ca/audience" target="_blank" rel="noopener noreferrer" className="underline text-sky-200">{fr?"Décisions RBQ":"RBQ decisions"}</a><a href="https://www.opc.gouv.qc.ca/se-renseigner/" target="_blank" rel="noopener noreferrer" className="underline text-sky-200">{fr?"Consulter l’OPC":"Consult OPC"}</a></div><p className="text-xs text-slate-300">{fr?"Consultation indépendante. UNPRO n’aspire pas les données de l’outil OPC; aucune conclusion réglementaire automatique.":"Independent consultation. UNPRO does not scrape the OPC tool; no automatic regulatory conclusion."}</p></section>
    {report&&!s&&<p>{fr?"Aucun commentaire exploitable. Aucun rapport généré.":"No usable review text. No report generated."}</p>}
    {s&&<div className="space-y-3" aria-live="polite"><p>{s.textCount} {fr?"commentaires analysés":"text reviews analyzed"} · {new Date(report!.observedAt).toLocaleDateString(fr?"fr-CA":"en-CA")}</p>
      {s.sampleAverage!==null&&<p>{fr?"Moyenne de l’échantillon":"Sample average"}: {s.sampleAverage.toFixed(1)} / 5 · {s.ratedCount} {fr?"avis notés":"rated reviews"}</p>}
      {!s.sufficient?<p>{fr?"Échantillon trop faible pour dégager des tendances.":"Sample too small to identify patterns."}</p>:<><h4 className="font-bold">{fr?"Thèmes mentionnés":"Themes mentioned"}</h4>{s.mentions.length?<ul className="space-y-2">{s.mentions.map(t=><li key={t.topic} className="rounded-xl bg-slate-900 p-3"><strong>{topics[t.topic]?.[fr?0:1]}</strong><p>{t.count}/{s.textCount} {fr?"commentaires":"reviews"} · {t.positiveRatings} {fr?"à 4–5 étoiles":"with 4–5 stars"} · {t.lowRatings} {fr?"à 1–2 étoiles":"with 1–2 stars"}</p></li>)}</ul>:<p>{fr?"Aucun des thèmes prédéfinis détecté.":"No predefined themes detected."}</p>}
      <h4 className="font-bold">{fr?"Pistes à examiner":"Signals to examine"}</h4><p>{s.identicalTexts} {fr?"textes identiques après normalisation":"identical texts after normalization"} · {s.briefTexts} {fr?"commentaires de moins de 5 mots":"reviews under 5 words"}. {fr?"Ces observations ne prouvent ni authenticité ni fraude.":"These observations prove neither authenticity nor fraud."}</p>
      <h4 className="font-bold">{fr?"Actions recommandées":"Suggested actions"}</h4><p>{s.mentions.find(t=>t.lowRatings>0)?(fr?"Relisez les avis à faible note associés aux thèmes signalés, puis documentez les mesures correctives.":"Read the low-rated reviews associated with the themes identified, then document corrective actions."):(fr?"Demandez des retours honnêtes et précis à tous vos clients, sans sélectionner uniquement les clients satisfaits.":"Ask all clients for honest, specific feedback without selecting only satisfied clients.")}</p></>}
      <p className="text-xs text-slate-300">{fr?"Lecture descriptive par mots-clés et étoiles, pas une conclusion IA ni une mesure de représentativité. Les étoiles associées à un thème ne prouvent pas son sentiment.":"Descriptive keyword and star analysis, not an AI conclusion or representative survey. Stars associated with a theme do not prove its sentiment."}</p>
    </div>}</div>}
  </section>;
}
export default function PageReputationAnalysis(){
  const {lang,setLang}=useLanguage();const fr=lang==="fr";const [sp]=useSearchParams();const [compare,setCompare]=useState(false);
  return <main data-clara-page className="min-h-screen bg-[#080f20] text-white px-4 py-8 md:py-16"><Helmet><title>{fr?"Analyse des avis Google | UNPRO":"Google review analysis | UNPRO"}</title><meta name="robots" content="noindex,follow"/></Helmet>
    <div className="max-w-5xl mx-auto space-y-6"><header className="flex justify-between items-center"><Link to="/">UNPRO.CA</Link><button type="button" onClick={()=>setLang(fr?"en":"fr")} className="p-3 rounded-xl border border-white/20">{fr?"English":"Français"}</button></header>
    <h1 className="text-4xl md:text-6xl font-bold tracking-tight">{fr?"Que racontent tes avis Google?":"What do your Google reviews say?"}</h1>
    <p className="text-lg text-slate-300">{fr?"Examine les avis accessibles et compare les thèmes observés. Une évaluation n’est pas une preuve d’authenticité.":"Explore available reviews and compare observed themes. A rating is not proof of authenticity."}</p>
    <div className={"grid gap-4 "+(compare?"md:grid-cols-2":"")}><CompanyPanel fr={fr}/>{compare&&<CompanyPanel fr={fr} compare/>}</div>
    {!compare&&<button className={btn} onClick={()=>setCompare(true)}>{fr?"Ajouter un compétiteur":"Add a competitor"}</button>}
    {compare&&<p className="text-sm text-slate-300">{fr?"Compare uniquement des échantillons observés, pas des performances globales.":"Compare observed samples only, not overall performance."}</p>}
    <section className={card}><h2 className="text-xl font-bold">{fr?"Et maintenant?":"What next?"}</h2><Link to="/conversation" className="block text-sky-300 underline">{fr?"Discuter de ma réputation avec Clara":"Discuss my reputation with Clara"}</Link><p>{fr?"Profil professionnel et 12 mois de présence IA UNPRO : 350 $ CA + taxes. Aucun rendez-vous garanti.":"Professional profile and 12 months of UNPRO AI presence: CA$350 plus taxes. No appointments guaranteed."}</p><Link className="inline-block rounded-xl bg-sky-500 px-4 py-3 text-slate-950 font-semibold" to={buildPreviewActivation350Url(sp)}>{fr?"Activer mon profil":"Activate my profile"}</Link></section>
    </div></main>;
}
