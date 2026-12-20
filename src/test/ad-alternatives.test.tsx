import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import AdCostCalculator from '@/features/adAlternatives/AdCostCalculator';
import { buildClaraCostSummary, computeAcquisitionCost, formatCad, parseAmount, parseCount } from '@/features/adAlternatives/costCalculator';
import { AD_ALTERNATIVES, AD_ALTERNATIVES_SIGNATURE } from '@/data/adAlternatives';
import { adAlternativeHreflang, renderAdAlternativeSnapshot } from '@/lib/adAlternativesSeo';

const consent = vi.hoisted(() => ({ analytics: true }));
vi.mock('@/lib/cookieConsent', () => ({ hasConsent: () => consent.analytics }));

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

describe('the four guides', () => {
  it('have unique titles, descriptions and addresses, with reciprocal language links', () => {
    expect(AD_ALTERNATIVES.map(p => p.path).sort()).toEqual(['/alternatives/google-ads', '/alternatives/meta-ads', '/en/alternatives/google-ads', '/en/alternatives/meta-ads']);
    for (const key of ['title', 'description', 'h1', 'answer'] as const) expect(new Set(AD_ALTERNATIVES.map(p => p[key])).size).toBe(4);
    for (const page of AD_ALTERNATIVES) {
      const other = AD_ALTERNATIVES.find(p => p.path === page.alternate)!;
      expect(other.alternate).toBe(page.path);
      expect(other.channel).toBe(page.channel);
      expect(other.lang).not.toBe(page.lang);
      expect(adAlternativeHreflang(page)).toEqual(adAlternativeHreflang(other));
      const sibling = AD_ALTERNATIVES.find(p => p.path === page.sibling)!;
      expect(sibling.lang).toBe(page.lang);
      expect(sibling.sibling).toBe(page.path);
      expect(page.title.length).toBeLessThanOrEqual(70);
      expect(page.description.length).toBeLessThanOrEqual(165);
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
      expect(html).toContain(`href="${page.sibling}"`);
      expect(html).toContain('href="/entrepreneurs"');
      for (const item of page.faq) expect(html).toContain(item.q.replace(/&/g, '&amp;'));
      expect(html).not.toMatch(/garanti|guarantee/i);
    }
  });
});
