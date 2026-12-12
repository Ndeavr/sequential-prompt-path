import { describe, expect, it } from 'vitest';
import { getPrevisionsSeo, PREVISIONS_PATHS, renderPrevisionsSnapshot } from './seo';

const template = '<!doctype html><html lang="en"><head><title>Old title</title><meta name="description" content="Old description"><link rel="canonical" href="https://unpro.ca/"><link rel="alternate" hreflang="en-CA" href="https://unpro.ca/en"><script type="application/ld+json">{"@type":"OldSchema"}</script></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>';

describe('public climate SEO snapshots', () => {
  it('renders eight crawlable routes with city-specific observations and canonical metadata', () => {
    expect(PREVISIONS_PATHS).toHaveLength(8);
    for (const path of PREVISIONS_PATHS) {
      const slug = path.split('/')[2];
      const html = renderPrevisionsSnapshot(template, slug);
      const doc = new DOMParser().parseFromString(html, 'text/html');
      expect(doc.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
      expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`https://unpro.ca${path}`);
      expect(doc.querySelector('h1')?.textContent).toBe(getPrevisionsSeo(slug).h1);
      expect(doc.querySelectorAll('table tbody tr').length).toBeGreaterThanOrEqual(7);
      expect(doc.querySelector('script[src="/assets/app.js"]')).not.toBeNull();
      expect(doc.querySelectorAll('link[hreflang]')).toHaveLength(0);
      expect(html).not.toContain('OldSchema');
      expect(() => JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!)).not.toThrow();
    }
  });
  it('keeps the verified old-station example and projection meaning visible without JavaScript', () => {
    const html = renderPrevisionsSnapshot(template, 'montreal');
    expect(html).toContain('23,9 °C');
    expect(html).toContain('Montréal McGill');
    expect(html).toContain('2031–2060');
    expect(html).toContain('1991–2020');
    expect(html).toContain('SSP2-4.5');
    expect(html).toContain('href="/conversation"');
    expect(html).not.toContain('href="/clara"');
  });
  it('refuses to publish an unsupported city snapshot', () => {
    expect(() => renderPrevisionsSnapshot(template, 'laval')).toThrow('Unknown climate city');
  });
});
