import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Paintbrush, MessageCircle, Check, CalendarDays, MapPin } from "lucide-react";
import { useAlexVoice } from "@/contexts/AlexVoiceContext";
import paintingImage from "@/assets/trades/painting.jpg";

const faqs = [
  ["Combien coûte un projet de peinture intérieure ?", "La superficie à peindre, les réparations, la hauteur des murs, les couleurs et les surfaces incluses font varier le prix. Le calculateur UNPRO donne une estimation indicative. Seule la soumission du professionnel confirme le prix et les inclusions."],
  ["Peut-on faire peindre une seule pièce ?", "Oui. Précisez s’il s’agit d’une pièce, de plusieurs pièces ou de toute la propriété. Clara utilise cette information pour orienter votre recherche vers un professionnel qui accepte ce type de projet."],
  ["Les plafonds, portes et moulures sont-ils inclus ?", "Pas automatiquement. Indiquez les surfaces souhaitées dès le départ et faites-les inscrire dans la soumission. La préparation, la peinture fournie et le nettoyage doivent aussi y être précisés."],
  ["Dois-je vider la maison avant les travaux ?", "Expliquez au peintre si les lieux seront occupés. Convenez avec lui du déplacement des meubles, de la protection des biens et de l’ordre des pièces pour organiser votre quotidien pendant les travaux."],
  ["Puis-je demander un peintre disponible le soir ou la fin de semaine ?", "Oui. Mentionnez vos contraintes à Clara. Les horaires et la date de visite restent à confirmer avec le professionnel selon ses disponibilités réelles."],
  ["Est-ce que ma demande est envoyée à plusieurs peintres ?", "UNPRO vise à vous proposer le professionnel le plus compatible avec votre projet. Vous choisissez la suite. Votre demande n’est pas vendue comme un contact partagé entre plusieurs entrepreneurs."],
  ["Que se passe-t-il si aucun peintre ne correspond ?", "La disponibilité dépend de votre secteur, du projet et de l’échéancier. Si aucun professionnel admissible ne peut être proposé, Clara vous l’indique. Aucun rendez-vous n’est confirmé sans disponibilité réelle."],
];
const projects = ["Une pièce", "Plusieurs pièces", "Toute la maison", "Un condo ou logement", "Un commerce ou bureau"];
const context = "Je cherche un peintre pour des travaux de peinture intérieure. ";

