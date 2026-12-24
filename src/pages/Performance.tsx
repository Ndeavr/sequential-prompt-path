import { useState } from "react";
import { getClaraQualification, saveClaraQualification } from "@/services/clara/claraContractorQualification";

export default function Performance(){
 const en=location.pathname.startsWith("/en/");
 const t=(fr:string,eng:string)=>en?eng:fr;
 const film="/performance/"+(en?"EN":"FR");
 const [step,set]=useState(0);
 const [known]=useState(()=>getClaraQualification());
 const [summary,show]=useState("");
 const questions=[
 t("Bonjour, je suis Clara. Quel est votre métier?","Hi, I’m Clara. What’s your trade?"),
 t("Où souhaitez-vous travailler?","Where do you want to work?"),
 t("Combien de nouveaux contrats pouvez-vous prendre?","How much new work can you take on?"),
 t("Sur 100 soumissions, combien signez-vous?","How many of 100 quotes turn into signed contracts?"),
 t("Quel dépôt envisagez-vous?","Which deposit would you consider?")
 ];
 const fields=[
 [["company",t("Entreprise","Business"),known.business_name],["trade",t("Spécialité","Trade"),known.primary_trade]],
 [["area",t("Villes ou régions","Cities or regions"),known.service_areas?.join(", ")]],
 [["capacity",t("Contrats par mois","Contracts per month"),""]],
 [["rate",t("Taux de signature (%)","Close rate (%)"),""],["value",t("Contrat moyen avant taxes ($ CA)","Average contract before tax (CAD)"),""]],
 []];
 const crm=t("Je m’engage à consigner chaque rencontre dans le CRM, avec résultat, prix, suivi et soumission jointe. Je joindrai tout contrat signé et indiquerai le motif de chaque refus.","I agree to log each meeting in the CRM with its outcome, price, follow-up and attached quote. I’ll attach every signed contract and record each reason for a lost sale.");
 return <main lang={en?"en":"fr"} style={{background:"radial-gradient(ellipse at 90% 0%,#164663,transparent 55%),#07152a",color:"white",minHeight:"100dvh",overflowWrap:"anywhere"}}>
 <div className="mx-auto max-w-6xl px-5 pb-28">
 <nav className="flex justify-between py-7 font-bold"><a href="/">UNPRO<span className="text-cyan-300">.CA</span></a><a href={en?"/performance":"/en/performance"}>{en?"Français":"English"}</a></nav>
 <div className="grid items-center gap-8 py-6 lg:grid-cols-2 lg:py-20">
 <section><p className="text-sm font-bold tracking-widest text-cyan-300">UNPRO PERFORMANCE</p>
 <h1 className="my-5 text-4xl font-bold tracking-tight md:text-6xl">{t("UNPRO vous garantit des contrats.","UNPRO guarantees you contracts.")}</h1>
 <p className="text-xl">{t("Pas des leads. Pas des soumissions.","Not leads. Not quotes.")} <strong className="text-cyan-300">{t("Des contrats.","Contracts.")}</strong></p>
 <video aria-label={t("Découvrir UNPRO Performance avec Clara","Explore UNPRO Performance with Clara")} className="my-5 aspect-video w-full rounded-2xl border border-white/20 bg-black" controls playsInline preload="none" poster={film+".jpg"} src={film+".mp4"}><track kind="captions" src={film+".vtt"} srcLang={en?"en":"fr"} label={en?"English":"Français"}/></video>
 <p className="my-5 leading-7 text-slate-200">{t("Vous payez une commission uniquement sur les contrats signés. La garantie s’applique après admission, selon le nombre de contrats, leur valeur minimale, le délai et les recours fixés dans votre entente.","You pay commission only on signed contracts. The guarantee applies after approval, subject to the contract count, minimum value, deadline and remedies in your agreement.")}</p>
 <strong>{t("Pilote limité à 12 entrepreneurs","Pilot limited to 12 contractors")}</strong>
 <a href="#clara" className="mt-5 block rounded-xl bg-cyan-300 p-4 text-center font-bold text-slate-950 lg:hidden">{t("M’inscrire avec Clara","Sign up with Clara")} ↓</a></section>
 <section id="clara" className="scroll-mt-20 rounded-3xl bg-white p-6 text-slate-950 shadow-xl">
 <h2 className="mb-2 text-2xl font-bold">{t("Inscription au pilote","Pilot registration")}</h2>
 <a className="mb-5 block text-sm font-semibold text-blue-700 underline" href={"/role?returnTo="+encodeURIComponent(location.pathname)}>{t("Créer mon compte UNPRO ou me connecter","Create my UNPRO account or sign in")}</a>
 <div className="mb-5 flex justify-between font-bold"><span>✦ Clara</span><span>{step+1} / 5</span></div>
 {summary?<div><pre className="whitespace-pre-wrap font-sans">{summary}</pre><p className="my-4">{t("Envoyez ce résumé à hello@unpro.ca pour une analyse manuelle. Aucune place réservée.","Email this summary to hello@unpro.ca for manual review. No spot is reserved.")}</p><a className="block rounded-xl bg-blue-700 p-4 text-center font-bold text-white" href={"mailto:hello@unpro.ca?subject=UNPRO%20Performance&body="+encodeURIComponent(summary)}>{t("Ouvrir mon courriel","Open email app")}</a><button className="py-4" onClick={()=>show("")}>{t("Modifier","Edit")}</button></div>:null}
 <form hidden={!!summary} onSubmit={e=>{
 e.preventDefault();
 if(step<4){set(step+1);return}
 const d=new FormData(e.currentTarget);
 const v=(key:string)=>String(d.get(key)??"").trim();
 saveClaraQualification({business_name:v("company"),primary_trade:v("trade"),service_areas:v("area").split(",").map(a=>a.trim()).filter(Boolean)},"declared");
 show(["UNPRO Performance",...fields.flat().map(([key,label])=>label+" — "+v(key!)),t("Dépôt","Deposit")+" — "+v("deposit")+" CAD",crm].join("\n"));
 }}>
 <h2 aria-live="polite" className="mb-4 text-2xl font-bold">{questions[step]}</h2>
 {fields.map((group,i)=><div key={i} hidden={step!==i}>{group.map(([key,label,value])=><label key={key} className="mb-4 block">{label}<input className="mt-2 block w-full rounded-lg border border-slate-400 bg-white p-3 text-slate-950" name={key!} defaultValue={value||""} required={step===i} maxLength={90} pattern={i<2?".*\\S.*":undefined} type={i<2?"text":"number"} min={1} max={key==="rate"?100:99999999}/></label>)}</div>)}
 {step===4&&<><select name="deposit" aria-label={t("Dépôt","Deposit")} required defaultValue="" className="mb-4 w-full rounded-lg border bg-white p-3"><option value="">{t("Choisir","Select")}</option>{[1000,2000,5000].map(n=><option key={n} value={n}>{n.toLocaleString(en?"en-CA":"fr-CA",{style:"currency",currency:"CAD",maximumFractionDigits:0})}</option>)}</select><label className="mb-4 block"><input type="checkbox" required/> {crm}</label></>}
 <button className="w-full rounded-xl bg-blue-700 p-4 font-bold text-white">{step===4?t("Préparer ma demande","Prepare application"):t("Continuer","Continue")} →</button>
 {step>0&&<button type="button" className="py-3" onClick={()=>set(step-1)}>← {t("Retour","Back")}</button>}
 <p className="mt-3 text-sm">{t("Inscription gratuite par courriel. Dépôt en ligne après approbation seulement.","Apply by email for free. Pay your deposit online only after approval.")}</p></form></section></div>
 <section className="grid gap-6 border-t border-white/20 pt-7 md:grid-cols-3">{[
 [t("Votre taux","Your rate"),t("Votre métier, votre territoire, votre taux de signature et la valeur de vos contrats déterminent votre offre.","Your trade, service area, close rate and contract value shape your offer.")],
 [t("1 000 $, 2 000 $ ou 5 000 $","$1,000, $2,000 or $5,000"),t("Après approbation de votre entente, vous recevez un lien Stripe pour verser votre dépôt de garantie en ligne en dollars canadiens. Aucune taxe au versement. Les taxes applicables sont calculées lorsque le dépôt est imputé aux commissions. Le solde inutilisé est remboursable selon l’entente.","Once your agreement is approved, you receive a Stripe link to pay your security deposit online in Canadian dollars. No tax is collected at deposit. Applicable taxes are calculated when the deposit is applied to commissions. Unused funds are refundable under your agreement.")],
 [t("Suivi CRM obligatoire","Required CRM records"),t("Consignez chaque rencontre, le prix et le résultat. Joignez la soumission et le contrat signé.","Log every meeting, price and outcome. Attach the quote and signed contract.")]
 ].map(([title,body])=><article key={title}><h2 className="mb-2 text-lg font-bold text-cyan-300">{title}</h2><p>{body}</p></article>)}</section>
 </div></main>
}