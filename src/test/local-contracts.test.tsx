import { describe, expect, it, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import PageLocalContracts from '@/pages/contracts/PageLocalContracts';
import { AD_ALTERNATIVES } from '@/data/adAlternatives';
import { buildLocalContractDraft, findLocalContractGuide, LOCAL_CONTRACT_GUIDES, localContractGuidesFor } from '@/data/localContracts';
import { localContractHreflang, renderLocalContractSnapshot } from '@/lib/localContractsSeo';
import { renderAdAlternativeSnapshot } from '@/lib/adAlternativesSeo';

const consent = vi.hoisted(() => ({ analytics: true }));
vi.mock('@/lib/cookieConsent', () => ({ hasConsent: () => consent.analytics }));
vi.mock('@/components/home-light/ClaraConversationBox', () => ({
  default: ({ forcedAudience, initialComposerText }: { forcedAudience?: string; initialComposerText?: string }) => <div data-testid="clara-stub" data-audience={forcedAudience}>{initialComposerText}</div>,
}));
vi.mock('@/components/ui/LanguageToggle', () => ({ useLanguage: () => ({ lang: 'fr', setLang: vi.fn() }) }));
vi.mock('@/components/brand/UnproLogo', () => ({ default: () => <span>UNPRO</span> }));
vi.mock('@/pages/NotFound', () => ({ default: () => <p>not-found-stub</p> }));

const FR = ['peinture-interieure/montreal', 'peinture-interieure/laval', 'peinture-interieure/rive-sud', 'isolation-entretoit/montreal', 'isolation-entretoit/laval', 'isolation-entretoit/rive-nord', 'plomberie/montreal', 'toiture/rive-nord'].map(p => `/plus-de-contrats/${p}`);
const EN = ['interior-painting/montreal', 'interior-painting/laval', 'interior-painting/south-shore', 'attic-insulation/montreal', 'attic-insulation/laval', 'attic-insulation/north-shore', 'plumbing/montreal', 'roofing/north-shore'].map(p => `/en/more-contracts/${p}`);
const dataLayer = () => (window as Window & { dataLayer?: unknown[] }).dataLayer;
const page = (path: string) => render(<HelmetProvider><MemoryRouter initialEntries={[path]}><PageLocalContracts /></MemoryRouter></HelmetProvider>);
const text = (g: (typeof LOCAL_CONTRACT_GUIDES)[number]) => [g.h1, g.description, g.answer, ...g.plan, g.example.h2, ...g.example.paragraphs, ...g.questions, ...g.faq.flatMap(f => [f.q, f.a])];

describe('local contract guide routes', () => {
  it('lists exactly the 8 French and 8 English guides, each paired with its translation', () => {
    expect(LOCAL_CONTRACT_GUIDES.map(g => g.path).sort()).toEqual([...FR, ...EN].sort());
    FR.forEach((path, i) => {
      const fr = findLocalContractGuide(path)!, en = findLocalContractGuide(EN[i])!;
      expect([fr.lang, fr.alternate, en.lang, en.alternate]).toEqual(['fr', EN[i], 'en', path]);
      expect(localContractHreflang(fr)).toEqual(localContractHreflang(en));
    });
  });
  it('does not collide with the hubs or the alternatives guides, and rejects pairs outside the list', () => {
    const taken = ['/plus-de-contrats', '/en/more-contracts', ...AD_ALTERNATIVES.map(p => p.path)];
    expect(LOCAL_CONTRACT_GUIDES.filter(g => taken.includes(g.path))).toEqual([]);
    for (const path of ['/plus-de-contrats/plomberie/laval', '/plus-de-contrats/interior-painting/montreal', '/en/more-contracts/toiture/rive-nord', '/plus-de-contrats/toiture'])
      expect(findLocalContractGuide(path)).toBeUndefined();
  });
  it('declares all 16 guides in the generated sitemap', () => {
    const sitemap = readFileSync('public/sitemap-pages.xml', 'utf8');
    for (const path of [...FR, ...EN]) expect(sitemap).toContain(`<loc>https://unpro.ca${path}</loc>`);
  });
});

describe('local contract guide content', () => {
  it('gives every pair its own text, with a 48-hour plan, questions and FAQ', () => {
    const all = LOCAL_CONTRACT_GUIDES.flatMap(text);
    expect(new Set(all).size).toBe(all.length);
    for (const g of LOCAL_CONTRACT_GUIDES) {
      expect([g.plan.length, g.questions.length, g.faq.length, g.example.paragraphs.length >= 2]).toEqual([4, 4, 3, true]);
      expect(g.title.length).toBeLessThanOrEqual(70);
      expect(g.description.length).toBeLessThanOrEqual(165);
      expect(g.example.h2).toMatch(/^(Exemple fictif|Fictional example)/);
    }
    expect(new Set(LOCAL_CONTRACT_GUIDES.map(g => g.title)).size).toBe(16);
  });
  it('states no price, percentage or guaranteed result, and keeps each language in its own guide', () => {
    for (const g of LOCAL_CONTRACT_GUIDES) {
      const body = text(g).join(' ');
      expect(body).not.toMatch(/[$%]|\bgaranti|\bguarantee/i);
      if (g.lang === 'fr') expect(body).not.toMatch(/\b(the|homeowner|your)\b/i); else expect(body).not.toMatch(/\b(vous|propriétaire|votre)\b/i);
    }
  });
});

describe('Clara draft', () => {
  it('names the trade, the area and the urgency in the language of the guide', () => {
    const fr = findLocalContractGuide(FR[5])!, en = findLocalContractGuide(EN[7])!;
    expect(buildLocalContractDraft(fr, null)).toBe('Je suis entrepreneur en isolation d’entretoit sur la Rive-Nord. Je cherche des contrats maintenant.');
    expect(buildLocalContractDraft(fr, 'next-week')).toBe('Je suis entrepreneur en isolation d’entretoit sur la Rive-Nord. Je cherche des contrats maintenant. Je peux commencer la semaine prochaine.');
    expect(buildLocalContractDraft(en, 'now')).toBe('I run a roofing business on the North Shore. I need jobs now. I’m available immediately.');
  });
});

describe('local contract guide page', () => {
  beforeEach(() => { consent.analytics = true; (window as Window & { dataLayer?: unknown[] }).dataLayer = []; });
  it('opens Clara in contractor mode with the French draft only on the explicit click', async () => {
    page(FR[0]);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Contrats de peinture intérieure à Montréal');
    expect(screen.queryByTestId('clara-stub')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cette semaine' }));
    expect(screen.queryByTestId('clara-stub')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Je cherche des contrats maintenant' }));
    const clara = await screen.findByTestId('clara-stub');
    expect(clara).toHaveAttribute('data-audience', 'contractor');
    expect(clara.textContent).toBe('Je suis entrepreneur en peinture intérieure à Montréal. Je cherche des contrats maintenant. Je peux commencer cette semaine.');
    expect(dataLayer()).toEqual([{ event: 'local_contracts_clara_click', trade: 'painting', area: 'montreal', lang: 'fr', urgency: 'this-week' }]);
    expect(screen.getByRole('link', { name: 'Trouver des contrats sans acheter de leads' })).toHaveAttribute('href', '/alternatives/achat-de-leads');
    expect(screen.getByRole('link', { name: 'Plus de contrats : comment ça fonctionne' })).toHaveAttribute('href', '/plus-de-contrats');
  });
  it('opens the English draft without an availability and measures nothing without consent', async () => {
    consent.analytics = false;
    page(EN[6]);
    fireEvent.click(screen.getByRole('button', { name: 'I need jobs now' }));
    expect((await screen.findByTestId('clara-stub')).textContent).toBe('I run a plumbing business in Montreal. I need jobs now.');
    expect(dataLayer()).toEqual([]);
  });
  it('shows the not-found page for a pair outside the list', () => {
    page('/plus-de-contrats/plomberie/laval');
    expect(screen.getByText('not-found-stub')).toBeInTheDocument();
  });
});

describe('prerendered snapshot and internal links', () => {
  const index = '<!doctype html><html lang="fr"><head><title>UNPRO</title><meta name="description" content="x" /><link rel="canonical" href="https://unpro.ca/" /></head><body><div id="root"></div></body></html>';
  it('carries the full guide, one canonical, reciprocal hreflang and structured data for all 16 pages', () => {
    for (const g of LOCAL_CONTRACT_GUIDES) {
      const html = renderLocalContractSnapshot(index, g), esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      expect(html).toContain(`<html lang="${g.lang}-CA">`);
      expect(html.match(/rel="canonical"/g)).toHaveLength(1);
      expect(html).toContain(`<link rel="canonical" href="https://unpro.ca${g.path}" />`);
      expect(html).toContain(`hreflang="${g.lang === 'fr' ? 'en-CA' : 'fr-CA'}" href="https://unpro.ca${g.alternate}"`);
      expect(html).toContain('"@type":"Article"');
      expect(html).toContain('"@type":"BreadcrumbList"');
      for (const part of text(g).filter(t => t !== g.description)) expect(html).toContain(esc(part));
      expect(localContractGuidesFor(g.lang).filter(o => o.path !== g.path).every(o => html.includes(`href="${o.path}"`))).toBe(true);
    }
  });
  it('links the buying-leads guides to the local guides of the same language only', () => {
    for (const lang of ['fr', 'en'] as const) {
      const leads = AD_ALTERNATIVES.find(p => p.lang === lang && p.channel === 'lead-buying')!, html = renderAdAlternativeSnapshot(index, leads);
      expect(localContractGuidesFor(lang).every(g => html.includes(`href="${g.path}"`))).toBe(true);
      expect(localContractGuidesFor(lang === 'fr' ? 'en' : 'fr').some(g => html.includes(`href="${g.path}"`))).toBe(false);
    }
    expect(renderAdAlternativeSnapshot(index, AD_ALTERNATIVES.find(p => p.channel === 'google-ads')!)).not.toContain('/plus-de-contrats/');
  });
});
