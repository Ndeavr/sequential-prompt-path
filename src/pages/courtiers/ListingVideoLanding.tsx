import { Link, useLocation } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Camera, Film, Share2, ArrowRight } from "lucide-react";
import MainLayout from "@/layouts/MainLayout";

export default function ListingVideoLanding() {
  const en = useLocation().pathname.startsWith("/en/");
  const frPath = "/courtiers/annonce-video";
  const enPath = "/en/real-estate-brokers/video-listing";
  const title = en ? "Video listings for real estate brokers" : "Annonces vidéo pour courtiers immobiliers";
  const description = en
    ? "Turn a property photo into a short AI video. Review it, publish on UNPRO and share a link to the listing."
    : "Transformez une photo en courte vidéo IA. Vérifiez le résultat, publiez sur UNPRO et partagez le lien de votre annonce.";
  const steps = [
    { Icon: Camera, name: en ? "Choose your best photo" : "Choisissez la photo qui ouvre la visite",
      text: en ? "Add the price, city, original listing link and a public photo URL you have permission to use." : "Ajoutez la ville, le prix, le lien de votre annonce originale et celui d’une photo publique que vous avez le droit d’utiliser." },
    { Icon: Film, name: en ? "Review the video" : "Vérifiez la vidéo",
      text: en ? "Mirino animates one photo for five seconds. Check that every detail matches the property before publishing." : "Mirino anime votre photo pendant cinq secondes. Vérifiez que la pièce, les matériaux et les vues restent fidèles à la propriété." },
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
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <Link className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 font-semibold text-blue-950" to="/broker/listings">{en?"Prepare my listing":"Préparer mon annonce"}<ArrowRight size={18}/></Link>
          <Link className="underline underline-offset-4" to={en?"/en/real-estate":"/immobilier"}>{en?"View properties":"Voir les propriétés"}</Link>
        </div>
        <p className="mt-5 text-sm text-blue-100">{en?"Broker account required. One authorized credit per silent clip.":"Compte courtier requis. Un crédit autorisé par vidéo sans son."}</p>
      </section>
      <div className="grid gap-4 md:grid-cols-3">{steps.map(({Icon,name,text},i)=>
        <section key={name} className="rounded-2xl border bg-card p-6">
          <div className="flex items-center justify-between text-primary"><Icon aria-hidden="true"/><span>0{i+1}</span></div>
          <h2 className="my-3 text-xl font-semibold">{name}</h2><p className="text-muted-foreground">{text}</p>
        </section>)}</div>
      <p className="text-sm">{en?"Each animation is labelled as AI-generated. Listings expire 90 days after creation and can be withdrawn earlier.":"Chaque animation porte la mention IA. Vous pouvez retirer votre annonce en tout temps avant son expiration, 90 jours après sa création."}</p>
      <Link className="inline-block py-2 text-primary underline" to={en?frPath:enPath}>{en?"Français":"English"}</Link>
    </main>
  </MainLayout>;
}