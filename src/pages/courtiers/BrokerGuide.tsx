import { SuggestedInput } from "@/components/ui/SuggestedInput";
import {useState,useEffect} from "react";
import {Link,useLocation} from "react-router-dom";
import {Helmet} from "react-helmet-async";
import {useQuery} from "@tanstack/react-query";
import {useAuth} from "@/hooks/useAuth";
import {saveReturnPath} from "@/lib/authReturn";
import {supabase} from "@/integrations/supabase/client";
import MainLayout from "@/layouts/MainLayout";

const paths=["/trouver-courtier-immobilier-intelligence-artificielle","/en/find-real-estate-broker-quebec","/courtiers/trouver-futurs-vendeurs","/en/real-estate-brokers/find-future-sellers"];
const articles=[
["Comment Clara vous aide à choisir un courtier immobilier pour acheter ou vendre au Québec",
"Trouver un courtier immobilier au Québec avec Clara",
"Maison à vendre ou premier achat? Précisez vos critères avec Clara, comparez les spécialités et préparez votre première rencontre avec un courtier.",
"Vous vendez un bungalow à Terrebonne et vous voulez acheter un condo à Laval. Le courtier qui connaît votre rue connaît-il aussi les copropriétés que vous visitez? C’est une excellente première question à lui poser.",
"Comment trouver le bon agent immobilier?",
"Commencez par la ville où se trouve la propriété, puis précisez le type de transaction et la spécialité qui compte pour vous. Clara peut chercher une correspondance dans les territoires et spécialités déclarés sur UNPRO. Vous pourrez ensuite vérifier le permis et discuter de projets semblables avec le courtier.",
"Vous vendez? Demandez ce qui vaut la peine d’être fait avant les photos",
"Avant de refaire la cuisine, demandez au courtier de vous montrer deux ventes comparables dans votre quartier. Qu’est-ce qui justifie la différence de prix? Une peinture fraîche, quelques réparations ou de meilleures photos pourraient suffire. Pour chaque intervention envisagée, obtenez une estimation avant de décider.",
"Vous achetez? Partez d’une visite réelle",
"Lors d’une visite, vous remarquez une tache au plafond. Demandez au courtier quels documents obtenir et à quel moment faire intervenir un inspecteur. Sa réponse vous en dira plus sur sa façon de travailler qu’une simple affirmation de disponibilité.",
"Puis-je chercher un courtier avant de mettre ma maison en vente?",
"Oui. Indiquez votre échéance et demandez un calendrier qui couvre la préparation, les visites et la prise de possession. Si vous achetez aussi, faites préciser comment les deux transactions pourraient s’enchaîner."],
["How Clara helps you choose a real estate broker to buy or sell a home in Quebec",
"Find a Quebec real estate broker with Clara",
"Buying a first home or selling before a move? Use Clara to narrow your search by area and specialty, then ask the right questions at your first meeting.",
"You’re selling a bungalow in Terrebonne and shopping for a condo in Laval. Does the broker who knows your street also know the condo buildings on your shortlist? That’s a useful first question.",
"How do I find the right real estate agent?",
"Start with the municipality, the transaction and the expertise you need. Clara can check the areas and specialties brokers list on UNPRO. Once you have a potential match, check the broker’s licence and ask about similar transactions.",
"Selling a house? Ask what to do before the photographer arrives",
"Before committing to a kitchen remodel, ask to see two comparable sales nearby. What explains the price difference? Fresh paint, a few repairs or better photos might be enough. Get estimates for the work before deciding where to spend.",
"Buying a home? Bring a real question from a showing",
"Suppose you spot a water stain on the ceiling. Ask which documents the broker would request and when to involve an inspector. The answer tells you how the broker handles uncertainty when you’re under pressure to make an offer.",
"Can I interview a broker months before listing?",
"Yes. Share your target moving date and ask for a timeline covering preparation, showings and occupancy. If you’re buying as well, ask how the broker would coordinate both transactions."],
["Combien de propriétaires de votre secteur pensent déjà à vendre sans que vous le sachiez?",
"Courtiers immobiliers au Québec | Trouver de futurs vendeurs",
"Comment vous faire connaître des propriétaires avant la mise en vente? Découvrez les critères de jumelage de Clara et vérifiez votre profil courtier sur UNPRO.",
"« Est-ce que ça vaut la peine de repeindre si je vends au printemps? » Pour un courtier immobilier, les derniers mots de cette question changent toute la conversation.",
"À quel moment un propriétaire cherche-t-il un courtier?",
"Parfois bien avant les photos et la pancarte. Un propriétaire qui hésite à rénover peut déjà avoir besoin de comprendre les ventes comparables de son quartier. Impossible de déduire combien de voisins veulent vendre à partir des demandes de travaux. C’est au propriétaire d’exprimer son projet et de choisir s’il souhaite rencontrer un courtier.",
"Comment attirer des vendeurs dans votre secteur?",
"Répondez à une question locale précise. Pour un duplex à Rosemont, expliquez les documents que vous demanderiez avant la rencontre. Pour une maison familiale à Laval, montrez comment vous organiseriez les visites autour de l’horaire des enfants. Voilà des exemples qu’un propriétaire peut utiliser pour choisir à qui parler.",
"Votre profil reflète-t-il les mandats que vous recherchez?",
"Un courtier établi à Montréal peut aussi desservir Longueuil. Si cette ville manque à sa fiche, une recherche locale risque de l’écarter. Vérifiez vos territoires, vos spécialités, votre agence et votre numéro de permis. Dans votre présentation, décrivez une difficulté que vous savez résoudre.",
"Que vérifie le bouton de présence?",
"Il recherche la fiche courtier liée à votre compte UNPRO. Une fiche existante ne garantit ni recommandation ni rendez-vous. Si vous avez plusieurs adresses courriel, utilisez celle de votre inscription avant de créer une fiche."],
["How many homeowners in your area are already thinking of selling?",
"How Quebec real estate brokers can reach future sellers",
"Show future sellers where you work and what you know. Learn how Clara checks local fit and see whether your UNPRO account has a broker profile.",
"“Should we repaint if we’re selling in the spring?” For a real estate broker, the last few words change the whole conversation.",
"When does a homeowner start looking for a broker?",
"Sometimes months before the listing photos. An owner weighing renovations may already need help interpreting recent sales. A renovation request alone tells you little about selling intent. The owner decides whether to share plans and speak with a broker.",
"How can you reach sellers in your area?",
"Answer a specific local question. For a Rosemont duplex, explain which documents you would review first. For a family home in Laval, describe how you would plan showings around school pickups. Those details help a seller picture working with you.",
"Does your profile reflect the listings you want?",
"A Montreal office address tells a seller very little about your experience in Longueuil. Include the municipalities you actually serve, your specialties, agency and licence number. Use your bio to describe a problem you often solve, such as coordinating a sale with a move into a smaller home.",
"What does the profile check confirm?",
"It checks for a broker profile linked to your signed-in UNPRO account. Having a profile does not guarantee referrals or appointments. If you have several email addresses, use the one you registered with before creating a new profile."]];

