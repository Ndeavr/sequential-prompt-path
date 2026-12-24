// @vitest-environment node
import { test } from 'vitest';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import {
  ENERGY_BILL_MAX_BYTES,
  buildEnergyBillResult,
  energyBillContentBlock,
  handleEnergyBillRequest,
  sanitizeEnergyBillAnalysis,
  validateEnergyBillInput,
} from '../../supabase/functions/alex-analyze-image/energyBill.ts';

// Synthetic fixtures only. No customer files, tokens or network calls.
const pdfBase64 = Buffer.from('%PDF-1.7\nsynthetic validation fixture\n%%EOF').toString('base64');
const input = { mode: 'energy_bill', image_base64: pdfBase64, mime_type: 'application/pdf' };
const sample = {
  document_type: 'electricity_bill', provider: 'Hydro-Québec', rate_label: 'D',
  period_start: '2026-11-15', period_end: '2026-12-14', days: 30,
  consumption_kwh: 1800, current_consumption_before_tax: 165.48,
  current_consumption_after_tax: 190.26, amount_due: null, equalized_payment: null,
  has_multiple_consumption_periods: false, current_consumption_contains_adjustments: false,
  unreadable_fields: [],
};
const authHeader = 'Bearer synthetic-user-token-for-isolated-tests';
const options = {
  gatewayKey: 'synthetic-gateway-key', supabaseUrl: 'https://supabase.example.test',
  supabaseAnonKey: 'synthetic-anon-key', corsHeaders: { 'Access-Control-Allow-Origin': '*' },
};
const request = (headers: Record<string, string> = { Authorization: authHeader }, method = 'POST') =>
  new Request('https://endpoint.example.test/alex-analyze-image', { method, headers });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});
const completion = (content: string) => json({ choices: [{ message: { content } }] });
const noNetwork: typeof fetch = async () => { throw new Error('Unexpected external call'); };
const inputFailure = (result: ReturnType<typeof validateEnergyBillInput>) => {
  if (result.ok === false) return result;
  throw new Error('Expected validation to reject the file');
};

test('the published tariff examples produce separately rounded lines and taxes', () => {
  const examples: [number, number, number, number, number, number, number][] = [
    [30, 900, 13.85, 77.44, 3.87, 7.72, 89.03],
    [30, 1200, 13.85, 98.63, 4.93, 9.84, 113.40],
    [30, 1800, 13.85, 165.48, 8.27, 16.51, 190.26],
    [30, 3000, 13.85, 299.19, 14.96, 29.84, 343.99],
    [60, 3600, 27.69, 330.95, 16.55, 33.01, 380.51],
  ];
  for (const [days, kwh, access, subtotal, gst, qst, total] of examples) {
    const raw = { ...sample, days, consumption_kwh: kwh, period_start: days === 60 ? '2026-10-16' : '2026-11-15' };
    const result = buildEnergyBillResult(raw).calculation;
    assert.equal(result.eligible, true);
    assert.deepEqual([result.access, result.subtotal, result.gst, result.qst, result.total], [access, subtotal, gst, qst, total]);
    assert.equal(result.first_tier_limit_kwh, days * 40);
    assert.equal(result.first_tier_kwh + result.second_tier_kwh, kwh);
  }
});

test('both printed inclusive and meter-reading day conventions are allowed', () => {
  for (const days of [29, 30]) {
    const { calculation, analysis } = buildEnergyBillResult({ ...sample, days });
    assert.equal(calculation.eligible, true);
    assert.equal(analysis.days, days);
    assert.equal(calculation.first_tier_limit_kwh, days * 40);
  }
});

test('a plausible but incompatible OCR day count cannot enlarge the first tier', () => {
  for (const days of [28, 31, 60]) {
    const result = buildEnergyBillResult({ ...sample, days, period_start: '2026-11-01', period_end: '2026-11-30' });
    assert.equal(result.calculation.eligible, false);
    assert.equal(result.calculation.first_tier_limit_kwh, null);
    assert.equal(result.analysis.days, null);
    assert.ok(result.analysis.unreadable_fields.includes('days'));
    assert.ok(result.analysis.observations.some(note => note.includes('ne concorde pas')));
    assert.ok(!result.summary.includes('kWh/jour'));
  }
});

