import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { openAuthOverlay } from "@/hooks/useAuthOverlay";
import { saveAuthIntent } from "@/services/auth/authIntentService";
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
function AuthGate({fr}:{fr:boolean}){
  const save=()=>saveAuthIntent({returnPath:window.location.pathname+window.location.search,action:"reputation_report"});
  return <div className="rounded-xl bg-slate-900 border border-sky-400/30 p-4 space-y-3"><h4 className="font-bold">{fr?"Poursuivre l’analyse complète":"Continue to the full analysis"}</h4><p>{fr?"Connectez-vous ou créez un compte UNPRO pour accéder aux détails disponibles. Aucun paiement requis.":"Sign in or create a UNPRO account to access available details. No payment required."}</p><button type="button" className={btn} onClick={()=>openAuthOverlay({label:fr?"Consulter mon analyse":"View my analysis",returnPath:window.location.pathname+window.location.search,action:"reputation_report"})}>{fr?"Se connecter":"Sign in"}</button><Link className="block underline text-sky-200" to="/signup" onClick={save}>{fr?"Créer un compte gratuit":"Create a free account"}</Link></div>;
}
function CompanyPanel({fr,compare=false,accountId}:{fr:boolean;compare?:boolean;accountId:string|null}){
  const [query,setQuery]=useState("");
  const [busy,setBusy]=useState(false);
  const [searched,setSearched]=useState(false);
  const [results,setResults]=useState<Candidate[]>([]);
  const [selected,setSelected]=useState<Candidate|null>(null);
  const [report,setReport]=useState<{summary:Summary|null;observedAt:string;clara?:ClaraAssessment}|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{setReport(null);},[accountId]);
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
    setSelected(c);setReport(null);setError("");if(!accountId)return;setBusy(true);
    try{setReport(await call({action:"review",token:c.token}));}
    catch{setError(fr?"Avis indisponibles ou limite gratuite atteinte. Aucun verdict calculé.":"Reviews unavailable or free limit reached. No verdict was calculated.");}
    finally{setBusy(false);}
  }
  const s=accountId?report?.summary:null;
  return <section className={card} aria-label={compare?(fr?"Compétiteur":"Competitor"):(fr?"Entreprise":"Business")}>
    <h2 className="text-xl font-semibold">{compare?(fr?"Comparer un compétiteur":"Compare a competitor"):(fr?"Votre entreprise":"Your business")}</h2>
    <form className="space-y-2" onSubmit={e=>{e.preventDefault();if(!busy&&query.trim().length>=3)void search();}}>
      <label className="block text-sm">{fr?"Nom de l’entreprise et ville":"Business name and city"}<input value={query} onChange={e=>setQuery(e.target.value)} maxLength={120} required className="block w-full rounded-xl bg-slate-900 border border-white/20 mt-2 px-3 py-3 text-base" /></label>
      <button className={btn} disabled={busy||query.trim().length<3}>{busy?(fr?"Chargement…":"Loading…"):(fr?"Rechercher":"Search")}</button>
    </form>
    {error&&<p role="alert" className="text-amber-200">{error}</p>}
    {searched&&!results.length&&<p>{fr?"Aucun résultat identifié.":"No matching business found."}</p>}
    {!!results.length&&<ul className="space-y-2">{results.map(c=><li key={c.token}><button type="button" disabled={busy} onClick={()=>void analyze(c)} className="w-full text-left rounded-xl border border-white/15 p-3 hover:bg-white/10 disabled:opacity-50"><strong>{c.name}</strong><span className="block text-sm break-words">{c.address}</span><span className="text-sm text-sky-200">{fr?"Voir l’aperçu":"View preview"}</span></button></li>)}</ul>}
    {selected&&<div className="space-y-3"><h3 className="text-xl font-bold break-words">{selected.name}</h3><a href={selected.source} target="_blank" rel="noopener noreferrer" className="text-sky-200 underline">{fr?"Source : Google Maps":"Source: Google Maps"}</a>
    {selected.rating!==null&&<p>{fr?"Note de la fiche":"Listing rating"}: {selected.rating.toLocaleString(fr?"fr-CA":"en-CA")} / 5{selected.total!==null&&(" · "+selected.total+" "+(fr?"avis au total":"total reviews"))}</p>}
    {!accountId?<AuthGate fr={fr}/>:!report&&!busy?<button type="button" className={btn} onClick={()=>void analyze(selected)}>{fr?"Analyser les avis accessibles":"Analyze available reviews"}</button>:null}
    {accountId&&<section className="rounded-xl border border-amber-300/30 p-3 space-y-2" aria-label={fr?"Vérification réglementaire":"Regulatory verification"}><h4 className="font-bold">{fr?"Note pondérée Clara":"Clara weighted score"}</h4><p>{report?.clara?.score!=null?`${report.clara.score.toLocaleString(fr?"fr-CA":"en-CA")} / 5`:(fr?"Non calculée — vérifications réglementaires et données suffisantes requises.":"Not calculated — regulatory checks and sufficient data required.")}</p><p className="text-sm">{fr?"Confirmez l’identité juridique (NEQ et licence), le statut actuel, les antécédents et les décisions. Une absence de résultat ne signifie pas une absence de plainte.":"Confirm legal identity (NEQ and licence), current status, history and decisions. No search result does not mean no complaints."}</p><div className="flex flex-wrap gap-3 text-sm"><a href="https://www.rbq.gouv.qc.ca/registre" target="_blank" rel="noopener noreferrer" className="underline text-sky-200">{fr?"Registre RBQ":"RBQ register"}</a><a href="https://www.rbq.gouv.qc.ca/audience" target="_blank" rel="noopener noreferrer" className="underline text-sky-200">{fr?"Décisions RBQ":"RBQ decisions"}</a><a href="https://www.opc.gouv.qc.ca/se-renseigner/" target="_blank" rel="noopener noreferrer" className="underline text-sky-200">{fr?"Consulter l’OPC":"Consult OPC"}</a></div><p className="text-xs text-slate-300">{fr?"Consultation indépendante. UNPRO n’aspire pas les données de l’outil OPC; aucune conclusion réglementaire automatique.":"Independent consultation. UNPRO does not scrape the OPC tool; no automatic regulatory conclusion."}</p></section>}
    {accountId&&report&&!s&&<p>{fr?"Aucun commentaire exploitable. Aucun rapport généré.":"No usable review text. No report generated."}</p>}
    {s&&<div className="space-y-3" aria-live="polite"><p>{s.textCount} {fr?"commentaires analysés":"text reviews analyzed"} · {new Date(report!.observedAt).toLocaleDateString(fr?"fr-CA":"en-CA")}</p>
      {s.sampleAverage!==null&&<p>{fr?"Moyenne de l’échantillon":"Sample average"}: {s.sampleAverage.toFixed(1)} / 5 · {s.ratedCount} {fr?"avis notés":"rated reviews"}</p>}
      {!s.sufficient?<p>{fr?"Échantillon trop faible pour dégager des tendances.":"Sample too small to identify patterns."}</p>:<><h4 className="font-bold">{fr?"Thèmes mentionnés":"Themes mentioned"}</h4>{s.mentions.length?<ul className="space-y-2">{s.mentions.map(t=><li key={t.topic} className="rounded-xl bg-slate-900 p-3"><strong>{topics[t.topic]?.[fr?0:1]}</strong><p>{t.count}/{s.textCount} {fr?"commentaires":"reviews"} · {t.positiveRatings} {fr?"à 4–5 étoiles":"with 4–5 stars"} · {t.lowRatings} {fr?"à 1–2 étoiles":"with 1–2 stars"}</p></li>)}</ul>:<p>{fr?"Aucun des thèmes prédéfinis détecté.":"No predefined themes detected."}</p>}
      <h4 className="font-bold">{fr?"Pistes à examiner":"Signals to examine"}</h4><p>{s.identicalTexts} {fr?"textes identiques après normalisation":"identical texts after normalization"} · {s.briefTexts} {fr?"commentaires de moins de 5 mots":"reviews under 5 words"}. {fr?"Ces observations ne prouvent ni authenticité ni fraude.":"These observations prove neither authenticity nor fraud."}</p>
      <h4 className="font-bold">{fr?"Actions recommandées":"Suggested actions"}</h4><p>{s.mentions.find(t=>t.lowRatings>0)?(fr?"Relisez les avis à faible note associés aux thèmes signalés, puis documentez les mesures correctives.":"Read the low-rated reviews associated with the themes identified, then document corrective actions."):(fr?"Demandez des retours honnêtes et précis à tous vos clients, sans sélectionner uniquement les clients satisfaits.":"Ask all clients for honest, specific feedback without selecting only satisfied clients.")}</p></>}
      <p className="text-xs text-slate-300">{fr?"Lecture descriptive par mots-clés et étoiles, pas une conclusion IA ni une mesure de représentativité. Les étoiles associées à un thème ne prouvent pas son sentiment.":"Descriptive keyword and star analysis, not an AI conclusion or representative survey. Stars associated with a theme do not prove its sentiment."}</p>
    </div>}</div>}
  </section>;
}
type CaseSource={date:string;url:string;identifier:string;fr:string;en:string};
type AliasRecord={name:string;status:"listed"|"former";from:string;until?:string};
function SolutionCase({fr,accountId}:{fr:boolean;accountId:string|null}){
  const [data,setData]=useState<{updated:string;sources:CaseSource[];aliases?:{source:string;neq:string;names:AliasRecord[]}}|null>(null);
  const [error,setError]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{setData(null);setError(false);},[accountId]);
  async function load(){
    if(!accountId)return;
    setBusy(true);setError(false);
    try{const result=await supabase.functions.invoke("reputation-public",{body:{action:"case",slug:"solution-isolation"}});if(result.error||!Array.isArray(result.data?.sources))throw new Error("unavailable");setData(result.data);}
    catch{setError(true);}finally{setBusy(false);}
  }
  return <article className={card}>
    <h2 className="text-2xl font-bold">{fr?"Solution Isolation : identité et réputation":"Solution Isolation: identity and reputation"}</h2>
    <p>{fr?"Une marque commerciale ne suffit pas pour identifier une entreprise. Les noms, licences et numéros d’entreprise doivent être rapprochés avant toute analyse de réputation.":"A trading name alone cannot identify a company. Names, licences and business numbers must be reconciled before reputation analysis."}</p>
    <h3 className="font-semibold">{fr?"Premiers éléments publics":"Initial public findings"}</h3>
    <p>{fr?"Deux répertoires indépendants associent notamment Solution Isolation, Grenier Solution (Attic Solutions) et Groupe Solution Plus Construction au NEQ 1175426817. Cette liste et les périodes d’usage doivent être confirmées auprès du Registraire des entreprises.":"Two independent directories associate Solution Isolation, Grenier Solution (Attic Solutions) and Groupe Solution Plus Construction, among others, with NEQ 1175426817. The list and periods of use must be confirmed with the Québec enterprise registrar."}</p>
    <ul className="text-sm space-y-2"><li><a className="underline text-sky-200" href="https://veribat.ca/rbq/5788-9388-01" target="_blank" rel="noopener noreferrer">VériBât — 5788-9388-01</a></li><li><a className="underline text-sky-200" href="https://opengovca.com/quebec-business/1175426817" target="_blank" rel="noopener noreferrer">OpenGovCA — 1175426817</a></li><li><a className="underline text-sky-200" href="https://www.opc.gouv.qc.ca/actualite/communiques/article/non-renouvellement-solution-calfeutrage-isolation-inc" target="_blank" rel="noopener noreferrer">{fr?"Communiqué de l’OPC du 23 octobre 2026":"OPC announcement, October 23, 2026"}</a></li></ul>
    <p className="text-sm text-slate-300">{fr?"Le communiqué mentionne un autre numéro d’entreprise : les dossiers ne peuvent pas être fusionnés sans confirmation. La décision originale de la RBQ et les suites restent à vérifier. Aucun verdict sur l’authenticité des avis ni note pondérée n’est établi.":"The announcement mentions a different numbered company: records cannot be merged without confirmation. The original RBQ decision and subsequent outcome still need verification. No authenticity verdict or weighted score has been established."}</p>
    {!accountId?<AuthGate fr={fr}/>:<><button type="button" className={btn} disabled={busy} onClick={()=>void load()}>{busy?(fr?"Chargement…":"Loading…"):(fr?"Consulter la chronologie documentée":"View the documented timeline")}</button>{error&&<p role="alert">{fr?"Dossier temporairement indisponible.":"Case temporarily unavailable."}</p>}{data&&<section aria-live="polite"><h3 className="font-bold">{fr?"Chronologie et sources":"Timeline and sources"}</h3>{data.aliases&&<div className="my-3 space-y-2"><h4 className="font-semibold">{fr?"Historique des noms répertoriés":"Listed name history"}</h4><p className="text-sm">{fr?"Source secondaire; historique à confirmer au registre officiel. Un changement de nom n’est pas en soi un indice de manquement.":"Secondary source; history requires official confirmation. A name change is not itself evidence of misconduct."}</p><ul className="space-y-2">{data.aliases.names.map(a=><li key={a.name} className="rounded-lg bg-slate-900 p-3"><strong>{a.name}</strong><p className="text-sm">{a.from}{a.until?" – "+a.until:""} · {a.status==="former"?(fr?"Ancien nom":"Former name"):(fr?"Répertorié":"Listed")}</p></li>)}</ul><a href={data.aliases.source} target="_blank" rel="noopener noreferrer" className="text-sky-200 underline">OpenGovCA — {data.aliases.neq}</a></div>}<ul className="space-y-3 mt-3">{data.sources.map(s=><li key={s.url} className="rounded-xl bg-slate-900 p-3"><p className="text-sm">{s.date} · {s.identifier}</p><p>{fr?s.fr:s.en}</p><a href={s.url} target="_blank" rel="noopener noreferrer" className="underline text-sky-200">{fr?"Voir le document":"View document"}</a></li>)}</ul><p className="text-sm mt-3">{fr?"Dossier incomplet. Vérification en cours; aucune comparaison définitive.":"Incomplete record. Verification pending; no definitive comparison."}</p></section>}</>}
    <Link className="block text-sky-200 underline" to="/analyse-reputation">{fr?"Analyser une autre entreprise":"Analyze another business"}</Link>
  </article>;
}

