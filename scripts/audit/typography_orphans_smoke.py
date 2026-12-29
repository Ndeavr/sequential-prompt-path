"""Mobile regression: no orphan punctuation, unit or quotation mark, no horizontal overflow.
Read-only page loads; no sign-in, form submission, message or payment.
Run: python3 scripts/audit/typography_orphans_smoke.py [base_url]
"""
import asyncio, json, sys
from playwright.async_api import async_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8080'
WIDTHS = [320, 360, 390, 412]
ROUTES = {
    'fr': ['/mcp', '/', '/entrepreneurs', '/plans-prix', '/entrepreneurs/activation-350', '/courtiers', '/faq',
           '/pourquoi-unpro', '/visibilite-ia', '/carrieres/representant', '/directeur-des-ventes'],
    'en': ['/en/mcp', '/en', '/en/more-contracts', '/en/vision', '/en/careers/construction-sales-representatives',
           '/en/real-estate-brokers/find-future-sellers'],
}
SCAN = r'''() => {
  const closing = /[:;!?%$»)\]}*…,.]/, opening = /[«(\[{]/;
  const skip = 'script,style,noscript,pre,code,textarea,select,option,svg,[aria-hidden="true"]';
  const block = el => { while (el && getComputedStyle(el).display.startsWith('inline')) el = el.parentElement; return el; };
  const rect = (node, i) => { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1);
    const b = r.getClientRects()[0]; return b && b.width > 0 && b.height > 0 ? b : null; };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodes = []; let n;
  while ((n = walker.nextNode())) if (n.parentElement && !n.parentElement.closest(skip) && n.data.trim()) nodes.push(n);
  const chars = [];
  for (const node of nodes) { const b = block(node.parentElement);
    for (let i = 0; i < node.data.length; i++) if (/\S/.test(node.data[i]) && node.data[i] !== '\u00a0' && node.data[i] !== '\u202f') chars.push({ node, i, c: node.data[i], b }); }
  const found = [];
  const context = k => { let s = ''; for (let j = Math.max(0, k - 14); j < Math.min(chars.length, k + 10); j++) s += chars[j].c; return s; };
  for (let k = 1; k < chars.length; k++) {
    const a = chars[k - 1], z = chars[k];
    if (a.b !== z.b) continue;
    // "$" closes a French amount (350 $) and opens an English one ($350).
    const money = (z.c === '$' && !/\d/.test(a.c)) ? false : true;
    const orphanClose = money && closing.test(z.c) && !closing.test(a.c) && !opening.test(a.c);
    const orphanOpen = opening.test(a.c) || (a.c === '$' && /\d/.test(z.c) && !/\d/.test(chars[k - 2]?.c ?? ''));
    if (!orphanClose && !orphanOpen) continue;
    if (z.c === '.' && /\d/.test(chars[k + 1]?.c ?? '')) continue;
    const ra = rect(a.node, a.i), rz = rect(z.node, z.i);
    if (!ra || !rz) continue;
    if (rz.top >= ra.bottom - 2) found.push(context(k));
  }
  const lines = el => { const out = []; let top = null;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let t;
    while ((t = w.nextNode())) for (let i = 0; i < t.data.length; i++) { const r = rect(t, i);
      if (!r) { if (out.length) out[out.length - 1] += t.data[i]; continue; }
      if (top === null || r.top > top + 4) { out.push(''); top = r.top; } out[out.length - 1] += t.data[i]; }
    return out.map(s => s.trim()); };
  const headings = [...document.querySelectorAll('h2')].filter(h => /SEO, AEO|Pour les entrepreneurs|For contractors|SEO, AEO, GEO and MCP/.test(h.textContent)).map(lines);
  return { found, overflow: document.documentElement.scrollWidth - innerWidth, headings, bound: document.body.innerText.split('\u00a0').length - 1 };
}'''

async def main():
    failures, report = [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for lang, routes in ROUTES.items():
            for width in WIDTHS:
                context = await browser.new_context(viewport={'width': width, 'height': 900}, has_touch=True, is_mobile=True,
                                                    locale='fr-CA' if lang == 'fr' else 'en-CA')
                page = await context.new_page()
                for route in routes:
                    await page.goto(BASE + route)
                    await expect(page.locator('h1').filter(visible=True).first).to_be_visible(timeout=20000)
                    result = await page.evaluate(SCAN)
                    row = {'lang': lang, 'width': width, 'route': route, 'orphans': len(result['found']),
                           'overflow_px': result['overflow'], 'bound_spaces': result['bound']}
                    if result['headings'] and width in (320, 390): row['heading_lines'] = result['headings']
                    report.append(row)
                    if result['found'] or result['overflow'] > 1:
                        failures.append({**row, 'samples': result['found'][:6]})
                await context.close()
        await browser.close()
    print(json.dumps({'base': BASE, 'checked': len(report), 'failures': failures,
                      'mcp_headings': [r for r in report if 'heading_lines' in r]}, ensure_ascii=False, indent=1))
    sys.exit(1 if failures else 0)

asyncio.run(main())