test('missing days are never inferred from the two dates', () => {
  const result = buildEnergyBillResult({ ...sample, days: null });
  assert.equal(result.analysis.days, null);
  assert.equal(result.calculation.eligible, false);
  assert.ok(result.analysis.unreadable_fields.includes('days'));
});

test('only base D from Hydro-Québec is eligible', () => {
  for (const rate_label of ['DT', 'Flex D', 'DM', 'DP', 'G', 'D avec crédit hivernal', null]) {
    assert.equal(buildEnergyBillResult({ ...sample, rate_label }).calculation.eligible, false);
  }
  assert.equal(buildEnergyBillResult({ ...sample, provider: 'Other utility' }).calculation.eligible, false);
  assert.equal(buildEnergyBillResult({ ...sample, provider: 'Hydro‑Québec' }).calculation.eligible, true);
  assert.equal(buildEnergyBillResult({ ...sample, rate_label: 'Tarif D' }).analysis.rate_label, 'D');
});

test('unverified tariff dates allow extraction but prevent calculation', () => {
  const periods = [
    ['2026-03-02', '2026-03-31'],
    ['2026-03-15', '2026-04-13'],
    ['2026-11-16', '2026-12-15'],
    ['2027-01-01', '2027-01-30'],
  ];
  for (const [period_start, period_end] of periods) {
    const result = buildEnergyBillResult({ ...sample, period_start, period_end });
    assert.equal(result.analysis.consumption_kwh, 1800);
    assert.equal(result.calculation.eligible, false);
    assert.equal(result.calculation.total, null);
    assert.match(result.calculation.reason, /14 décembre 2026/);
  }
  assert.equal(buildEnergyBillResult({ ...sample, period_start: '2026-04-01', period_end: '2026-04-30' }).calculation.eligible, true);
});

test('multiple billed periods and unknown flags fail closed', () => {
  for (const has_multiple_consumption_periods of [true, null, undefined]) {
    const result = buildEnergyBillResult({ ...sample, has_multiple_consumption_periods });
    assert.equal(result.calculation.eligible, false);
    assert.equal(result.calculation.subtotal, null);
  }
});

test('MVE and amount due are never compared to consumption costs', () => {
  const result = buildEnergyBillResult({
    ...sample, amount_due: 999, equalized_payment: 350,
    current_consumption_before_tax: null, current_consumption_after_tax: null,
  });
  assert.equal(result.calculation.eligible, true);
  assert.equal(result.calculation.total, 190.26);
  assert.equal(result.calculation.difference_before_tax, null);
  assert.ok(result.analysis.observations.some(value => value.includes('MVE')));
  assert.match(result.summary, /Montant total dû lu : 999,00 \$, distinct/);
  assert.match(result.summary, /Versement MVE lu : 350,00 \$, distinct/);
});

test('Clara continuation includes dates, consumption, actual costs and calculation limits', () => {
  const result = buildEnergyBillResult(sample);
  assert.match(result.summary, /15\/11\/2026 au 14\/12\/2026/);
  assert.match(result.summary, /30 jours/);
  assert.match(result.summary, /60 kWh\/jour/);
  assert.match(result.summary, /Coût courant de consommation lu : 165,48 \$ avant taxes/);
  assert.match(result.summary, /14 décembre 2026/);
  const unknownDates = buildEnergyBillResult({ ...sample, period_start: null });
  assert.ok(!unknownDates.summary.includes('kWh/jour'));
});

test('uncertain adjustments prevent comparison, while a known difference is qualified', () => {
  for (const current_consumption_contains_adjustments of [true, null, undefined]) {
    assert.equal(buildEnergyBillResult({ ...sample, current_consumption_contains_adjustments }).calculation.difference_before_tax, null);
  }
  const result = buildEnergyBillResult({ ...sample, current_consumption_before_tax: 175.48 });
  assert.equal(result.calculation.difference_before_tax, 10);
  assert.ok(result.analysis.observations.some(value => /écart de 10,00.*à vérifier/.test(value)));
  assert.ok(result.analysis.observations.some(value => /ne prouve pas une erreur/.test(value)));
});