const base="https://unpro.ca";
const button="inline-block rounded-xl bg-blue-700 px-5 py-3 text-white font-semibold my-3";
const field="block w-full rounded-lg p-3 bg-background border my-2";
const specs=["Résidentiel","Condo","Plex","Commercial","Luxe","Premier acheteur","Investissement","Succession","Relocalisation"];
const english=["Residential","Condo","Plex","Commercial","Luxury","First-time buyer","Investment","Estate","Relocation"];
export default function BrokerGuide(){
 const {pathname,search}=useLocation();
 const i=paths.indexOf(pathname.replace(/\/$/,"").toLowerCase());
 const en=i%2===1, pro=i>=2, a=articles[i]||articles[0];
 const t=(fr:string,eng:string)=>en?eng:fr;
 const {user}=useAuth();
 const [city,setCity]=useState(""),[spec,setSpec]=useState(""),[goal,setGoal]=useState("");
 const check=new URLSearchParams(search).get("check")==="1";
 useEffect(()=>{if(check||location.hash==="#clara") document.getElementById("clara")?.scrollIntoView()},[check,pathname]);
 const ready=pro?check:Boolean(city.trim()&&spec&&goal);
 const result=useQuery({
 queryKey:["broker-guide",user?.id,pro,city,spec,goal],enabled:!!user&&ready,retry:false,
 queryFn:async()=>{
 if(!user)throw Error();
 if(pro){
 const {data,error}=await supabase.from("broker_profiles").select("id").eq("profile_id",user.id).maybeSingle();
 if(error)throw error;
 return data?{label:"profile"}:null;
 }
 const {data,error}=await supabase.from("broker_profiles").select("agency_name,license_number,city,service_areas,years_experience").contains("specialties",[spec]).contains("languages",[t("Français","Anglais")]).not("license_number","is",null).order("years_experience",{ascending:false,nullsFirst:false});
 if(error)throw error;
 const norm=(s:string)=>s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[ -]+/g," ");
 const b=data?.find(row=>row.license_number?.trim()&&[row.city,...(row.service_areas||[])].some(x=>x&&norm(x)===norm(city)));
 return b?{label:[b.agency_name,b.license_number].filter(Boolean).join(" · ")}:null;
 }});
 const dest=pathname+(pro?"?check=1":"#clara");
 const login=<Link className={button} onClick={()=>saveReturnPath(dest,"manual")} to={"/login?returnTo="+encodeURIComponent(dest)}>{t("Me connecter pour continuer","Sign in to continue")}</Link>;
 const verify=t("Vérifier ma présence sur UNPRO","Check my UNPRO presence");
 const url=base+paths[i];
 const schema={"@context":"https://schema.org","@graph":[{"@type":"Article",headline:a[0],description:a[2],mainEntityOfPage:url,inLanguage:t("fr-CA","en-CA"),author:{"@type":"Organization",name:"UNPRO",url:base}},{"@type":"FAQPage",mainEntity:[4,10].map(n=>({"@type":"Question",name:a[n],acceptedAnswer:{"@type":"Answer",text:a[n+1]}}))}]};
 return <MainLayout><Helmet><title>{a[1]} | UNPRO</title><meta name="description" content={a[2]}/><link rel="canonical" href={url}/>
 <link rel="alternate" hrefLang="fr-CA" href={base+paths[pro?2:0]}/><link rel="alternate" hrefLang="en-CA" href={base+paths[pro?3:1]}/>
 <meta property="og:title" content={a[0]}/><meta property="og:type" content="article"/><meta property="og:url" content={url}/>
 <script type="application/ld+json">{JSON.stringify(schema)}</script></Helmet>
 <article lang={t("fr","en")} className="mx-auto max-w-3xl px-5 py-12 pb-40 text-lg leading-8">
 <Link className="float-right underline" to={paths[i^1]}>{t("English","Français")}</Link>
 <p className="text-sm uppercase tracking-widest text-primary">UNPRO / {t("Immobilier","Real estate")}</p>
 <h1 className="text-3xl sm:text-5xl font-bold my-7">{a[0]}</h1><p>{a[3]}</p>
 <a className={button} href="#clara">{pro?verify:t("Chercher avec Clara","Search with Clara")}</a>
 {[4,6,8,10].map(n=><section key={n}><h2 className="mt-8 mb-3 text-2xl font-semibold">{a[n]}</h2><p>{a[n+1]}</p></section>)}
 <section id="clara" className="scroll-mt-28 my-8 rounded-2xl border p-5 bg-muted/50">
 <h2 className="font-bold text-2xl mb-3">{pro?verify:t("Clara · Mon projet immobilier","Clara · My real estate plans")}</h2>
 {pro?!check&&<Link className={button} to={dest+"#clara"}>{verify}</Link>:!user?login:<>
 <label>{t("Votre projet","Your plans")}<select className={field} value={goal} onChange={e=>setGoal(e.target.value)}><option value="">—</option><option value="buy">{t("Acheter","Buy")}</option><option value="sell">{t("Vendre","Sell")}</option></select></label>
 {goal&&<label>{goal==="sell"?t("Ville de la propriété","Property city"):t("Ville recherchée","Target city")}<SuggestedInput kind="city" bare className={field} value={city} maxLength={80} onChange={e=>{setCity(e.target.value);setSpec("")}}/></label>}
 {city.trim()&&<label>{t("Spécialité recherchée","Specialty")}<select className={field} value={spec} onChange={e=>setSpec(e.target.value)}><option value="">—</option>{specs.map((s,n)=><option key={s} value={s}>{en?english[n]:s}</option>)}</select></label>}</>}
 {ready&&<div role="status">{!user?login:result.isLoading?t("Recherche…","Checking…"):result.isError?<button className={button} onClick={()=>result.refetch()}>{t("Vérification impossible. Réessayer","Check failed. Try again")}</button>:pro?<><p>{result.data?t("Fiche liée à votre compte.","Profile linked to your account."):t("Aucune fiche courtier liée à ce compte.","No broker profile linked to this account.")}</p><Link className={button} to={result.data?"/broker/profile":"/courtiers/onboarding"}>{result.data?t("Modifier ma fiche","Edit profile"):t("Créer ma fiche","Create profile")}</Link></>:result.data?<p>{t("Correspondance déclarée, permis à vérifier","Self-reported match, verify licence")} · {result.data.label}</p>:<p>{t("Aucun profil correspondant pour cette ville, cette spécialité et le français. Consultez le registre ci-dessous.","No matching English-speaking profile for this city and specialty. Try the registry below.")}</p>}</div>}
 {!pro&&<a className="underline block mt-4" href="https://registre.oaciq.com/fr/trouver-courtier">{t("Trouver un courtier ou vérifier son permis auprès de l’OACIQ","Find a broker or check a licence with the OACIQ")}</a>}
 </section>
 <Link className="underline font-semibold" to={paths[i^2]}>{articles[i^2][0]} →</Link>
 {!pro&&<div><Link className={button} to={paths[i^2]+"?check=1#clara"}>{verify}</Link></div>}
 </article></MainLayout>
}
