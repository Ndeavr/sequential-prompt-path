import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Building2, Loader2, MapPin, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { BRAND } from "@/config/branding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { profileRevealHeadline, REVEAL_SERVICES, type RevealScope } from "./profileRevealCampaignModel";


interface Props {
  variant: string | null;
  name: string;
  onNameChange: (value: string) => void;
  scope: RevealScope;
  onScopeChange: (value: RevealScope) => void;
  onSubmit: () => void;
  busy: boolean;
  error: string | null;
  result: { name: string | null; matched: boolean; trade: string | null; city: string | null } | null;
  onClaim: () => void;
  onRestart: () => void;
  claiming: boolean;
  claimError: string | null;
}

export function ProfileRevealCampaign(props: Props) {
  const { variant, name, scope, busy, result, onScopeChange } = props;
  const specialty = scope.service === "Autre spécialité" ? scope.other.trim() : scope.service;
  const ready = name.trim().length >= 2 && specialty.length >= 2 && scope.city.trim().length >= 2;
  const [progress, setProgress] = useState(0);
  const submitting = useRef(false);
  const resultRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!busy) { submitting.current = false; return; }
    setProgress(0);
    const timer = window.setInterval(() => setProgress(value => Math.min(value + 1, 2)), 1800);
    return () => window.clearInterval(timer);
  }, [busy]);
  const hasResult = Boolean(result);
  useEffect(() => { if (hasResult) resultRef.current?.focus(); }, [hasResult]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy || submitting.current) return;
    submitting.current = true;
    props.onSubmit();
  }

  return (
    <div className="audit-gold min-h-[100dvh] bg-[#101827] text-white">
      <header className="mx-auto flex max-w-5xl items-center px-5 py-6 sm:px-8">
        <img src={BRAND.logoWordmarkOnDark} alt="UNPRO" width={1920} height={501} className="h-8 w-auto" />
      </header>
      <main className="mx-auto grid max-w-5xl gap-8 px-5 pb-10 pt-3 md:grid-cols-[1fr_420px] md:items-center md:gap-14 md:px-8 md:pt-14">
        <section className="max-w-xl">
          <h1 className="text-balance text-[clamp(2.1rem,5.4vw,4rem)] font-bold leading-[1.08] tracking-tight">
            {profileRevealHeadline(variant)}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300 sm:text-lg">
            Découvrez votre entreprise sous un autre angle. Vous pourriez être surpris.
          </p>
        </section>
        <section aria-label="Découvrir mon profil UNPRO" className="rounded-[28px] border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:p-7">
          {result ? (
            <div className="space-y-5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800"><Building2 aria-hidden="true" /></div>
              <div>
                <p className="text-sm font-medium text-slate-600">Aperçu UNPRO</p>
                <h2 ref={resultRef} tabIndex={-1} className="mt-1 break-words text-2xl font-bold outline-none">{result.name || name}</h2>
                <p className="mt-2 flex items-center gap-2 break-words text-sm text-slate-600"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /> {specialty} · {scope.city}</p>
              </div>
              {result.matched && (result.trade || result.city) && (
                <dl className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
                  {result.trade && <div><dt className="text-slate-600">Spécialité connue</dt><dd className="font-semibold">{result.trade}</dd></div>}
                  {result.city && <div><dt className="text-slate-600">Ville de l’entreprise</dt><dd className="font-semibold">{result.city}</dd></div>}
                </dl>
              )}
              <p className="text-sm leading-relaxed text-slate-700" role="status">
                {result.matched ? "Nous avons retrouvé des informations sur cette entreprise dans UNPRO. Est-ce bien la vôtre?" : "Nous n’avons pas retrouvé de fiche correspondante dans UNPRO. Vous pouvez compléter votre profil."}
              </p>
              <Button type="button" disabled={props.claiming} onClick={props.onClaim} className="h-14 w-full rounded-2xl bg-[#e6b94f] text-base font-bold text-slate-950 hover:bg-[#f0c767]">
                {props.claiming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null} Réclamer mon profil <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Button>
              {props.claimError && <p role="alert" className="text-sm text-red-700">{props.claimError}</p>}
              <button type="button" onClick={props.onRestart} disabled={props.claiming} className="w-full text-sm font-medium text-slate-600 underline underline-offset-4">Chercher une autre entreprise</button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
              <h2 className="text-xl font-bold tracking-tight">Révélez votre profil</h2>
              <div className="space-y-1.5">
                <label htmlFor="reveal-company" className="text-sm font-semibold">Nom de votre entreprise</label>
                <Input id="reveal-company" autoComplete="organization" required minLength={2} maxLength={120} value={name} disabled={busy} onChange={event => props.onNameChange(event.target.value)} placeholder="Votre entreprise" className="h-12 rounded-xl border-slate-300 bg-white text-base text-slate-900" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reveal-service" className="text-sm font-semibold">Votre spécialité principale</label>
                <select id="reveal-service" required value={scope.service} disabled={busy} onChange={event => onScopeChange({ ...scope, service: event.target.value, other: "" })} className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600">
                  <option value="">Choisissez votre spécialité</option>
                  {REVEAL_SERVICES.map(service => <option value={service} key={service}>{service}</option>)}
                </select>
              </div>
              {scope.service === "Autre spécialité" && <div className="space-y-1.5"><label htmlFor="reveal-other" className="text-sm font-semibold">Précisez votre spécialité</label><Input id="reveal-other" value={scope.other} required minLength={2} maxLength={100} disabled={busy} onChange={event => onScopeChange({ ...scope, other: event.target.value })} className="h-12 rounded-xl border-slate-300 bg-white text-base text-slate-900" /></div>}
              <div className="space-y-1.5">
                <label htmlFor="reveal-city" className="text-sm font-semibold">Votre marché principal</label>
                <Input id="reveal-city" autoComplete="address-level2" value={scope.city} required minLength={2} maxLength={100} disabled={busy} onChange={event => onScopeChange({ ...scope, city: event.target.value })} placeholder="Ville" className="h-12 rounded-xl border-slate-300 bg-white text-base text-slate-900" />
              </div>
              <Button type="submit" disabled={!ready || busy} className="h-14 w-full rounded-2xl bg-[#e6b94f] text-base font-bold text-slate-950 hover:bg-[#f0c767]">
                {busy ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" /> : <Search aria-hidden="true" className="mr-2 h-4 w-4" />} {busy ? "Recherche en cours…" : "Révéler mon profil"}
              </Button>
              {busy && <p role="status" aria-live="polite" className="text-center text-sm text-slate-600">{["Recherche de votre entreprise…", "Analyse en cours…", "Préparation de votre aperçu…"][progress]}</p>}
              {props.error && <p role="alert" className="text-sm text-red-700">{props.error}</p>}
              <p className="text-center text-xs text-slate-600">Aperçu gratuit. Sans engagement.</p>
            </form>
          )}
        </section>
      </main>
      <footer className="mx-auto max-w-5xl px-5 pb-8 text-xs text-slate-400 md:px-8"><Link to="/confidentialite" className="underline underline-offset-4">Confidentialité</Link></footer>
    </div>
  );
}