test('explicit OCR uncertainty overrides apparently usable numeric fields', () => {
  const result = buildEnergyBillResult({ ...sample, unreadable_fields: ['days', 'consumption_kwh', 'current_consumption_before_tax'] });
  assert.equal(result.analysis.days, null);
  assert.equal(result.analysis.consumption_kwh, null);
  assert.equal(result.analysis.current_consumption_before_tax, null);
  assert.equal(result.calculation.eligible, false);
});

test('malformed values are not silently coerced', () => {
  const result = sanitizeEnergyBillAnalysis({
    ...sample, provider: ' ', rate_label: ' ', days: 30.5, consumption_kwh: '1 800',
    period_start: '2026-02-30', amount_due: Infinity, current_consumption_before_tax: NaN,
  });
  for (const field of ['provider', 'rate_label', 'days', 'consumption_kwh', 'period_start', 'amount_due', 'current_consumption_before_tax']) {
    assert.equal(result[field], null);
  }
});

test('PII, arbitrary OCR and model-authored commentary are excluded from output', () => {
  const marker = 'PRIVATE_CUSTOMER_VALUE';
  const result = buildEnergyBillResult({
    ...sample, name: marker, address: marker, account_number: marker, filename: marker,
    extracted_text: marker, summary: marker, observations: [marker], unreadable_fields: [marker],
  });
  assert.ok(!JSON.stringify(result).includes(marker));
  assert.deepEqual(Object.keys(result.analysis), [
    'provider', 'rate_label', 'period_start', 'period_end', 'days', 'consumption_kwh',
    'current_consumption_before_tax', 'current_consumption_after_tax', 'amount_due',
    'equalized_payment', 'unreadable_fields', 'observations',
  ]);
});

test('unreadable and unrelated documents explicitly produce no tariff result', () => {
  for (const document_type of ['other', 'unreadable']) {
    const result = buildEnergyBillResult({ document_type });
    assert.equal(result.calculation.eligible, false);
    assert.equal(result.calculation.total, null);
    assert.equal(result.analysis.days, null);
    assert.ok(!result.summary.includes('donne'));
  }
});

test('supported input formats require matching magic bytes', () => {
  const examples = [
    ['application/pdf', '%PDF-1.7\n'],
    ['image/jpeg', '\xff\xd8\xff\xe0'],
    ['image/png', '\x89PNG\r\n\x1a\n'],
    ['image/webp', 'RIFF1234WEBP'],
  ];
  for (const [mime_type, header] of examples) {
    const image_base64 = Buffer.from(header, 'binary').toString('base64');
    assert.equal(validateEnergyBillInput({ mime_type, image_base64 }).ok, true);
  }
  assert.equal(inputFailure(validateEnergyBillInput({ ...input, mime_type: 'image/png' })).error, 'file_type_mismatch');
  for (const mime_type of ['image/heic', 'text/plain', 'application/msword']) {
    assert.equal(inputFailure(validateEnergyBillInput({ ...input, mime_type })).error, 'unsupported_file_type');
  }
});

test('corrupt, missing and data-URL inputs are rejected before processing', () => {
  for (const image_base64 of ['', 'ab', 'YWJj$===', `data:application/pdf;base64,${pdfBase64}`, null]) {
    assert.equal(validateEnergyBillInput({ ...input, image_base64 }).ok, false);
  }
});

test('the 10 MiB byte limit is exact, including padded base64', () => {
  const atLimit = Buffer.alloc(ENERGY_BILL_MAX_BYTES);
  atLimit.write('%PDF-');
  assert.equal(validateEnergyBillInput({ ...input, image_base64: atLimit.toString('base64') }).ok, true);
  const tooLarge = Buffer.alloc(ENERGY_BILL_MAX_BYTES + 1);
  tooLarge.write('%PDF-');
  const rejected = inputFailure(validateEnergyBillInput({ ...input, image_base64: tooLarge.toString('base64') }));
  assert.equal(rejected.status, 413);
  assert.equal(rejected.error, 'file_too_large');
});

test('PDF transport sends actual file bytes with a generic filename', () => {
  const block = energyBillContentBlock({ ...input, user_message: '' });
  assert.deepEqual(block, { type: 'file', file: { filename: 'facture.pdf', file_data: `data:application/pdf;base64,${pdfBase64}` } });
  const image = energyBillContentBlock({ ...input, mime_type: 'image/jpeg', user_message: '' });
  assert.equal(image.type, 'image_url');
});

