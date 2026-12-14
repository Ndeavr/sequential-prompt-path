import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { existingTools, normalize, numberInput, money, mortgage, ownership, transferDuty, annualTaxDifference, estimate, listingUrl } from "@/lib/homeownerToolkit";

type Values = Record<string,string>;
type Spec = [key:string,label:string,kind?:"number"|"text"|"date"|"url"|"textarea"];
const panel="rounded-2xl border border-blue-500/25 bg-slate-900 p-4 sm:p-6 space-y-4";
const input="mt-1 w-full rounded-xl border border-slate-600 bg-slate-950 px-3 py-2.5 text-white";
const action="inline-flex items-center justify-center rounded-full border border-blue-400/50 bg-blue-700 px-4 py-2.5 font-medium text-white hover:bg-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300";
const subtle="inline-flex items-center justify-center rounded-full border border-slate-500 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300";
const govt="https://www.quebec.ca/habitation-territoire/information-fonciere/evaluation-fonciere/demander-revision";
const oaciq="https://www.oaciq.com/fr/titulaires-de-permis/lignes-directrices/ligne-directrice-delivrance-et-maintien-de-permis/registre-des-titulaires-de-permis/";
const sites=[["Centris","https://www.centris.ca/fr/a-vendre"],["REALTOR.ca","https://www.realtor.ca/"],["DuProprio","https://duproprio.com/fr/maison-a-vendre"]];
function External({url,label}:{url:string;label:string}){return <a className={subtle} href={url} target="_blank" rel="noopener noreferrer">{label} ↗</a>;}
function Fields({spec,values,set}:{spec:Spec[];values:Values;set:(v:Values)=>void}){
 return <div className="grid gap-3 sm:grid-cols-2">{spec.map(([key,label,kind="text"])=><label key={key} className="block text-sm text-slate-200">{label}{kind==="textarea"?<textarea rows={3} className={input} value={values[key]??""} onChange={e=>set({...values,[key]:e.target.value})}/>:<input className={input} type={kind==="number"?"text":kind} inputMode={kind==="number"?"decimal":undefined} value={values[key]??""} onChange={e=>set({...values,[key]:e.target.value})}/>}</label>)}</div>;
}
function numbers(v:Values,keys:string[]):number[]|null{const result=keys.map(k=>numberInput(v[k]??""));return result.some(n=>n===null)?null:result as number[];}
function Metric({label,value}:{label:string;value:number|null}){return <div className="rounded-xl bg-blue-950/70 p-3"><div className="text-xs text-blue-200">{label}</div><div className="mt-1 text-xl font-semibold tabular-nums">{value===null?"—":money(value)}</div></div>;}
function saveText(name:string,value:string){const url=URL.createObjectURL(new Blob([value],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function Finance(){
 const [v,set]=useState<Values>({rate:"5",years:"25",tax:"",other:""});
 const n=numbers(v,["price","down","rate","years","tax","other"]);
 const p=numbers(v,["price","down","rate","years"]);
 const payment=p&&p[1]<=p[0]?mortgage(p[0]-p[1],p[2],p[3]):null;
 const total=n?ownership(n[0],n[1],n[2],n[3],n[4],n[5]):null;
 return <section className={panel}><h3 className="text-xl font-semibold">Hypothèque et coût de possession</h3>
 <p className="text-sm text-slate-300">Simulation de prêt à taux nominal composé semestriellement, versements mensuels. Taux illustratif modifiable, pas une offre de financement.</p>
 <Fields spec={[["price","Prix d’achat ($)","number"],["down","Mise de fonds ($)","number"],["rate","Taux annuel (%)","number"],["years","Amortissement (années)","number"],["tax","Taxes municipales et scolaires / an ($)","number"],["other","Assurances, énergie, entretien, copropriété / mois ($)","number"]]} values={v} set={set}/>
 <div aria-live="polite" className="grid gap-3 sm:grid-cols-2"><Metric label="Versement hypothécaire / mois" value={payment}/><Metric label="Coût mensuel selon vos données" value={total}/></div><p className="text-xs text-slate-400">Indiquez 0 pour un poste réellement nul. Ne comprend pas automatiquement l’assurance prêt, les frais de transaction ou les changements de taux. Aucune donnée n’est transmise.</p></section>;
}
function Transfer(){
 const [v,set]=useState<Values>({});
 const [brackets,setBrackets]=useState([{cap:"",rate:""},{cap:"",rate:""},{cap:"",rate:""}]);
 const base=numberInput(v.base??"");
 const parsed=brackets.map((b,i)=>({cap:i===brackets.length-1?null:numberInput(b.cap),percent:numberInput(b.rate)}));
 const valid=parsed.every((b,i)=>b.percent!==null&&(i===parsed.length-1||b.cap!==null));
 const duty=base!==null&&valid?transferDuty(base,parsed.map(b=>({cap:b.cap,percent:b.percent!}))):null;
 return <section className={panel}><h3 className="text-xl font-semibold">Droits de mutation (taxe de bienvenue)</h3><p className="text-sm text-slate-300">Utilisez la base imposable et les tranches confirmées par votre municipalité pour l’année applicable. Aucun barème périmé n’est présumé.</p>
 <Fields spec={[["base","Base imposable ($)","number"]]} values={v} set={set}/>
 {brackets.map((b,i)=><div key={i} className="grid gap-2 grid-cols-2"><label className="text-sm"> {i===brackets.length-1?"Dernière tranche (sans plafond)":"Plafond cumulatif ($)"}{i!==brackets.length-1&&<input className={input} inputMode="decimal" value={b.cap} onChange={e=>setBrackets(old=>old.map((x,j)=>j===i?{...x,cap:e.target.value}:x))}/>}</label><label className="text-sm">Taux (%)<input className={input} inputMode="decimal" value={b.rate} onChange={e=>setBrackets(old=>old.map((x,j)=>j===i?{...x,rate:e.target.value}:x))}/></label></div>)}
 <div className="flex gap-2 flex-wrap"><button type="button" className={subtle} onClick={()=>setBrackets(old=>[...old,{cap:"",rate:""}])}>Ajouter une tranche</button>{brackets.length>1&&<button type="button" className={subtle} onClick={()=>setBrackets(old=>old.slice(0,-1))}>Retirer la dernière</button>}</div><Metric label="Droits indicatifs (barème saisi)" value={duty}/><p className="text-xs text-slate-400">Exemptions et règles particulières non calculées. Vérifiez avec la municipalité et le notaire.</p></section>;
}
function TaxReview(){
 const [v,set]=useState<Values>({});
 const n=numbers(v,["current","target","rate"]);
 const delta=n?annualTaxDifference(n[0],n[1],n[2]):null;
 const checklist=["Avis et date d’expédition","Renseignements au rôle (dimensions, année, type)","Éléments factuels, photos, documents et comparables pertinents","Délai, formulaire, adresse de dépôt et frais confirmés"];
 const [checked,check]=useState<string[]>([]);
 return <section className={panel}><h3 className="text-xl font-semibold">Réviser mon évaluation municipale</h3><p className="text-sm text-slate-300">La hausse de taxes n’est pas, à elle seule, un motif de révision. Identifiez les erreurs du rôle et confirmez le délai propre à votre avis.</p>
 <Fields spec={[["city","Municipalité"],["sent","Date d’expédition de l’avis","date"],["deadline","Échéance confirmée sur l’avis","date"],["current","Évaluation actuelle ($)","number"],["target","Évaluation envisagée ($)","number"],["rate","Taux variable ($ par 100 $ d’évaluation)","number"],["facts","Erreurs, omissions et pièces justificatives","textarea"]]} values={v} set={set}/>
 <Metric label="Différence annuelle indicative (positive = baisse)" value={delta}/><p className="text-xs text-slate-400">Hypothèse d’un taux inchangé; tarifs fixes exclus. Aucune économie garantie.</p>
 {checklist.map(item=><label className="flex items-start gap-2 text-sm" key={item}><input type="checkbox" checked={checked.includes(item)} onChange={e=>check(old=>e.target.checked?[...old,item]:old.filter(x=>x!==item))}/>{item}</label>)}
 <div className="flex flex-wrap gap-2"><External url={govt} label="Démarche et formulaire officiels"/><button type="button" className={action} disabled={!v.facts?.trim()} onClick={()=>saveText("unpro-revision-brouillon.txt",["UNPRO — Brouillon personnel, non soumis","Municipalité : "+(v.city||"À préciser"),"Date avis : "+(v.sent||"À vérifier"),"Échéance confirmée : "+(v.deadline||"À vérifier"),"Évaluation actuelle : "+(v.current||"À préciser"),"Valeur envisagée : "+(v.target||"À préciser"),"Motifs et pièces : "+v.facts,"Pièces confirmées : "+checked.join("; "),"Compléter le formulaire officiel et vérifier les délais : "+govt].join("\n"))}>Exporter mon brouillon</button></div></section>;
}
function Homes(){
 const [criteria,setCriteria]=useState<Values>({});
 const [loan,setLoan]=useState<Values>({rate:"5",years:"25",downPct:"20"});
 const [rows,setRows]=useState<Values[]>([]);
 const [draft,setDraft]=useState<Values>({});
 const url=listingUrl(draft.url??"");
 const goodPrice=numberInput(draft.price??"");
 const [error,setError]=useState("");
 const terms=numbers(loan,["downPct","rate","years"]);
 function add(){if(!url||!draft.label?.trim()||goodPrice===null||goodPrice<=0){setError("Indiquez un nom, un prix positif et un lien HTTPS officiel.");return;}if(rows.some(r=>r.url===url)){setError("Cette annonce est déjà dans vos favoris.");return;}setRows(old=>[...old,{...draft,url}]);setDraft({});setError("");}
 return <section className={panel}><h3 className="text-xl font-semibold">Trouver et comparer une maison</h3><p className="text-sm text-slate-300">Définissez vos critères puis consultez les portails. Ajoutez manuellement les annonces qui vous intéressent. Aucune annonce n’est récupérée ou inventée par UNPRO.</p>
 <Fields spec={[["region","Ville / secteur"],["budget","Budget maximal ($)","number"],["type","Type de propriété"],["rooms","Chambres et autres critères"],["priorities","Priorités et points non négociables","textarea"]]} values={criteria} set={setCriteria}/>
 <div className="flex flex-wrap gap-2">{sites.map(([label,link])=><External key={label} label={label} url={link}/>)}<button type="button" className={subtle} onClick={()=>saveText("unpro-criteres-maison.txt",Object.entries(criteria).map(([k,v])=>k+": "+v).join("\n"))}>Exporter mes critères</button></div>
 <h4 className="font-semibold">Hypothèses communes de financement</h4><Fields spec={[["downPct","Mise de fonds (%)","number"],["rate","Taux annuel (%)","number"],["years","Amortissement (ans)","number"]]} values={loan} set={setLoan}/>
 <h4 className="font-semibold">Ajouter un favori</h4><Fields spec={[["label","Nom ou adresse de l’annonce"],["url","Lien original Centris, REALTOR.ca ou DuProprio","url"],["price","Prix demandé ($)","number"],["tax","Taxes / an ($)","number"],["other","Copropriété, énergie, assurances, entretien / mois ($)","number"],["area","Superficie habitable (pi²)","number"],["repairs","Travaux à prévoir ($)","number"],["notes","Notes de visite / points à vérifier","textarea"]]} values={draft} set={setDraft}/>
 <button type="button" className={action} onClick={add}>Ajouter à mon comparatif</button>{error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
 <div className="space-y-3" aria-live="polite">{rows.map((row,i)=>{const n=numbers(row,["price","tax","other"]);const cost=n&&terms&&terms[0]<=100?ownership(n[0],n[0]*terms[0]/100,terms[1],terms[2],n[1],n[2]):null;const area=numbers(row,["price","area"]);return <article className="rounded-xl border border-slate-600 p-3 space-y-2" key={row.url}><div className="flex justify-between gap-2"><h4 className="font-semibold break-words">{row.label}</h4><button type="button" className={subtle} onClick={()=>setRows(old=>old.filter((_,j)=>j!==i))}>Retirer</button></div><div className="grid grid-cols-2 gap-2"><Metric label="Prix demandé" value={numberInput(row.price)}/><Metric label="Coût mensuel estimé" value={cost}/><Metric label="Prix / pi²" value={area&&area[1]>0?area[0]/area[1]:null}/><Metric label="Travaux saisis" value={numberInput(row.repairs??"")}/></div>{row.notes&&<p className="text-sm whitespace-pre-wrap">{row.notes}</p>}<External label="Voir l’annonce originale" url={row.url}/></article>})}</div>
 {rows.length>0&&<button type="button" className={action} onClick={()=>saveText("unpro-comparatif-maisons.txt",rows.map(r=>Object.entries(r).map(([k,v])=>k+": "+v).join("\n")).join("\n\n"))}>Exporter les favoris</button>}
 <p className="text-xs text-slate-400">Les favoris restent dans cette session; exportez-les avant de quitter. Les coûts non renseignés restent inconnus. Aucune estimation du prix de marché.</p></section>;
}
function Brokers(){
 const [criteria,setCriteria]=useState<Values>({});
 const [draft,setDraft]=useState<Values>({});
 const [rows,setRows]=useState<Values[]>([]);
 return <section className={panel}><h3 className="text-xl font-semibold">Trouver le bon courtier pour ma propriété</h3><p className="text-sm text-slate-300">Préparez vos besoins et comparez les renseignements que vous avez vérifiés. Ce parcours est un outil informatif indépendant; il ne recommande pas automatiquement un courtier et n’effectue pas de courtage.</p>
 <Fields spec={[["city","Ville / secteur"],["property","Type de propriété"],["purpose","Acheter ou vendre"],["preferences","Langue, expérience et critères recherchés","textarea"]]} values={criteria} set={setCriteria}/>
 <External label="Consulter le registre officiel OACIQ" url={oaciq}/>
 <h4 className="font-semibold">Ajouter un courtier à comparer</h4>
 <Fields spec={[["name","Nom"],["agency","Agence"],["license","Numéro de permis"],["status","Statut et droit d’exercice constatés"],["checked","Date de votre vérification","date"],["sector","Territoires et types de biens"],["experience","Expérience et références documentées","textarea"],["terms","Services proposés et rémunération discutée","textarea"],["notes","Vos notes et questions","textarea"]]} values={draft} set={setDraft}/>
 <button type="button" className={action} disabled={!draft.name?.trim()} onClick={()=>{setRows(old=>[...old,draft]);setDraft({});}}>Ajouter au comparatif</button>
 {rows.map((r,i)=><article key={i} className="rounded-xl border border-slate-600 p-3 space-y-2"><div className="flex justify-between gap-2"><h4 className="font-semibold">{r.name}</h4><button type="button" className={subtle} onClick={()=>setRows(old=>old.filter((_,j)=>i!==j))}>Retirer</button></div>{[["agency","Agence"],["license","Permis"],["status","Statut rapporté par vous"],["checked","Date rapportée"],["sector","Territoire / types"],["experience","Expérience"],["terms","Services et rémunération"],["notes","Notes"]].map(([k,label])=><p key={k} className="text-sm whitespace-pre-wrap"><strong>{label} :</strong> {r[k]||"À vérifier"}</p>)}</article>)}
 {rows.length>0&&<button type="button" className={action} onClick={()=>saveText("unpro-comparatif-courtiers.txt",Object.entries(criteria).map(([k,v])=>k+": "+v).join("\n")+"\n\n"+rows.map(r=>Object.entries(r).map(([k,v])=>k+": "+v).join("\n")).join("\n\n"))}>Exporter mon comparatif</button>}
 <p className="text-xs text-slate-400">Le statut déclaré ici n’est pas une validation UNPRO. Confirmez-le directement au registre; aucun client n’est transmis.</p></section>;
}
function WorkEstimate(){
 const [v,set]=useState<Values>({fixed:"0",reserve:"0"});
 const n=numbers(v,["qty","low","high","fixed","reserve"]);
 const result=n?estimate(n[0],n[1],n[2],n[3],n[4]):null;
 const projects=["Cuisine","Salle de bain","Agrandissement","Planchers","Toiture","Isolation","Portes et fenêtres","Thermopompe","Clôture / terrasse","Garage","Peinture","Autre"];
 return <section className={panel}><h3 className="text-xl font-semibold">Budget de travaux personnalisé</h3><p className="text-sm text-slate-300">Saisissez vos prix unitaires issus de soumissions ou de fournisseurs. Ce calcul ne prétend pas connaître les prix locaux du marché.</p><label className="block text-sm">Projet<select className={input} value={v.project??""} onChange={e=>set({...v,project:e.target.value})}><option value="">Sélectionner</option>{projects.map(x=><option key={x}>{x}</option>)}</select></label>
 <Fields spec={[["unit","Unité (pi², unité, heure...)"],["qty","Quantité","number"],["low","Prix unitaire bas ($)","number"],["high","Prix unitaire haut ($)","number"],["fixed","Frais fixes ($)","number"],["reserve","Marge d’imprévus (%)","number"]]} values={v} set={set}/>
 <div className="grid grid-cols-2 gap-2" aria-live="polite"><Metric label="Budget bas" value={result?.[0]??null}/><Metric label="Budget haut" value={result?.[1]??null}/></div><p className="text-xs text-slate-400">Tous les prix doivent être sur la même base fiscale; les taxes ne sont pas ajoutées automatiquement.</p><Link className={subtle} to="/conversation">Discuter du projet avec Clara</Link></section>;
}
function Inspection(){
 const [v,set]=useState<Values>({});
 const [rows,setRows]=useState<Values[]>([]);
 return <section className={panel}><h3 className="text-xl font-semibold">Organiser mon rapport d’inspection</h3><p className="text-sm text-slate-300">Recopiez les constats de votre rapport et les priorités indiquées par l’inspecteur. Aucun diagnostic automatisé ni lecture de PDF dans cet outil.</p>
 <Fields spec={[["area","Élément du bâtiment"],["finding","Constat exact du rapport","textarea"],["page","Page / référence"],["priority","Priorité indiquée par l’inspecteur"],["cost","Budget estimé par un professionnel ($)","number"],["action","Action recommandée / spécialiste à consulter"]]} values={v} set={set}/>
 <button className={action} type="button" disabled={!v.finding?.trim()} onClick={()=>{setRows(old=>[...old,v]);set({});}}>Ajouter le constat</button>
 {rows.map((r,i)=><article className="border border-slate-600 rounded-xl p-3 space-y-2" key={i}><strong>{r.area||"Constat"}</strong><p className="text-sm whitespace-pre-wrap">{r.finding}</p><p className="text-xs text-slate-300">Référence : {r.page||"À préciser"} · Priorité : {r.priority||"À déterminer"} · Budget : {numberInput(r.cost??"")===null?"Inconnu":money(numberInput(r.cost)!)} </p><p className="text-sm">{r.action}</p><button type="button" className={subtle} onClick={()=>setRows(old=>old.filter((_,j)=>i!==j))}>Retirer</button></article>)}
 {rows.length>0&&<button type="button" className={action} onClick={()=>saveText("unpro-plan-inspection.txt",rows.map(r=>Object.entries(r).map(([k,v])=>k+": "+v).join("\n")).join("\n\n"))}>Exporter mon plan de travaux</button>}
 <Link className={subtle} to="/conversation">Parler de ces travaux à Clara</Link></section>;
}
const localTools=[
 ["homes","Trouver une maison","Centris, REALTOR.ca, DuProprio et favoris","Acheter / vendre",Homes],
 ["brokers","Trouver un courtier immobilier","OACIQ, critères et comparatif","Acheter / vendre",Brokers],
 ["finance","Hypothèque et coût de possession","Financement, dépenses mensuelles","Finances",Finance],
 ["transfer","Taxe de bienvenue","Droits de mutation selon votre barème","Finances",Transfer],
 ["tax","Réviser mon évaluation municipale","Taxes, motifs et dossier de révision","Finances",TaxReview],
 ["work","Budget de rénovation","Cuisine, salle de bain, agrandissement et matériaux","Estimer",WorkEstimate],
 ["inspection","Planifier les travaux d’un rapport d’inspection","Constats et priorités documentés","Protéger",Inspection]
] as const;
export default function HomeownerToolkit(){
 const [query,setQuery]=useState("");const [cat,setCat]=useState("Tous");const [active,setActive]=useState<string|null>(null);
 const categories=["Tous",...new Set([...existingTools.map(t=>t[3]),...localTools.map(t=>t[3])])];
 const matches=(title:string,description:string,category:string)=> (cat==="Tous"||category===cat)&&normalize(title+" "+description+" "+category).includes(normalize(query.trim()));
 const selected=localTools.find(t=>t[0]===active);
 const Tool=selected?.[4];
 const toolPanel=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(active)toolPanel.current?.scrollIntoView({block:"start",behavior:"auto"});},[active]);
 return <section aria-label="Boîte à outils de la propriété" className="max-w-5xl mx-auto px-4 sm:px-8 py-8 text-white">
 <div className="mb-6"><div className="text-xs uppercase tracking-widest text-blue-300">UNPRO · Mon intelligence immobilière</div><h2 className="text-2xl sm:text-3xl font-semibold mt-2">Que voulez-vous faire avec votre propriété?</h2><p className="mt-2 text-sm text-slate-300">Acheter, concevoir, rénover, protéger et gérer. Les nouveaux calculateurs et comparatifs fonctionnent localement, sans compte ni envoi de données.</p></div>
 <label className="block text-sm text-slate-200">Rechercher un outil<input className={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ex. cuisine, RBQ, taxes, Centris"/></label>
 <div className="flex gap-2 flex-wrap my-4">{categories.map(c=><button type="button" key={c} aria-pressed={cat===c} className={cat===c?action:subtle} onClick={()=>setCat(c)}>{c}</button>)}</div>
 {Tool&&<div className="my-6" ref={toolPanel}><button className={subtle+" mb-3"} type="button" onClick={()=>setActive(null)}>Fermer l’outil</button><Tool key={active}/></div>}
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
 {localTools.filter(t=>matches(t[1],t[2],t[3])).map(([id,title,desc])=><button key={id} type="button" aria-pressed={active===id} className="text-left rounded-2xl border border-blue-500/40 bg-blue-950/70 p-4 hover:bg-blue-900/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300" onClick={()=>setActive(old=>old===id?null:id)}><div className="text-xs text-blue-300">Outil local</div><strong className="block mt-1">{title}</strong><span className="block text-sm mt-1 text-slate-300">{desc}</span></button>)}
 {existingTools.filter(t=>matches(t[0],t[1],t[3])).map(([title,desc,to])=><Link key={to} className="rounded-2xl border border-slate-600 bg-slate-900 p-4 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300" to={to}><div className="text-xs text-blue-300">Module UNPRO existant ↗</div><strong className="block mt-1">{title}</strong><span className="block text-sm mt-1 text-slate-300">{desc}</span></Link>)}
 </div>{!existingTools.some(t=>matches(t[0],t[1],t[3]))&&!localTools.some(t=>matches(t[1],t[2],t[3]))&&<p className="text-slate-300 mt-3">Aucun outil correspondant. Essayez un autre mot-clé.</p>}
 
 <p className="mt-4 text-xs text-slate-400">Les outils locaux n’enregistrent rien sur le serveur; exportez les brouillons et comparatifs avant de changer d’outil. Les modules existants suivent leurs règles habituelles.</p></section>;
}
