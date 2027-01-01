import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Camera, Film, Share2, ArrowRight } from "lucide-react";
import MainLayout from "@/layouts/MainLayout";
import ListingVideoDemo from "@/components/broker/ListingVideoDemo";
import { parseBrokerListingUrl } from "@/lib/clara/brokerListingUrl";
import { useLanguage } from "@/components/ui/LanguageToggle";

export default function ListingVideoLanding() {
  const location = useLocation();
  const en = location.pathname.startsWith("/en/");
  useEffect(() => {
    if (location.hash === "#my-listing") document.getElementById("my-listing")?.scrollIntoView();
  }, [location.hash]);
  const { setLang } = useLanguage();
  const frPath = "/courtiers/annonce-video";
  const enPath = "/en/real-estate-brokers/video-listing";
  const title = en ? "Video listings for real estate brokers" : "Annonces vidéo pour courtiers immobiliers";
  const description = en
    ? "Share your listing and explore the upcoming video studio for brokers."
    : "Partagez votre annonce et découvrez le futur studio vidéo pour courtiers immobiliers.";
  const [notice,setNotice] = useState("");
  const [manual,setManual] = useState("");
  const [listing,setListing] = useState("");
  const [videoIntent,setVideoIntent] = useState(false);
  const invalidListing = en?"Enter a full Centris or REALTOR.ca property link.":"Entrez le lien complet d’une propriété sur Centris ou REALTOR.ca.";
  function prepareVideo() {
    setManual(""); setNotice("");
    if (!parseBrokerListingUrl(listing)) { setVideoIntent(false); setNotice(invalidListing); return; }
    setVideoIntent(true);
  }
  async function share(listing?:string) {
    setManual(""); setNotice("");
    let url = "https://unpro.ca"+(en?enPath:frPath);
    if (listing !== undefined) {
      const parsed = parseBrokerListingUrl(listing);
      if (!parsed) { setNotice(invalidListing); return; }
      url = parsed;
    }
    try {
      if (navigator.share) {
        await navigator.share({title:listing?(en?"Property listing":"Annonce immobilière"):title,url});
        return;
      }
    } catch (error) { if (error instanceof Error && error.name==="AbortError") return; }
    try {
      await navigator.clipboard.writeText(url);
      setNotice(en?"Link copied.":"Lien copié.");
    } catch { setManual(url); }
  }
  const steps = [
    { Icon: Camera, name: en ? "Choose your best photo" : "Choisissez la photo qui ouvre la visite",
      text: en ? "When the studio opens, add the original listing link and select photos you have permission to use." : "À l’ouverture du studio, ajoutez le lien de votre annonce originale et sélectionnez les photos que vous avez le droit d’utiliser." },
    { Icon: Film, name: en ? "Review the video" : "Vérifiez la vidéo",
      text: en ? "AI will animate authorized photos. Check that every detail matches the property before publishing." : "L’IA animera les photos autorisées. Vérifiez que la pièce, les matériaux et les vues restent fidèles à la propriété." },
    { Icon: Share2, name: en ? "Share one link" : "Partagez un seul lien",
      text: en ? "Publish on UNPRO. Send the link by text or share it on social media. Buyers can open your original listing from the video page." : "Publiez sur UNPRO, puis partagez le lien par texto ou sur vos réseaux sociaux. Depuis la vidéo, les acheteurs peuvent consulter votre annonce originale." }
  ];
  return <MainLayout>
    <Helmet>
      <title>{title} | UNPRO.CA</title>
      <meta name="description" content={description}/>
      <link rel="canonical" href={"https://unpro.ca"+(en?enPath:frPath)}/>
      <link rel="alternate" hrefLang="fr-CA" href={"https://unpro.ca"+frPath}/>
      <link rel="alternate" hrefLang="en-CA" href={"https://unpro.ca"+enPath}/>
    </Helmet>
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <section className="rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 px-6 py-12 text-white md:p-16">
        <p className="text-xs font-bold uppercase tracking-widest text-sky-200">{en?"UNPRO Real Estate · Broker pilot":"UNPRO Immobilier · Projet pilote pour courtiers"}</p>
        <h1 className="mt-6 max-w-4xl text-4xl font-bold leading-tight tracking-tight md:text-6xl">
          {en?"Bring your listing to life on UNPRO.":"Donnez vie à votre annonce sur UNPRO."}
          <span className="block text-sky-300">{en?"Then share it.":"Et partagez-la !"}</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-blue-50">{en?"A sunlit kitchen. A view of the river. Turn the detail that makes buyers pause into a video they can pass along.":"Une cuisine baignée de soleil. Une vue sur le fleuve. Animez votre plus belle photo et partagez la vidéo. Les acheteurs peuvent la transmettre à leurs proches et retrouver votre annonce en un clic."}</p>
        <div id="video-demo" className="mt-8 scroll-mt-24"><ListingVideoDemo en={en} /></div>
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <Link className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 font-semibold text-blue-950" to="/courtiers/onboarding" onClick={()=>setLang(en?"en":"fr")}>{en?"Create my broker profile":"Créer mon profil courtier"}<ArrowRight size={18}/></Link>
          <button type="button" className="min-h-12 underline underline-offset-4" onClick={()=>void share()}>{en?"Share this page":"Partager cette page"}</button>
        </div>
        <p className="mt-5 text-sm text-blue-100">{en?"Video creation is in development. You can share your original listing today.":"La création vidéo est en préparation. Vous pouvez déjà partager votre annonce originale."}</p>
      </section>
      <section className="rounded-2xl border bg-card p-5">
        <h2 className="text-xl font-bold">{en?"Why publish your listing on UNPRO?":"Pourquoi publier votre annonce sur UNPRO ?"}</h2>
        <p className="mt-3 text-muted-foreground">{en?"Share an authorized listing link and help buyers discover the property. The upcoming video studio will turn authorized photos into animated presentations.":"Partagez le lien autorisé de votre annonce et aidez les acheteurs à découvrir la propriété. Le futur studio transformera vos photos autorisées en présentations animées."}</p>
        <p className="mt-4 font-semibold">{en?"Standard broker profile activation:":"Activation standard du profil courtier :"} <span className="whitespace-nowrap">{en?"$350 + tax":"350 $ + taxes"}</span></p>
        <p className="mt-2 text-sm text-muted-foreground">{en?"One-time paid activation includes a professional profile, 12 months of AI presence on UNPRO and one video transformation at studio launch. Additional videos will be prepaid at the price shown before ordering; orders are not yet open.":"L’activation standard payante comprend un profil professionnel, 12 mois de présence IA sur UNPRO et une première transformation vidéo au lancement du studio. Les vidéos suivantes seront payées à l’avance au tarif affiché avant commande; les commandes ne sont pas encore ouvertes."}</p>
        <p className="mt-3 text-sm text-muted-foreground">{en?"AGENT01: 12 free months from activation for eligible verified brokers, no card or automatic paid renewal.":"AGENT01 : 12 mois gratuits dès activation pour les courtiers admissibles et vérifiés, sans carte ni renouvellement payant automatique."}</p>
        <Link to="/courtiers" onClick={()=>setLang(en?"en":"fr")} className="mt-4 inline-block font-semibold text-primary underline">{en?"Discover profile benefits and discuss your annual goals":"Découvrir les avantages du profil et discuter de vos objectifs annuels"}</Link>
      </section>
      <form id="my-listing" className="scroll-mt-24 space-y-3 rounded-2xl border bg-card p-5" onSubmit={e=>{
        e.preventDefault(); void share(listing);
      }}>
        <label className="block text-lg font-bold" htmlFor="listing-link">{en?"Your Centris or REALTOR.ca listing":"Votre annonce Centris ou REALTOR.ca"}</label>
        <input id="listing-link" name="listing" type="url" required value={listing} onChange={e=>{setListing(e.target.value);setVideoIntent(false);setNotice("");setManual("");}} placeholder="https://www.centris.ca/…" className="w-full min-w-0 rounded-xl border bg-background p-3 text-base"/>
        <div className="flex flex-col gap-3 sm:flex-row">
          <button className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground" type="button" onClick={prepareVideo} aria-expanded={videoIntent} aria-controls="video-preparation"><Film size={18} aria-hidden/>{en?"Transform into a 3D video":"Transformer en vidéo 3D"}</button>
          <button className="min-h-12 rounded-full border px-5 font-semibold" type="submit">{en?"Share my listing":"Partager mon annonce"}</button>
        </div>
        <p className="text-xs text-muted-foreground">{en?"Cinematic 3D effect, not a measurable 3D tour. The pilot is not yet available for rendering.":"Effet 3D cinématographique, pas une visite 3D mesurable. Le pilote ne permet pas encore de lancer un rendu."}</p>
        {videoIntent && <section id="video-preparation" role="status" className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <h3 className="font-bold">{en?"Your listing link is ready":"Le lien de votre annonce est prêt"}</h3>
          <p className="text-sm text-muted-foreground">{en?"Video generation is in preparation. No job has been created, no photos have been fetched, and no credits have been used. When available, select photographs you are authorized to use and review the result before publishing.":"La génération vidéo est en préparation. Aucun rendu n’a été lancé, aucune photo récupérée et aucun crédit utilisé. Lorsque le studio sera disponible, sélectionnez les photos autorisées puis validez le résultat avant publication."}</p>
          <a href="#video-demo" className="inline-flex min-h-11 items-center font-semibold text-primary underline">{en?"Watch the before/after demonstration":"Voir la démonstration avant/après"}</a>
        </section>}
        <p className="text-sm" role="status">{notice}</p>
        {manual&&<label>{en?"Copy this link":"Copiez ce lien"}<input className="block w-full bg-background p-2" readOnly value={manual} onFocus={e=>e.target.select()}/></label>}
      </form>
      <h2 className="text-2xl font-bold">{en?"Coming soon · Video studio":"À venir · Studio vidéo"}</h2>
      <div className="grid gap-4 md:grid-cols-3">{steps.map(({Icon,name,text},i)=>
        <section key={name} className="rounded-2xl border bg-card p-6">
          <div className="flex items-center justify-between text-primary"><Icon aria-hidden="true"/><span>0{i+1}</span></div>
          <h2 className="my-3 text-xl font-semibold">{name}</h2><p className="text-muted-foreground">{text}</p>
        </section>)}</div>

      <Link className="inline-block py-2 text-primary underline" to={en?frPath:enPath}>{en?"Français":"English"}</Link>
    </main>
  </MainLayout>;
}