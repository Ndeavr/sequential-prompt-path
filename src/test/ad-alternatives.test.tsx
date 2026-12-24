import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import AdCostCalculator from '@/features/adAlternatives/AdCostCalculator';
import { buildClaraCostSummary, computeAcquisitionCost, formatCad, parseAmount, parseCount } from '@/features/adAlternatives/costCalculator';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import PageAdAlternative from '@/pages/alternatives/PageAdAlternative';
import { AD_ALTERNATIVES, AD_ALTERNATIVES_SIGNATURE, relatedAdAlternatives } from '@/data/adAlternatives';
import { adAlternativeHreflang, renderAdAlternativeSnapshot } from '@/lib/adAlternativesSeo';

const consent = vi.hoisted(() => ({ analytics: true }));
vi.mock('@/lib/cookieConsent', () => ({ hasConsent: () => consent.analytics }));
vi.mock('@/components/home-light/ClaraConversationBox', () => ({
  default: ({ forcedAudience, initialComposerText }: { forcedAudience?: string; initialComposerText?: string }) => <div data-testid="clara-stub" data-audience={forcedAudience}>{initialComposerText}</div>,
}));
vi.mock('@/components/ui/LanguageToggle', () => ({ useLanguage: () => ({ lang: 'fr', setLang: vi.fn() }) }));
vi.mock('@/components/brand/UnproLogo', () => ({ default: () => <span>UNPRO</span> }));

const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');
const example = { adSpend: 3000, fees: 750, hours: 10, hourlyRate: 50, other: 750, appointments: 10, clients: 4 };

describe('acquisition cost rule', () => {
  it('adds ad spend, fees, sales hours × hourly cost and other costs: 3000 + 750 + 10 × 50 + 750 = 5000', () => {
    const r = computeAcquisitionCost(example);
    expect(r.salesTime).toBe(500);
    expect(r.total).toBe(5000);
  });
  it('divides by appointments held and by new clients separately: 10 → 500, 4 → 1250', () => {
    const r = computeAcquisitionCost(example);
    expect(r.costPerAppointment).toBe(500);
    expect(r.costPerClient).toBe(1250);
  });
  it('never divides by zero', () => {
    const r = computeAcquisitionCost({ ...example, appointments: 0, clients: 0 });
    expect(r.total).toBe(5000);
    expect(r.costPerAppointment).toBeNull();
    expect(r.costPerClient).toBeNull();
  });
  it('reads local decimals and refuses negatives and non-numbers', () => {
    expect(parseAmount('3 000,50', 'fr')).toEqual({ ok: true, value: 3000.5 });
    expect(parseAmount('3\u00a0000,50 $', 'fr')).toEqual({ ok: true, value: 3000.5 });
    expect(parseAmount('12.5', 'fr')).toEqual({ ok: true, value: 12.5 });
    expect(parseAmount('$3,000.50', 'en')).toEqual({ ok: true, value: 3000.5 });
    expect(parseAmount('3,000', 'en')).toEqual({ ok: true, value: 3000 });
    expect(parseAmount('12,5', 'en')).toEqual({ ok: true, value: 12.5 });
    expect(parseAmount('', 'fr')).toEqual({ ok: true, value: 0 });
    expect(parseAmount('-50', 'fr')).toEqual({ ok: false, reason: 'negative' });
    expect(parseAmount('abc', 'en')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseAmount('1,2,3', 'fr')).toEqual({ ok: false, reason: 'invalid' });
  });
  it('requires whole numbers for appointments and clients', () => {
    expect(parseCount('10', 'fr')).toEqual({ ok: true, value: 10 });
    expect(parseCount('2,5', 'fr')).toEqual({ ok: false, reason: 'integer' });
    expect(parseCount('-1', 'en')).toEqual({ ok: false, reason: 'negative' });
  });
  it('formats CAD with spaces in French and commas in English', () => {
    expect(plain(formatCad(5000, 'fr'))).toBe('5 000 $');
    expect(plain(formatCad(1250.5, 'fr'))).toBe('1 250,50 $');
    expect(formatCad(5000, 'en')).toBe('$5,000');
  });
  it('writes the Clara summary in the right language with the figures', () => {
    const fr = plain(buildClaraCostSummary(example, 'google-ads', 'month', 'fr'));
    expect(fr).toContain('Je suis entrepreneur');
    expect(fr).toContain('Total : 5 000 $');
    expect(fr).toContain('Rendez-vous tenus : 10 → 500 $ par rendez-vous');
    expect(fr).toContain('Nouveaux clients : 4 → 1 250 $ par client');
    const en = buildClaraCostSummary(example, 'meta-ads', 'month', 'en');
    expect(en).toContain('I’m a contractor');
    expect(en).toContain('Total: $5,000');
    expect(en).toContain('Appointments held: 10 → $500 per appointment');
    expect(en).toContain('New clients: 4 → $1,250 per client');
  });
});