test('missing authentication and unsupported methods do not call any service', async () => {
  const unauthorized = await handleEnergyBillRequest(request({}), input, { ...options, fetcher: noNetwork });
  assert.equal(unauthorized.status, 401);
  assert.equal((await unauthorized.json()).error, 'authentication_required');
  const method = await handleEnergyBillRequest(request({}, 'GET'), input, { ...options, fetcher: noNetwork });
  assert.equal(method.status, 405);
});

test('invalid input and missing server configuration do not call the AI', async () => {
  const invalid = await handleEnergyBillRequest(request(), { ...input, mime_type: 'image/heic' }, { ...options, fetcher: noNetwork });
  assert.equal(invalid.status, 400);
  const missing = await handleEnergyBillRequest(request(), input, { ...options, gatewayKey: '', fetcher: noNetwork });
  assert.equal(missing.status, 503);
});

test('failed or malformed Supabase authentication never reaches the model', async () => {
  for (const authResponse of [json({ error: 'invalid' }, 401), json({}), json({ id: null })]) {
    let calls = 0;
    const result = await handleEnergyBillRequest(request(), input, { ...options, fetcher: async url => {
      calls += 1;
      assert.equal(url, 'https://supabase.example.test/auth/v1/user');
      return authResponse;
    } });
    assert.equal(result.status, 401);
    assert.equal(calls, 1);
  }
});

test('authentication service failures are explicit and do not call the model', async () => {
  for (const fetcher of [async () => json({}, 503), async () => { throw new Error('timeout'); }]) {
    const result = await handleEnergyBillRequest(request(), input, { ...options, fetcher });
    assert.equal(result.status, 503);
    assert.equal((await result.json()).error, 'authentication_unavailable');
  }
});

test('authenticated PDF request uses existing Gemini gateway and returns bounded real extraction', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const result = await handleEnergyBillRequest(request(), { ...input, user_message: 'Vérifie ma facture.' }, {
    ...options,
    fetcher: async (url, init) => {
      calls.push({ url: String(url), init: init ?? {} });
      return calls.length === 1 ? json({ id: 'synthetic-user' }) : completion(JSON.stringify(sample));
    },
  });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.equal(calls.length, 2);
  assert.equal(new Headers(calls[0].init.headers).get('Authorization'), authHeader);
  assert.equal(new Headers(calls[0].init.headers).get('apikey'), options.supabaseAnonKey);
  assert.equal(calls[1].url, 'https://ai.gateway.lovable.dev/v1/chat/completions');
  const payload = JSON.parse(String(calls[1].init.body));
  assert.equal(payload.model, 'google/gemini-2.5-flash');
  assert.equal(payload.messages[1].content[1].type, 'file');
  assert.equal(payload.messages[1].content[1].file.file_data, `data:application/pdf;base64,${pdfBase64}`);
  assert.equal(payload.max_tokens, 2500);
  const body = await result.json();
  assert.equal(body.success, true);
  assert.equal(body.analysis.consumption_kwh, 1800);
  assert.equal(body.calculation.total, 190.26);
  assert.equal(body.calculation.difference_before_tax, 0);
});

test('empty or malformed model responses cannot masquerade as a successful analysis', async () => {
  for (const content of ['{}', 'not json', '{"document_type":"invented"}', '[]']) {
    let calls = 0;
    const result = await handleEnergyBillRequest(request(), input, { ...options, fetcher: async () => ++calls === 1 ? json({ id: 'synthetic-user' }) : completion(content) });
    assert.equal(result.status, 502);
    const body = await result.json();
    assert.equal(body.success, undefined);
    assert.equal(body.analysis, undefined);
  }
});

test('gateway failures expose a useful error without leaking provider response text', async () => {
  for (const [providerStatus, expectedStatus] of [[429, 429], [402, 503], [400, 502], [500, 502]]) {
    let calls = 0;
    const result = await handleEnergyBillRequest(request(), input, { ...options, fetcher: async () => ++calls === 1 ? json({ id: 'synthetic-user' }) : json({ sensitive: 'DO_NOT_EXPOSE' }, providerStatus) });
    assert.equal(result.status, expectedStatus);
    const text = await result.text();
    assert.ok(!text.includes('DO_NOT_EXPOSE'));
    assert.ok(!text.includes('"success":true'));
  }
});

