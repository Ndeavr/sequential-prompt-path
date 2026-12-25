import { MoneyInput } from "@/components/ui/MoneyInput";
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { ArrowRight, Mic, MicOff, Send, Share2, TrendingUp, Volume2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import UnproLogo from '@/components/brand/UnproLogo';
import { useLanguage } from '@/components/ui/LanguageToggle';
import { GROWTH_SEO } from '@/data/growthSeo';
import { emptyGrowthFacts, growthProjection, growthQuestion, loadGrowthDraft, saveGrowthDraft, validateGrowthFacts, type GrowthFacts } from '@/lib/growthObjective';
import { growthRequest, useGrowthVoice, type SpeechTicket } from '@/hooks/useGrowthVoice';
import '@/styles/growth.css';

const copy = {
  fr: { eyebrow: 'OBJECTIF 2027', title: 'Jusqu’où voulez-vous faire grandir votre entreprise?', subtitle: 'Calculez votre progression en 30 secondes.', placeholder: 'Je fais 700 000 $ et je veux doubler en 2027.', answer: 'Votre réponse', send: 'Envoyer', share: 'Partager', copied: 'Lien copié.', voice: 'Activer l’audio et le micro avec mon consentement', pause: 'Mettre la conversation vocale en pause', consent: 'Le micro s’active avec votre accord et celui de votre navigateur.', listening: 'Je vous écoute…', thinking: 'Clara prépare votre progression…', speaking: 'Clara vous répond', idle: 'Clara · Maude', projection: 'Votre progression 2027', revenue: 'Chiffre d’affaires actuel', target: 'Objectif annuel 2027', averageContract: 'Contrat moyen', conversion: 'Conversion (%)', added: 'Chiffre d’affaires supplémentaire', contracts: 'Contrats supplémentaires', appointments: 'Rendez-vous nécessaires', cadence: 'Rendez-vous par mois', investment: 'Investissement UNPRO', confirm: 'À confirmer selon votre métier, votre territoire et votre capacité.', signup: 'Inscrivez-vous à partir de 350 $ + taxes.', cta: 'Préparer mon profil', plan: 'Calculer mon plan de rendez-vous', terms: 'Présence IA — Lancement : profil et 12 mois sur UNPRO. Paiement unique, sans abonnement automatique. 0 rendez-vous inclus par défaut.', payment: 'Le nombre de rendez-vous inclus, les taxes et le montant total sont affichés avant paiement. L’activation suit uniquement le paiement vérifié.', method: 'Projection sur 12 mois à partir de vos valeurs déclarées. Contrats et rendez-vous arrondis au supérieur. Un objectif n’est pas un volume de rendez-vous inclus.', error: 'Votre réponse est conservée. La conversation est indisponible pour le moment; réessayez ou ajustez vos chiffres ci-dessous.', start: 'Votre point de départ', finish: 'Précisez vos chiffres pour voir votre progression.', metadata: 'Objectif 2027 — Calculez la croissance de votre entreprise | UNPRO', description: 'Calculez vos contrats supplémentaires, vos rendez-vous nécessaires et votre cadence mensuelle avec Clara. Préparez votre profil UNPRO à partir de 350 $ + taxes.' },
  en: { eyebrow: '2027 GOAL', title: 'How far do you want to grow your business?', subtitle: 'Calculate your progression in 30 seconds.', placeholder: 'I make $700,000 and want to double in 2027.', answer: 'Your answer', send: 'Send', share: 'Share', copied: 'Link copied.', voice: 'Enable audio and microphone with my consent', pause: 'Pause voice conversation', consent: 'The microphone starts with your consent and your browser’s permission.', listening: 'I’m listening…', thinking: 'Clara is preparing your progression…', speaking: 'Clara is speaking', idle: 'Clara · Maude', projection: 'Your 2027 progression', revenue: 'Current annual revenue', target: '2027 annual goal', averageContract: 'Average contract', conversion: 'Conversion (%)', added: 'Additional revenue', contracts: 'Additional contracts', appointments: 'Appointments needed', cadence: 'Appointments per month', investment: 'UNPRO investment', confirm: 'To confirm based on your trade, territory and capacity.', signup: 'Sign up from $350 + tax.', cta: 'Prepare my profile', plan: 'Calculate my appointment plan', terms: 'AI Presence — Launch: profile and 12 months on UNPRO. One-time payment, no automatic subscription. 0 appointments included by default.', payment: 'Included appointments, taxes and the total amount are shown before payment. Activation follows verified payment only.', method: 'A 12-month projection based on your declared figures. Contracts and appointments rounded up. A goal is not an included appointment entitlement.', error: 'Your answer is saved. Conversation is unavailable for now; try again or adjust your figures below.', start: 'Your starting point', finish: 'Enter your figures to see your progression.', metadata: '2027 Goal — Calculate your business growth | UNPRO', description: 'Calculate additional contracts, required appointments and your monthly pace with Clara. Prepare your UNPRO profile from $350 + tax.' },
};

export default function PageCroissance() {
  const location = useLocation(); const lang = location.pathname.startsWith('/en/') ? 'en' : 'fr'; const c = copy[lang];
  const { setLang } = useLanguage();
  const [facts, setFacts] = useState<GrowthFacts>(() => loadGrowthDraft() ?? emptyGrowthFacts());
  const [reply, setReply] = useState(() => growthQuestion(facts, lang));
  const [draft, setDraft] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [shareNotice, setShareNotice] = useState('');
  const currentFacts = useRef(facts); currentFacts.current = facts;
  const turn = useRef(0); const controller = useRef<AbortController | null>(null); const interacted = useRef(false);
  const voice = useGrowthVoice(lang, text => { void submit(text); }); const voiceRef = useRef(voice); voiceRef.current = voice;
  const math = growthProjection(facts);
  const money = (v: number) => new Intl.NumberFormat(lang === 'fr' ? 'fr-CA' : 'en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(v);
  const number = (v: number) => new Intl.NumberFormat(lang === 'fr' ? 'fr-CA' : 'en-CA').format(v);
  const route = GROWTH_SEO[lang].path;
  async function submit(message: string) {
    if (!message.trim() || busy) return;
    interacted.current = true; controller.current?.abort(); controller.current = new AbortController(); const version = ++turn.current;
    setBusy(true); setError(''); setDraft(message); voiceRef.current.preparing();
    try {
      const response = await growthRequest('growth-turn', { message, facts: currentFacts.current, lang }, controller.current.signal);
      const data: { facts: unknown; reply: string; audioTicket: SpeechTicket | null } = await response.json();
      if (turn.current !== version) return;
      const next = validateGrowthFacts(data.facts); if (!next || typeof data.reply !== 'string') throw new Error('invalid_response');
      setFacts(next); saveGrowthDraft(next); setReply(data.reply); setDraft(''); setBusy(false);
      await voiceRef.current.speak(data.audioTicket, data.reply);
    } catch { if (turn.current === version) { setError(c.error); setBusy(false); voiceRef.current.fail(); } }
  }
  useEffect(() => {
    let active = true; interacted.current = false;
    const intro = new AbortController();
    const opening = growthQuestion(currentFacts.current, lang); setReply(opening);
    void growthRequest('growth-turn', { intro: true, message: 'intro', facts: currentFacts.current, lang }, intro.signal).then(r => r.json()).then(data => {
      if (!active || interacted.current) return;
      setReply(data.reply); void voiceRef.current.speak(data.audioTicket, data.reply);
    }).catch(() => { if (active && !interacted.current) voiceRef.current.fail(); });
    return () => { active = false; intro.abort(); turn.current++; controller.current?.abort(); };
  }, [lang]);
  function edit(key: keyof GrowthFacts, raw: string) {
    interacted.current = true; turn.current++; controller.current?.abort(); setBusy(false); voiceRef.current.preparing(); voiceRef.current.fail();
    const next = { ...facts, [key]: raw === '' ? null : Number(raw) }; if (!validateGrowthFacts(next)) return;
    setFacts(next); saveGrowthDraft(next); setReply(growthQuestion(next, lang)); setError('');
  }
  async function share() {
    const url = `https://unpro.ca${route}`;
    try { if (navigator.share) await navigator.share({ title: c.metadata, text: c.subtitle, url }); else { await navigator.clipboard.writeText(url); setShareNotice(c.copied); } } catch { /* Cancellation is not success. */ }
  }
  return <div className="growth-page">
    <Helmet><html lang={lang === 'fr' ? 'fr-CA' : 'en-CA'} /><title>{GROWTH_SEO[lang].title}</title><meta name="description" content={GROWTH_SEO[lang].description} /><link rel="canonical" href={`https://unpro.ca${route}`} /><link rel="alternate" hrefLang="fr-CA" href="https://unpro.ca/croissance" /><link rel="alternate" hrefLang="en-CA" href="https://unpro.ca/en/croissance" /><meta property="og:title" content={GROWTH_SEO[lang].title} /><meta property="og:description" content={GROWTH_SEO[lang].description} /><meta property="og:url" content={`https://unpro.ca${route}`} /><meta property="og:type" content="website" /><meta name="twitter:card" content="summary_large_image" /></Helmet>
    <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 sm:px-10">
      <Link to="/" aria-label="UNPRO"><UnproLogo size={130} tone="dark" /></Link>
      <div className="flex items-center gap-1"><Button asChild variant="ghost"><Link to={lang === 'fr' ? '/en/croissance' : '/croissance'}>{lang === 'fr' ? 'EN' : 'FR'}</Link></Button><Button variant="ghost" size="icon" aria-label={c.share} title={c.share} onClick={() => void share()}><Share2 /></Button></div>
    </header>
    <main>
      <section className="mx-auto max-w-4xl px-5 pb-6 pt-4 text-center sm:pt-12">
        <p className="mb-5 text-sm font-medium tracking-widest text-primary">{c.eyebrow}</p>
        <h1 className="growth-title mx-auto max-w-3xl text-4xl leading-tight sm:text-6xl">{c.title}</h1>
        <p className="mt-5 text-lg text-muted-foreground">{c.subtitle}</p>
        <div className="mx-auto mt-8 max-w-xl">
          <Button variant="ghost" className="growth-orb mx-auto" data-state={voice.state} aria-label={voice.enabled ? c.pause : c.voice} title={voice.enabled ? c.pause : c.voice} onClick={() => { interacted.current = true; voice.activate(); }}>{voice.state === 'thinking' ? <Loader2 /> : voice.enabled ? <Mic /> : voice.blocked ? <Volume2 /> : <MicOff />}</Button>
          <p className="mt-3 text-sm text-primary">{c[voice.state]}</p>
          <p aria-live="polite" className="mt-4 min-h-16 text-xl leading-relaxed">{reply}</p>
          {voice.transcript && <p className="my-3 text-muted-foreground" aria-live="polite">{voice.transcript}</p>}
          <form className="mt-4 flex gap-2" onSubmit={e => { e.preventDefault(); void submit(draft); }}>
            <Input aria-label={c.answer} maxLength={2000} value={draft} onChange={e => { interacted.current = true; setDraft(e.target.value); }} placeholder={c.placeholder} className="h-12 min-w-0 bg-card text-base" />
            <Button size="icon" className="h-12 w-12 shrink-0" type="submit" disabled={busy || !draft.trim()} aria-label={c.send}><Send /></Button>
          </form>
          <p className="mt-3 text-sm text-muted-foreground">{c.consent}</p>
          {(error || voice.notice) && <p role="status" className="mt-3 text-sm">{error || voice.notice}</p>}
          {shareNotice && <p role="status">{shareNotice}</p>}
        </div>
      </section>
      <section className="growth-rule mx-auto max-w-6xl px-5 py-9 sm:px-10" aria-label={c.projection}>
        <div className="flex items-center justify-between gap-4"><h2 className="growth-title text-3xl">{c.projection}</h2><TrendingUp className="text-primary" /></div>
        <div className="mt-7 grid grid-cols-2 gap-x-5 gap-y-6 md:grid-cols-4">
          {([['added', math ? money(math.additionalRevenue) : '—'], ['contracts', math ? number(math.contracts) : '—'], ['appointments', math ? number(math.appointments) : '—'], ['cadence', math ? number(math.monthlyAppointments) : '—']] as const).map(([label, value]) => <div className="growth-stat" key={label}><p className="text-3xl font-medium text-primary" data-testid={`growth-${label}`}>{value}</p><p className="mt-2 text-sm text-muted-foreground">{c[label]}</p></div>)}
        </div>
        {!math && <p className="mt-5 text-muted-foreground">{c.finish}</p>}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{(['revenue', 'target', 'averageContract', 'conversion'] as const).map(key => <label key={key} className="min-w-0 text-sm text-muted-foreground">{c[key]}<MoneyInput className="mt-2 h-12 text-base bg-card" aria-label={c[key]} monetary={key !== "conversion"} locale={lang} inputMode="decimal" min={key === 'conversion' ? .01 : 1} max={key === 'conversion' ? 100 : 1e10} value={facts[key] ?? ''} onAmount={raw => edit(key, raw)} /></label>)}</div>
        <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{c.method}</p>
      </section>
      <section className="growth-rule mx-auto max-w-6xl px-5 py-10 sm:px-10">
        <p className="text-sm font-medium uppercase tracking-wider text-primary">{c.investment}</p><p className="mt-3 text-lg">{c.confirm}</p>
        <h2 className="growth-title mt-7 text-3xl">{c.signup}</h2>
        <p className="mt-4 max-w-2xl text-muted-foreground">{c.terms}</p>
        <div className="mt-6 flex flex-wrap gap-3"><Button asChild size="lg"><Link to={`/entrepreneurs/profil?from=croissance&lang=${lang}`} onClick={() => { setLang(lang); saveGrowthDraft(facts); }}>{c.cta}<ArrowRight /></Link></Button><Button asChild variant="outline" size="lg"><Link to={`/entrepreneur/devis-personnalise?from=croissance&lang=${lang}`} onClick={() => { setLang(lang); saveGrowthDraft(facts); }}>{c.plan}<ArrowRight /></Link></Button></div>
        <p className="mt-5 max-w-2xl text-sm text-muted-foreground">{c.payment}</p>
      </section>
    </main>
    <footer className="growth-rule mx-auto flex max-w-6xl items-center justify-between px-5 py-6 text-sm text-muted-foreground sm:px-10"><Link to="/">UNPRO</Link><span>2027 · Québec</span></footer>
  </div>;
}