describe('calculator on the page', () => {
  beforeEach(() => { consent.analytics = true; (window as Window & { dataLayer?: unknown[] }).dataLayer = []; });
  const fill = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const fillExample = (fr: boolean) => {
    fill(fr ? 'Dépenses publicitaires' : 'Ad spend', fr ? '3 000' : '3,000');
    fill(fr ? /Honoraires/ : /Fees/, '750'); fill(fr ? 'Heures commerciales' : 'Sales hours', '10');
    fill(fr ? 'Coût horaire' : 'Hourly cost', '50'); fill(fr ? 'Autres frais' : 'Other costs', '750');
    fill(fr ? 'Rendez-vous tenus' : 'Appointments held', '10'); fill(fr ? 'Nouveaux clients' : 'New clients', '4');
  };

  it('shows total, cost per appointment and per client, hands the summary to Clara only on click, and measures without amounts', () => {
    const onClara = vi.fn();
    render(<AdCostCalculator lang="fr" channel="google-ads" onClaraDraft={onClara} />);
    const cta = screen.getByRole('button', { name: 'Envoyer ce résumé à Clara' });
    expect(cta).toBeDisabled();
    fillExample(true);
    expect(plain(screen.getByTestId('ad-cost-total').textContent ?? '')).toBe('5 000 $');
    expect(plain(screen.getByTestId('ad-cost-appointment').textContent ?? '')).toBe('500 $');
    expect(plain(screen.getByTestId('ad-cost-client').textContent ?? '')).toBe('1 250 $');
    expect(onClara).not.toHaveBeenCalled();
    fireEvent.click(cta);
    expect(onClara).toHaveBeenCalledTimes(1);
    expect(plain(onClara.mock.calls[0][0])).toContain('Total : 5 000 $');
    const events = (window as Window & { dataLayer?: unknown[] }).dataLayer;
    expect(events).toEqual([
      { event: 'ad_cost_calculated', channel: 'google-ads', lang: 'fr' },
      { event: 'ad_cost_clara_click', channel: 'google-ads', lang: 'fr' },
    ]);
    expect(JSON.stringify(events)).not.toMatch(/\d{3}/);
  });

  it('sends nothing to measurement without consent', () => {
    consent.analytics = false;
    render(<AdCostCalculator lang="en" channel="meta-ads" onClaraDraft={vi.fn()} />);
    fillExample(false);
    expect(screen.getByTestId('ad-cost-total').textContent).toBe('$5,000');
    fireEvent.click(screen.getByRole('button', { name: 'Send this summary to Clara' }));
    expect((window as Window & { dataLayer?: unknown[] }).dataLayer).toEqual([]);
  });

  it('protects zero, negatives and non-integers, then resets', () => {
    render(<AdCostCalculator lang="fr" channel="meta-ads" onClaraDraft={vi.fn()} />);
    fill('Dépenses publicitaires', '1 000');
    expect(screen.getByTestId('ad-cost-appointment').textContent).toBe('Inscrivez au moins 1 rendez-vous tenu.');
    expect(screen.getByTestId('ad-cost-client').textContent).toBe('Inscrivez au moins 1 nouveau client.');
    fill('Rendez-vous tenus', '0');
    expect(screen.getByTestId('ad-cost-appointment').textContent).toBe('Inscrivez au moins 1 rendez-vous tenu.');
    fill('Autres frais', '-20');
    expect(screen.getByText('Le montant ne peut pas être négatif.')).toBeInTheDocument();
    expect(screen.queryByTestId('ad-cost-total')).toBeNull();
    expect(screen.getByRole('button', { name: 'Envoyer ce résumé à Clara' })).toBeDisabled();
    fill('Autres frais', ''); fill('Nouveaux clients', '1,5');
    expect(screen.getByText('Inscrivez un nombre entier.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser' }));
    expect(screen.getByLabelText('Dépenses publicitaires')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Envoyer ce résumé à Clara' })).toBeDisabled();
  });
});