export default function InteriorPaintingPage() {
  const { openAlex } = useAlexVoice();
  const start = (project?: string) => openAlex("general", context + (project ? `Mon projet : ${project}. ` : "") + "Aidez-moi à préciser les surfaces, leur état, ma ville, mon échéancier et mes contraintes, une question à la fois, puis à trouver un professionnel compatible.", "floating");
  const button = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-base font-semibold text-primary-foreground transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";
  return <div className="min-h-screen bg-[#101718] text-white selection:bg-primary/30">
    <Helmet>
      <html lang="fr-CA" />
      <title>Peinture intérieure au Québec : trouvez votre peintre | UNPRO</title>
      <meta name="description" content="Une pièce, un condo ou toute la maison à repeindre ? Clara vous aide à préciser votre projet de peinture intérieure et à trouver un peintre compatible au Québec." />
      <link rel="canonical" href="https://unpro.ca/services/peinture-interieure" />
      <meta property="og:title" content="Un nouvel intérieur. Le bon peintre. | UNPRO" />
      <meta property="og:description" content="Parlez de votre projet à Clara. Surfaces, préparation, échéancier : trouvez le professionnel qui vous convient." />
      <meta property="og:url" content="https://unpro.ca/services/peinture-interieure" />
      <meta property="og:type" content="website" />
      <meta property="og:image" content={`https://unpro.ca${paintingImage}`} />
      <meta name="twitter:card" content="summary_large_image" />
      <script type="application/ld+json">{JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) })}</script>
    </Helmet>
    <header className="relative z-10 border-b border-white/10">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 md:px-10">
        <Link to="/" aria-label="UNPRO — Accueil"><img src="/brand/unpro-logo-dark.png" alt="UNPRO" className="h-9 w-auto max-w-32 object-contain" /></Link>
        <nav aria-label="Navigation peinture" className="flex items-center gap-5 text-sm md:text-base"><a href="#questions" className="hidden text-white/75 hover:text-white sm:inline">Vos questions</a><Link to="/peinture/calculateur" className="text-white/90 underline underline-offset-4">Estimer mon budget</Link></nav>
      </div>
    </header>
    <main>
      <section className="relative isolate overflow-hidden">
        <img src={paintingImage} alt="Rouleau et bac de peinture devant un mur bleu profond" className="absolute inset-0 -z-20 h-full w-full object-cover object-right opacity-60 md:ml-[28%] md:w-[72%]" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#101718] via-[#101718]/85 to-[#101718]/10" />
        <div className="mx-auto max-w-7xl px-5 pb-16 pt-8 md:px-10 md:pb-28">
          <nav aria-label="Fil d’Ariane" className="mb-14 flex gap-3 text-sm text-white/60"><Link to="/">Accueil</Link><span>/</span><span>Peinture intérieure</span></nav>
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">Peinture intérieure · Québec</p>
          <h1 className="max-w-3xl text-5xl font-semibold leading-[1.07] tracking-tight sm:text-6xl lg:text-7xl">Un nouvel intérieur.<br /><span className="text-cyan-300">Le bon peintre.</span></h1>
          <p className="mt-7 max-w-xl text-lg leading-relaxed text-white/80">Une pièce à rafraîchir ou une maison à transformer ? Clara vous aide à trouver le peintre qui convient à votre projet, à votre secteur et à votre horaire.</p>
          <div className="mt-9 flex flex-wrap gap-4"><button onClick={() => start()} className={button}><MessageCircle size={20} /> Trouver mon peintre avec Clara</button></div>
          <p className="mt-4 max-w-lg text-sm text-white/60">Expliquez votre besoin. Vous gardez le choix du professionnel et de la suite.</p>
        </div>
      </section>
      <section className="border-y border-white/10 bg-white/[0.03]" aria-label="Votre projet">
        <div className="mx-auto max-w-7xl px-5 py-10 md:px-10"><h2 className="text-2xl font-medium">Qu’aimeriez-vous faire peindre ?</h2><p className="mt-2 text-white/65">Choisissez votre projet pour commencer avec Clara.</p><div className="mt-6 flex flex-wrap gap-3">{projects.map(project => <button key={project} onClick={() => start(project)} className="min-h-12 rounded-full border border-white/25 px-5 py-3 text-base transition hover:border-primary hover:bg-primary/10 focus-visible:outline focus-visible:outline-primary">{project}</button>)}</div></div>
      </section>
      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:grid-cols-2 md:px-10">
        <div><p className="mb-4 text-sm uppercase tracking-widest text-cyan-300">Les détails font la différence</p><h2 className="text-3xl font-semibold tracking-tight md:text-4xl">Un beau résultat commence<br />avant le premier coup de rouleau.</h2><p className="mt-6 text-lg leading-relaxed text-white/70">La couleur compte. L’état des surfaces, les réparations et la protection de votre intérieur comptent tout autant. Définissez le travail attendu pour obtenir une proposition claire.</p></div>
        <ul className="space-y-6">{[
          ["Murs et plafonds", "Pièces de vie, chambres, corridors, cages d’escalier et plafonds hauts."],
          ["Portes, plinthes et moulures", "Des éléments à inclure explicitement pour une finition cohérente."],
          ["Préparation des surfaces", "Trous, fissures, joints ou peinture abîmée : précisez ce qui doit être évalué."],
          ["Protection et remise en ordre", "Meubles, planchers, accès aux pièces et nettoyage : convenez des responsabilités."],
        ].map(([title, text]) => <li key={title} className="flex gap-4"><Check className="mt-1 shrink-0 text-cyan-300" size={21} /><div><h3 className="text-xl font-medium">{title}</h3><p className="mt-1 leading-relaxed text-white/65">{text}</p></div></li>)}</ul>
      </section>
      <section className="border-y border-white/10 bg-[#172324]">
        <div className="mx-auto max-w-7xl px-5 py-16 md:px-10"><p className="text-sm uppercase tracking-widest text-cyan-300">Moins de démarches</p><h2 className="mt-4 max-w-2xl text-3xl font-semibold md:text-4xl">Votre projet mérite un peintre qui vous correspond.</h2><div className="mt-10 grid gap-9 md:grid-cols-3">{[
          { Icon: MessageCircle, title: "Parlez de votre projet", text: "Clara vous pose une question à la fois : pièces, surfaces, réparations et moment souhaité." },
          { Icon: MapPin, title: "Précisez ce qui compte", text: "Votre ville, vos disponibilités, une maison occupée ou les règles du condo orientent la recherche." },
          { Icon: CalendarDays, title: "Choisissez la suite", text: "Lorsqu’un professionnel admissible correspond, découvrez la proposition et convenez d’une visite selon ses disponibilités." },
        ].map(({ Icon, title, text }) => <div key={title}><Icon className="mb-5 text-cyan-300" size={28} /><h3 className="text-xl font-medium">{title}</h3><p className="mt-3 leading-relaxed text-white/70">{text}</p></div>)}</div></div>
      </section>
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-20 md:grid-cols-2 md:px-10">
        <div><Paintbrush size={30} className="mb-5 text-cyan-300" /><h2 className="text-3xl font-semibold md:text-4xl">Combien prévoir pour<br />votre peinture intérieure ?</h2><p className="my-6 text-lg leading-relaxed text-white/70">La taille du projet ne dit pas tout. Des murs à réparer, des plafonds hauts ou un changement de couleur marqué influencent aussi le budget.</p><Link to="/peinture/calculateur" className={button}>Utiliser le calculateur de peinture</Link><p className="mt-4 text-sm text-white/60">Estimation indicative. Le prix final est établi par le professionnel.</p></div>
        <div className="rounded-3xl border border-white/15 p-7 md:p-9"><h3 className="text-xl font-medium">À faire préciser dans votre soumission</h3><ul className="mt-6 space-y-4 text-white/75">{["Les pièces et les surfaces incluses", "Les réparations et la préparation prévues", "Les produits, les finis et les couches nécessaires", "La fourniture de la peinture et du matériel", "La protection des lieux et le nettoyage", "L’échéancier, le prix et les modalités de paiement"].map(item => <li key={item} className="flex gap-3"><Check size={18} className="mt-1 shrink-0 text-cyan-300" />{item}</li>)}</ul></div>
      </section>
      <section id="questions" className="mx-auto max-w-4xl scroll-mt-8 px-5 pb-20"><h2 className="mb-8 text-3xl font-semibold">Vos questions sur la peinture intérieure</h2>{faqs.map(([q, a]) => <details key={q} className="group border-b border-white/15 py-5"><summary className="cursor-pointer text-lg font-medium leading-snug">{q}</summary><p className="mt-4 max-w-3xl leading-relaxed text-white/70">{a}</p></details>)}</section>
      <section className="border-t border-white/10 bg-primary/10 px-5 py-16 text-center"><h2 className="text-3xl font-semibold md:text-4xl">Votre prochaine couleur commence ici.</h2><p className="mx-auto mb-7 mt-4 max-w-xl text-lg text-white/75">À Laval, Montréal, sur la Rive-Nord ou la Rive-Sud : indiquez votre ville pour orienter la recherche.</p><button className={button} onClick={() => start()}>Parler de mon projet à Clara</button><p className="mt-4 text-sm text-white/60">Professionnels et rendez-vous selon l’admissibilité et les disponibilités.</p></section>
    </main>
    <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-8 text-sm text-white/60 md:px-10"><Link to="/">UNPRO — Le bon pro pour votre projet.</Link><a href="/reno-bulles/peintre-interieur-montreal.html">Voir Clara trouver un peintre à Montréal · 31 s</a><Link to="/entrepreneurs" className="underline underline-offset-4">Vous êtes peintre ? Découvrez UNPRO.</Link></footer>
  </div>;
}