function ReputationVideo({fr}:{fr:boolean}){
  return <section className={card} aria-labelledby="reputation-video-title">
    <h2 id="reputation-video-title" className="text-2xl font-bold">{fr?"Au-delà des étoiles":"Beyond the stars"}</h2>
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,300px)_1fr]">
      <video className="w-full max-w-[300px] rounded-xl bg-black mx-auto" width={720} height={1280} controls playsInline preload="metadata" poster="/videos/au-dela-des-etoiles.jpg" aria-label={fr?"Vidéo : Au-delà des étoiles":"Video: Beyond the stars"}>
        <source src="/videos/au-dela-des-etoiles.mp4" type="video/mp4"/>
        <track src="/videos/au-dela-des-etoiles.vtt" kind="captions" srcLang="fr-CA" label="Français"/>
      </video>
      <div className="space-y-3"><p>{fr?"Un exemple anonymisé illustre pourquoi une note élevée ne suffit pas : répétitions, cohérence avec le service local et vérification des sources publiques. Les exemples rapportés restent à corroborer.":"An anonymized example illustrates why a high rating is not enough: repeated wording, relevance to local work and checks against public sources. The reported examples still require corroboration."}</p><p className="text-sm text-slate-300">{fr?"Vidéo en français, 1 min 08 s. Aucun verdict de fraude ni score réel n’est présenté.":"French video, 1 min 08 sec. No fraud verdict or actual weighted score is presented."}</p><a className="text-sky-200 underline" href="/videos/au-dela-des-etoiles.html">{fr?"Voir la vidéo et sa transcription":"Watch the video and read the transcript"}</a></div>
    </div>
  </section>;
}
export default function PageReputationAnalysis({caseStudy=false}:{caseStudy?:boolean}){
  const {lang,setLang}=useLanguage();const fr=lang==="fr";const [sp]=useSearchParams();const [compare,setCompare]=useState(false);const {user}=useAuth();const accountId=user&&!user.is_anonymous?user.id:null;
  return <main data-clara-page className="min-h-screen bg-[#080f20] text-white px-4 py-8 md:py-16"><Helmet><title>{caseStudy?(fr?"Solution Isolation : analyse de réputation et identité | UNPRO":"Solution Isolation: reputation and identity analysis | UNPRO"):(fr?"Analyse de réputation d’entreprise et avis Google | UNPRO":"Business reputation and Google review analysis | UNPRO")}</title><meta name="description" content={caseStudy?(fr?"Étude documentaire de Solution Isolation : identité juridique, sources publiques et vérifications à compléter.":"Documentary case study of Solution Isolation: legal identity, public sources and pending checks."):(fr?"Analysez les avis accessibles, comparez des entreprises et vérifiez leur identité et leur réputation avec Clara.":"Explore available reviews, compare companies and verify identity and reputation with Clara.")}/><meta name="robots" content="index,follow"/><link rel="canonical" href={caseStudy?"https://unpro.ca/analyse-reputation/solution-isolation":"https://unpro.ca/analyse-reputation"}/></Helmet>
    <div className="max-w-5xl mx-auto space-y-6"><header className="flex justify-between items-center"><Link to="/">UNPRO.CA</Link><button type="button" onClick={()=>setLang(fr?"en":"fr")} className="p-3 rounded-xl border border-white/20">{fr?"English":"Français"}</button></header>
    <h1 className="text-4xl md:text-6xl font-bold tracking-tight">{caseStudy?(fr?"Analyse de réputation : Solution Isolation":"Reputation analysis: Solution Isolation"):(fr?"Que racontent tes avis Google?":"What do your Google reviews say?")}</h1>
    <p className="text-lg text-slate-300">{fr?"Examine les avis accessibles et compare les thèmes observés. Une évaluation n’est pas une preuve d’authenticité.":"Explore available reviews and compare observed themes. A rating is not proof of authenticity."}</p>
    {caseStudy?<SolutionCase fr={fr} accountId={accountId}/>:<><ReputationVideo fr={fr}/><Link to="/analyse-reputation/solution-isolation" className="block rounded-xl border border-white/15 p-4 text-sky-200 underline">{fr?"Étude de cas : Solution Isolation":"Case study: Solution Isolation"}</Link><div className={"grid gap-4 "+(compare?"md:grid-cols-2":"")}><CompanyPanel fr={fr} accountId={accountId}/>{compare&&<CompanyPanel fr={fr} accountId={accountId} compare/>}</div>
    {!compare&&<button className={btn} onClick={()=>setCompare(true)}>{fr?"Ajouter un compétiteur":"Add a competitor"}</button>}
    {compare&&<p className="text-sm text-slate-300">{fr?"Compare uniquement des échantillons observés, pas des performances globales.":"Compare observed samples only, not overall performance."}</p>}</>}
    <section className={card}><h2 className="text-xl font-bold">{fr?"Et maintenant?":"What next?"}</h2><Link to="/conversation" className="block text-sky-300 underline">{fr?"Discuter de ma réputation avec Clara":"Discuss my reputation with Clara"}</Link><p>{fr?"Profil professionnel et 12 mois de présence IA UNPRO : 350 $ CA + taxes. Aucun rendez-vous garanti.":"Professional profile and 12 months of UNPRO AI presence: CA$350 plus taxes. No appointments guaranteed."}</p><Link className="inline-block rounded-xl bg-sky-500 px-4 py-3 text-slate-950 font-semibold" to={buildPreviewActivation350Url(sp)}>{fr?"Activer mon profil":"Activate my profile"}</Link></section>
    </div></main>;
}