describe('channel wording of the calculator', () => {
  beforeEach(() => { consent.analytics = true; (window as Window & { dataLayer?: unknown[] }).dataLayer = []; });
  it('names each cost line for the channel and warns against counting it twice', () => {
    render(<AdCostCalculator lang="fr" channel="sales-rep" onClaraDraft={vi.fn()} />);
    expect(screen.getByLabelText('Salaire et commissions')).toBeInTheDocument();
    expect(screen.getByLabelText('Vos heures à vous')).toBeInTheDocument();
    expect(screen.getByText(/Pas les heures du représentant/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Dépenses publicitaires')).toBeNull();
  });
  it('hands Clara the lead-buying figures with the channel’s own labels: 1350 + 150 + 20 × 55 + 100 = 2700, 9 → 300, 2 → 1350', () => {
    const onClara = vi.fn();
    render(<AdCostCalculator lang="en" channel="lead-buying" onClaraDraft={onClara} />);
    const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fill('Leads purchased', '1,350'); fill('Subscriptions and membership fees', '150'); fill('Sales time', '20');
    fill('Hourly cost', '55'); fill('Other costs', '100'); fill('Appointments held', '9'); fill('New clients', '2');
    expect(screen.getByTestId('ad-cost-total').textContent).toContain('$2,700');
    expect(screen.getByTestId('ad-cost-appointment').textContent).toBe('$300');
    expect(screen.getByTestId('ad-cost-client').textContent).toBe('$1,350');
    fireEvent.click(screen.getByRole('button', { name: 'Send this summary to Clara' }));
    const draft = onClara.mock.calls[0][0] as string;
    expect(draft).toContain('I’m a contractor. Here is my acquisition cost with bought leads over 1 month');
    expect(draft).toContain('- Leads purchased: $1,350');
    expect(draft).toContain('- Subscriptions and membership fees: $150');
    expect(draft).not.toContain('Ad spend');
    const events = (window as Window & { dataLayer?: unknown[] }).dataLayer;
    expect(events).toEqual([
      { event: 'ad_cost_calculated', channel: 'lead-buying', lang: 'en' },
      { event: 'ad_cost_clara_click', channel: 'lead-buying', lang: 'en' },
    ]);
  });
  it('writes the agency and sales-rep summaries in French with their own lines', () => {
    const agency = plain(buildClaraCostSummary({ adSpend: 4500, fees: 3600, hours: 30, hourlyRate: 60, other: 600, appointments: 21, clients: 6 }, 'agency', 'quarter', 'fr'));
    expect(agency).toContain('avec une agence marketing sur 3 mois');
    expect(agency).toContain('- Honoraires de l’agence : 3 600 $');
    expect(agency).toContain('Total : 10 500 $');
    expect(agency).toContain('Nouveaux clients : 6 → 1 750 $ par client');
    const rep = plain(buildClaraCostSummary({ adSpend: 5200, fees: 1100, hours: 12, hourlyRate: 75, other: 300, appointments: 25, clients: 6 }, 'sales-rep', 'month', 'fr'));
    expect(rep).toContain('- Vos heures à vous : 12 h × 75 $ = 900 $');
    expect(rep).toContain('Rendez-vous tenus : 25 → 300 $ par rendez-vous');
  });
});

const ROUTES = [
  '/alternatives/achat-de-leads', '/alternatives/agence-marketing', '/alternatives/google-ads', '/alternatives/meta-ads', '/alternatives/representant-commercial',
  '/en/alternatives/buying-leads', '/en/alternatives/google-ads', '/en/alternatives/marketing-agency', '/en/alternatives/meta-ads', '/en/alternatives/sales-rep',
];

describe('the ten guides', () => {
  it('have unique titles, descriptions and addresses, reciprocal language links and links to the four other topics', () => {
    expect(AD_ALTERNATIVES.map(p => p.path).sort()).toEqual(ROUTES);
    for (const key of ['title', 'description', 'h1', 'answer', 'faqTitle'] as const) expect(new Set(AD_ALTERNATIVES.map(p => p[key])).size).toBe(10);
    expect(new Set(AD_ALTERNATIVES.map(p => p.example.h2)).size).toBe(10);
    for (const page of AD_ALTERNATIVES) {
      const other = AD_ALTERNATIVES.find(p => p.path === page.alternate)!;
      expect(other.alternate).toBe(page.path);
      expect(other.channel).toBe(page.channel);
      expect(other.lang).not.toBe(page.lang);
      expect(adAlternativeHreflang(page)).toEqual(adAlternativeHreflang(other));
      const related = relatedAdAlternatives(page);
      expect(related).toHaveLength(4);
      expect(related.every(r => r.lang === page.lang && r.channel !== page.channel)).toBe(true);
      expect(page.title.length).toBeLessThanOrEqual(70);
      expect(page.description.length).toBeLessThanOrEqual(165);
    }
  });
  it('give the six new guides a top action whose draft names the topic in the guide’s language and holds no figure', () => {
    const fresh = AD_ALTERNATIVES.filter(p => !['google-ads', 'meta-ads'].includes(p.channel));
    expect(fresh).toHaveLength(6);
    for (const page of fresh) {
      expect(page.cta!.draft).toMatch(page.lang === 'fr' ? /^Je suis entrepreneur en rénovation/ : /^I’m a renovation contractor/);
      expect(page.cta!.draft).not.toMatch(/\d/);
    }
    expect(new Set(fresh.map(p => p.cta!.draft)).size).toBe(6);
  });
  it('keep each worked example consistent with the calculator rule', () => {
    const cases: Record<string, [Parameters<typeof computeAcquisitionCost>[0], number, number, number]> = {
      agency: [{ adSpend: 4500, fees: 3600, hours: 30, hourlyRate: 60, other: 600, appointments: 21, clients: 6 }, 10500, 500, 1750],
      'lead-buying': [{ adSpend: 1350, fees: 150, hours: 20, hourlyRate: 55, other: 100, appointments: 9, clients: 2 }, 2700, 300, 1350],
      'sales-rep': [{ adSpend: 5200, fees: 1100, hours: 12, hourlyRate: 75, other: 300, appointments: 25, clients: 6 }, 7500, 300, 1250],
    };
    for (const page of AD_ALTERNATIVES) {
      const expected = cases[page.channel];
      if (!expected) continue;
      const [inputs, total, perAppointment, perClient] = expected, r = computeAcquisitionCost(inputs);
      expect([r.total, r.costPerAppointment, r.costPerClient]).toEqual([total, perAppointment, perClient]);
      const shown = plain(page.example.rows.map(row => row[1]).join(' | '));
      for (const value of [total, perAppointment, perClient]) expect(shown).toContain(plain(formatCad(value, page.lang)));
    }
  });
  it('are pre-rendered with their own head, the article, the FAQ and the signature', () => {
    const index = '<html lang="fr"><head><title>UNPRO</title><meta name="description" content="x" data-static-head /><link rel="canonical" href="https://unpro.ca/" data-static-head /></head><body><div id="root"></div></body></html>';
    for (const page of AD_ALTERNATIVES) {
      const html = renderAdAlternativeSnapshot(index, page);
      expect(html.match(/rel="canonical"/g)).toHaveLength(1);
      expect(html).toContain(`<link rel="canonical" href="https://unpro.ca${page.path}" />`);
      expect(html).toContain(`hreflang="${page.lang === 'fr' ? 'en' : 'fr'}-CA" href="https://unpro.ca${page.alternate}"`);
      expect(html.match(/name="description"/g)).toHaveLength(1);
      expect(html).toContain(`<html lang="${page.lang}-CA">`);
      expect(html).toContain('"@type":"Article"');
      expect(html).toContain('"@type":"BreadcrumbList"');
      expect(html).toContain(AD_ALTERNATIVES_SIGNATURE[page.lang]);
      for (const other of relatedAdAlternatives(page)) expect(html).toContain(`href="${other.path}"`);
      expect(html).toContain('href="/entrepreneurs"');
      for (const item of page.faq) expect(html).toContain(item.q.replace(/&/g, '&amp;'));
      expect(html).not.toMatch(/garanti|guarantee/i);
    }
  });
});

describe('guide page', () => {
  beforeEach(() => { consent.analytics = true; (window as Window & { dataLayer?: unknown[] }).dataLayer = []; });
  it('opens Clara in contractor mode with the topic draft only when the top action is clicked', async () => {
    render(<HelmetProvider><MemoryRouter initialEntries={['/en/alternatives/buying-leads']}><PageAdAlternative /></MemoryRouter></HelmetProvider>);
    expect(screen.getByRole('heading', { level: 1, name: 'How to get renovation jobs without buying leads' })).toBeInTheDocument();
    expect(screen.queryByTestId('clara-stub')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'I need jobs now' }));
    const clara = await screen.findByTestId('clara-stub');
    expect(clara).toHaveAttribute('data-audience', 'contractor');
    expect(clara.textContent).toBe('I’m a renovation contractor and I’m looking for jobs now, without buying shared leads. How can UNPRO help?');
    expect((window as Window & { dataLayer?: unknown[] }).dataLayer).toEqual([{ event: 'ad_guide_clara_click', channel: 'lead-buying', lang: 'en' }]);
  });
  it('leaves the Google Ads guide without the new top action', () => {
    render(<HelmetProvider><MemoryRouter initialEntries={['/alternatives/google-ads']}><PageAdAlternative /></MemoryRouter></HelmetProvider>);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Alternative à Google Ads');
    expect(screen.queryByRole('button', { name: /maintenant/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Trouver des contrats sans acheter de leads' })).toHaveAttribute('href', '/alternatives/achat-de-leads');
  });
});
