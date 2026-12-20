import { useEffect, useId, useRef, useState } from 'react';
import { MessageCircle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { hasConsent } from '@/lib/cookieConsent';
import {
  buildClaraCostSummary, computeAcquisitionCost, formatCad, parseAmount, parseCount, periodLabel,
  type CalcChannel, type CalcLang, type CalcPeriod, type Parsed,
} from './costCalculator';

type Field = 'adSpend' | 'fees' | 'hours' | 'hourlyRate' | 'other' | 'appointments' | 'clients';
const FIELDS: Field[] = ['adSpend', 'fees', 'hours', 'hourlyRate', 'other', 'appointments', 'clients'];
const COUNTS: Field[] = ['appointments', 'clients'];
const EMPTY: Record<Field, string> = { adSpend: '', fees: '', hours: '', hourlyRate: '', other: '', appointments: '', clients: '' };
const PERIODS: CalcPeriod[] = ['month', 'quarter', 'year'];

const COPY = {
  fr: {
    title: 'Calculez votre coût réel par rendez-vous et par client',
    intro: 'Inscrivez vos chiffres pour une même période. Rien n’est enregistré ni envoyé : le calcul se fait sur votre appareil.',
    period: 'Période couverte par tous les chiffres',
    labels: {
      adSpend: 'Dépenses publicitaires', fees: 'Honoraires (agence, pigiste)', hours: 'Heures commerciales',
      hourlyRate: 'Coût horaire', other: 'Autres frais', appointments: 'Rendez-vous tenus', clients: 'Nouveaux clients',
    },
    hints: {
      adSpend: 'Le montant payé à la plateforme.', fees: 'Gestion, création, rédaction.',
      hours: 'Appels, rappels, déplacements, soumissions.', hourlyRate: 'Ce que vaut une heure de votre temps.',
      other: 'Outils, photos, vidéos. N’inscrivez pas un montant déjà compté plus haut.',
      appointments: 'Les visites qui ont vraiment eu lieu.', clients: 'Les contrats signés, comptés à part.',
    },
    errors: { invalid: 'Inscrivez un nombre, par exemple 1 250,50.', negative: 'Le montant ne peut pas être négatif.', integer: 'Inscrivez un nombre entier.' },
    results: 'Vos résultats', total: 'Coût total', perAppointment: 'Coût par rendez-vous tenu', perClient: 'Coût par nouveau client',
    salesTime: 'dont temps commercial', needAppointments: 'Inscrivez au moins 1 rendez-vous tenu.', needClients: 'Inscrivez au moins 1 nouveau client.',
    fix: 'Corrigez les champs indiqués pour voir le calcul.', reset: 'Réinitialiser',
    clara: 'Envoyer ce résumé à Clara', claraHint: 'Clara reçoit vos chiffres comme brouillon. Vous le relisez, puis vous décidez de l’envoyer.',
    claraNeed: 'Inscrivez d’abord vos coûts pour préparer le résumé.',
  },
  en: {
    title: 'Work out your true cost per appointment and per client',
    intro: 'Enter your figures for one period. Nothing is saved or sent: the math happens on your device.',
    period: 'Period covered by every figure',
    labels: {
      adSpend: 'Ad spend', fees: 'Fees (agency, freelancer)', hours: 'Sales hours',
      hourlyRate: 'Hourly cost', other: 'Other costs', appointments: 'Appointments held', clients: 'New clients',
    },
    hints: {
      adSpend: 'What you paid the platform.', fees: 'Management, creative, copywriting.',
      hours: 'Calls, callbacks, driving, quotes.', hourlyRate: 'What an hour of your time is worth.',
      other: 'Tools, photos, video. Leave out anything already counted above.',
      appointments: 'Visits that actually took place.', clients: 'Signed jobs, counted separately.',
    },
    errors: { invalid: 'Enter a number, for example 1,250.50.', negative: 'The amount can’t be negative.', integer: 'Enter a whole number.' },
    results: 'Your results', total: 'Total cost', perAppointment: 'Cost per appointment held', perClient: 'Cost per new client',
    salesTime: 'including sales time', needAppointments: 'Enter at least 1 appointment held.', needClients: 'Enter at least 1 new client.',
    fix: 'Fix the highlighted fields to see the result.', reset: 'Reset',
    clara: 'Send this summary to Clara', claraHint: 'Clara gets your figures as a draft. You read it over, then decide whether to send it.',
    claraNeed: 'Enter your costs first to prepare the summary.',
  },
} as const;

interface Props { lang: CalcLang; channel: CalcChannel; onClaraDraft: (summary: string) => void }

/** Consent-gated measurement: the event name, the channel and the language only. Never an amount. */
function track(event: 'ad_cost_calculated' | 'ad_cost_clara_click', channel: CalcChannel, lang: CalcLang) {
  try {
    if (!hasConsent('analytics')) return;
    const target = window as Window & { dataLayer?: unknown[] };
    (target.dataLayer ??= []).push({ event, channel, lang });
  } catch { /* measurement never blocks the calculator */ }
}

export default function AdCostCalculator({ lang, channel, onClaraDraft }: Props) {
  const c = COPY[lang], id = useId();
  const [values, setValues] = useState(EMPTY);
  const [period, setPeriod] = useState<CalcPeriod>('month');
  const calculated = useRef(false);

  const parsed = Object.fromEntries(FIELDS.map(field => [field, (COUNTS.includes(field) ? parseCount : parseAmount)(values[field], lang)])) as Record<Field, Parsed>;
  const valid = FIELDS.every(field => parsed[field].ok);
  const num = (field: Field) => { const p = parsed[field]; return p.ok ? p.value : 0; };
  const inputs = { adSpend: num('adSpend'), fees: num('fees'), hours: num('hours'), hourlyRate: num('hourlyRate'), other: num('other'), appointments: num('appointments'), clients: num('clients') };
  const result = computeAcquisitionCost(inputs);
  const ready = valid && result.total > 0;
  const measured = ready && result.costPerAppointment !== null;

  useEffect(() => {
    if (!measured || calculated.current) return;
    calculated.current = true; track('ad_cost_calculated', channel, lang);
  }, [measured, channel, lang]);

  const money = (value: number | null, missing: string) => value === null
    ? <span className="text-base font-medium text-muted-foreground">{missing}</span>
    : <span className="text-2xl font-semibold tabular-nums">{formatCad(value, lang)}</span>;

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-3xl border border-border bg-card p-5 text-card-foreground sm:p-8">
      <h2 id={`${id}-title`} className="text-2xl font-semibold">{c.title}</h2>
      <p className="mt-2 text-base text-muted-foreground">{c.intro}</p>
      <form className="mt-6" noValidate onSubmit={event => event.preventDefault()}>
        <fieldset>
          <legend className="text-sm font-medium">{c.period}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {PERIODS.map(option => (
              <Button key={option} type="button" variant={period === option ? 'default' : 'outline'} aria-pressed={period === option} className="min-h-11" onClick={() => setPeriod(option)}>
                {periodLabel(option, lang)}
              </Button>
            ))}
          </div>
        </fieldset>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {FIELDS.map(field => {
            const p = parsed[field], fieldId = `${id}-${field}`, error = p.ok === false ? c.errors[p.reason] : null;
            return (
              <div key={field}>
                <Label htmlFor={fieldId} className="text-sm font-medium">{c.labels[field]}</Label>
                <Input
                  id={fieldId} name={field} type="text" autoComplete="off" className="mt-1 h-12 text-base"
                  inputMode={COUNTS.includes(field) ? 'numeric' : 'decimal'} placeholder="0"
                  value={values[field]} onChange={event => setValues(prev => ({ ...prev, [field]: event.target.value }))}
                  aria-invalid={error ? true : undefined} aria-describedby={`${fieldId}-help`}
                />
                <p id={`${fieldId}-help`} className={`mt-1 text-sm ${error ? 'font-medium text-destructive' : 'text-muted-foreground'}`} role={error ? 'alert' : undefined}>
                  {error ?? c.hints[field]}
                </p>
              </div>
            );
          })}
        </div>
        <div className="mt-6 rounded-2xl border border-border bg-background p-5" role="status" aria-live="polite">
          <h3 className="text-sm font-medium uppercase tracking-wider text-primary">{c.results} · {periodLabel(period, lang)}</h3>
          {valid ? (
            <dl className="mt-4 grid gap-4 sm:grid-cols-3">
              <div><dt className="text-sm text-muted-foreground">{c.total}</dt><dd data-testid="ad-cost-total">{money(result.total, '')}</dd>{result.salesTime > 0 && <dd className="text-sm text-muted-foreground">{c.salesTime} : {formatCad(result.salesTime, lang)}</dd>}</div>
              <div><dt className="text-sm text-muted-foreground">{c.perAppointment}</dt><dd data-testid="ad-cost-appointment">{money(result.costPerAppointment, c.needAppointments)}</dd></div>
              <div><dt className="text-sm text-muted-foreground">{c.perClient}</dt><dd data-testid="ad-cost-client">{money(result.costPerClient, c.needClients)}</dd></div>
            </dl>
          ) : <p className="mt-3 text-base font-medium text-destructive">{c.fix}</p>}
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="button" size="lg" className="h-auto min-h-12 whitespace-normal" disabled={!ready} aria-describedby={`${id}-clara`}
            onClick={() => { track('ad_cost_clara_click', channel, lang); onClaraDraft(buildClaraCostSummary(inputs, channel, period, lang)); }}
          >
            <MessageCircle className="mr-2 h-5 w-5" aria-hidden="true" />{c.clara}
          </Button>
          <Button type="button" variant="outline" className="min-h-12" onClick={() => { setValues(EMPTY); setPeriod('month'); }}>
            <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />{c.reset}
          </Button>
        </div>
        <p id={`${id}-clara`} className="mt-3 text-sm text-muted-foreground">{ready ? c.claraHint : c.claraNeed}</p>
      </form>
    </section>
  );
}
