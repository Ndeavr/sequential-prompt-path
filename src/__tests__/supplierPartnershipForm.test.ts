import { describe, it, expect } from 'vitest';
import { validateSupplierForm } from '@/lib/supplierPartnershipForm';

const ok = { company: 'Peintures Test', first_name: 'A', last_name: 'B', email: 'a@example.test', org_type: 'supplier', network_size: '', message: '', privacy_consent: true };

describe('supplier partnership form', () => {
  it('accepts a complete form with optional fields empty', () => {
    expect(validateSupplierForm(ok)).toEqual({});
  });
  it('requires consent, valid email, company and org type', () => {
    const e = validateSupplierForm({ ...ok, privacy_consent: false, email: 'bad', company: '', org_type: '' });
    expect(Object.keys(e).sort()).toEqual(['company', 'email', 'org_type', 'privacy_consent']);
  });
});

import { composeSupplierMessage, supplierMessageRoom, parseSupplierPlan, NO_SUPPLIER_OPTIONS, SUPPLIER_MESSAGE_MAX } from '@/lib/supplierPartnershipForm';

describe('supplier request: plan and options carried in the existing message', () => {
  it('states the chosen plan, each of the four options and that nothing was paid', () => {
    const m = composeSupplierMessage('presence', { ...NO_SUPPLIER_OPTIONS, referrals: true, distributor: true }, '  Bonjour  ');
    expect(m).toContain('[Formule demandée] Présence IA enrichie');
    expect(m).toContain('Échanges de références : oui');
    expect(m).toContain('Programme d’affiliation : non');
    expect(m).toContain('Avantage exclusif membres UNPRO : non');
    expect(m).toContain('Distributeur des services UNPRO : oui');
    expect(m).toContain('aucun paiement effectué');
    expect(m.endsWith('\n\nBonjour')).toBe(true);
  });
  it('never exceeds the 2000-character limit, even with all options and a long text', () => {
    const all = { referrals: true, affiliate: true, member_benefit: true, distributor: true };
    const m = composeSupplierMessage('partnership', all, 'x'.repeat(5000));
    expect(m.length).toBe(SUPPLIER_MESSAGE_MAX);
    expect(supplierMessageRoom('partnership', all)).toBeGreaterThan(1500);
  });
  it('reads the preselected plan from the link and ignores unknown values', () => {
    expect(parseSupplierPlan('presence')).toBe('presence');
    expect(parseSupplierPlan('partenariat')).toBe('partnership');
    expect(parseSupplierPlan('gratuite')).toBe('free');
    expect(parseSupplierPlan('vip')).toBeNull();
  });
});
