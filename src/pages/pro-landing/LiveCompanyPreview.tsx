import { ActivationDailyInline } from "@/components/entrepreneur/ActivationDailyPrice";
import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useSearchParams } from "react-router-dom";
import { resolveProspect } from "@/hooks/useNuclearCloseFemaleVoice";
import { buildPreviewActivation350Url } from "@/lib/activation350Links";

type Prospect = NonNullable<Awaited<ReturnType<typeof resolveProspect>>>;
export default function LiveCompanyPreview({ slug }: { slug: string }) {
  const [params] = useSearchParams();
  const token = params.get("t");
  const activationUrl = buildPreviewActivation350Url(params);
  const [p, setP] = useState<Prospect | null>(null);
  const [state, setState] = useState<"loading"|"ready"|"missing"|"error">("loading");
  const [step, setStep] = useState(0);
  useEffect(() => {
    let active = true;
    setP(null); setStep(0); setState("loading");
    resolveProspect({slug, token}).then(value => {
      if (!active) return;
      if (!value || !value.company_name?.trim() || !value.city?.trim() || !value.category?.trim() || value.category === "general") { setState("missing"); return; }
      setP(value); setState("ready");
    }).catch(() => { if(active) setState("error"); });
    return () => { active = false; };
  }, [slug, token]);
  useEffect(() => {
    if(state !== "ready") return;
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setStep(4); return; }
    const timer = window.setInterval(() => setStep(s => Math.min(4,s+1)), 650);
    return () => window.clearInterval(timer);
  }, [state, p]);
  const rating = p?.rating;
  const reviews = p?.reviews_count;
  return <main className="min-h-screen bg-[#edf3fb] text-slate-900 px-5 py-10">
    <Helmet><title>Votre aperçu professionnel — UNPRO</title><meta name="robots" content="noindex,nofollow"/><meta name="referrer" content="no-referrer"/></Helmet>
    <div className="mx-auto max-w-5xl">
      <Link to="/" className="font-bold text-2xl text-blue-800">UNPRO.</Link>
      <h1 className="mt-10 text-4xl md:text-6xl font-bold tracking-tight">Regardez votre fiche UNPRO se créer devant vos yeux.</h1>
      <p className="mt-4 text-lg text-slate-600">Votre entreprise. Votre expertise. Votre présence sur UNPRO IA.</p>
      {state === "loading" && <p role="status" className="mt-8">Recherche de vos informations professionnelles…</p>}
      {(state === "missing" || state === "error") && <section className="mt-8 rounded-2xl bg-white p-6"><h2 className="font-bold text-xl">{state === "error" ? "Service temporairement indisponible" : "Votre aperçu nécessite quelques informations"}</h2><p className="mt-3">Vous pouvez poursuivre votre inscription et confirmer les informations de votre entreprise.</p><Link className="mt-4 block text-blue-800 underline" to={activationUrl}>Créer mon profil UNPRO — 350 $ + taxes</Link><Link className="mt-4 inline-block text-blue-800 underline" to="/contact">Contacter UNPRO</Link></section>}
      {p && state === "ready" && <div className="mt-10 grid items-center gap-8 md:grid-cols-2">
        <section aria-label="Aperçu non publié" className="mx-auto w-full max-w-sm rounded-[2.5rem] bg-slate-900 p-3 shadow-2xl">
          <div className="min-h-[430px] rounded-[2rem] bg-white overflow-hidden">
            <header className="bg-blue-800 text-white p-6 font-bold text-xl">UNPRO.</header>
            <div className="p-6 space-y-5">
              <span className="text-xs uppercase tracking-widest text-blue-800">Aperçu non publié</span>
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-blue-100 text-blue-800 font-bold text-xl">{p.company_name.slice(0,2).toUpperCase()}</div>
              <h2 className="text-2xl font-bold">{p.company_name}</h2>
              {step>=1 && <div className="border-t pt-4"><p className="text-xs text-slate-500">Services et emplacement</p><p className="font-semibold">{p.category.replace(/[-_]/g," ")}</p><p>{p.city}</p></div>}
              {step>=2 && <div className="border-t pt-4">{typeof rating === "number" && rating>0 && rating<=5 && typeof reviews==="number" && reviews>0 ? <p>Évaluation enregistrée : {rating.toFixed(1)}/5 · {reviews} avis</p> : <p>Évaluations à compléter</p>}<p className="text-sm text-slate-500">Logo et réalisations à confirmer</p></div>}
              {step>=3 && <div className="rounded-xl bg-blue-50 p-4"><p className="font-semibold text-blue-900">Clara · Assistante IA UNPRO</p><p className="text-sm">Présentation de vos services aux propriétaires sur UNPRO.</p></div>}
              {step>=4 && <div className="rounded-xl bg-slate-100 p-3 text-center text-sm">Prendre rendez-vous — aperçu uniquement</div>}
            </div>
          </div>
        </section>
        <section><p role="status" className="text-blue-800 font-semibold">{step===4?"Votre aperçu est prêt":"Création de votre aperçu… "+(step+1)+"/5"}</p><progress className="w-full mt-3" max={4} value={step}/>
        {step===4 && <div className="mt-6 space-y-4"><h2 className="text-3xl font-bold">Activez votre présence sur UNPRO IA.</h2><div className="grid grid-cols-2 gap-3"><div className="bg-white rounded-xl p-4"><strong className="text-2xl">50 $</strong><p>par mois</p></div><div className="bg-white rounded-xl p-4"><strong className="text-2xl">500 $</strong><p>par année</p></div></div><div className="bg-blue-800 text-white rounded-2xl p-6"><p className="uppercase text-sm tracking-wide">Tarif fondateur</p><p className="text-5xl font-bold mt-2">350 $</p><p className="mt-2">12 mois · Économisez 150 $ sur le tarif annuel.</p><Link to={activationUrl} className="mt-5 block rounded-xl bg-white text-blue-900 text-center font-bold p-4">Activer mon profil — 350 $ + taxes</Link><ActivationDailyInline lang="fr" className="mt-3 text-white" /><p className="mt-3 text-xs">Avant taxes. Conditions et disponibilité confirmées avant paiement. Rendez-vous non inclus.</p></div></div>}
        </section>
      </div>}
    </div>
  </main>;
}
