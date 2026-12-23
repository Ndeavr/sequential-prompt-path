export interface SupplierForm {
  company: string; first_name: string; last_name: string; email: string;
  org_type: '' | 'manufacturer' | 'distributor' | 'supplier' | 'association' | 'other' | string;
  network_size: string; message: string; privacy_consent: boolean;
}

const ORG = ['manufacturer', 'distributor', 'supplier', 'association', 'other'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Validation client (miroir de l'edge function). Retourne {champ: message}. */
export function validateSupplierForm(f: SupplierForm, lang: 'fr' | 'en' = 'fr'): Record<string, string> {
  const t = (a: string, b: string) => (lang === 'fr' ? a : b);
  const e: Record<string, string> = {};
  if (f.company.trim().length < 2) e.company = t('Indiquez le nom de l’entreprise.', 'Enter the company name.');
  if (!f.first_name.trim()) e.first_name = t('Indiquez votre prénom.', 'Enter your first name.');
  if (!f.last_name.trim()) e.last_name = t('Indiquez votre nom.', 'Enter your last name.');
  if (!EMAIL.test(f.email.trim()) || f.email.length > 255) e.email = t('Courriel invalide.', 'Invalid email.');
  if (!ORG.includes(f.org_type)) e.org_type = t('Choisissez un type.', 'Choose a type.');
  if (f.message.length > 2000) e.message = t('Message trop long.', 'Message too long.');
  if (!f.privacy_consent) e.privacy_consent = t('Le consentement est requis.', 'Consent is required.');
  return e;
}

/** Formules proposées sur /fournisseurs (/suppliers). Aucune n'entraîne un paiement automatique. */
export const SUPPLIER_PLANS = ['free', 'presence', 'partnership'] as const;
export type SupplierPlan = (typeof SUPPLIER_PLANS)[number];
export const SUPPLIER_OPTIONS = ['referrals', 'affiliate', 'member_benefit', 'distributor'] as const;
export type SupplierOption = (typeof SUPPLIER_OPTIONS)[number];
export type SupplierOptions = Record<SupplierOption, boolean>;
export const NO_SUPPLIER_OPTIONS: SupplierOptions = { referrals: false, affiliate: false, member_benefit: false, distributor: false };
export const SUPPLIER_MESSAGE_MAX = 2000;

/** `?formule=` (ou `?plan=`) → formule; valeur inconnue → null. */
export function parseSupplierPlan(v?: string | null): SupplierPlan | null {
  const s = (v ?? '').toLowerCase();
  if (['free', 'gratuite', 'gratuit', 'fiche'].includes(s)) return 'free';
  if (['presence', 'présence', 'ia', 'ai'].includes(s)) return 'presence';
  if (['partnership', 'partenariat'].includes(s)) return 'partnership';
  return null;
}

const PLAN_LABEL: Record<SupplierPlan, string> = {
  free: 'Fiche fournisseur gratuite',
  presence: 'Présence IA enrichie',
  partnership: 'Partenariat et échange de références (sur entente)',
};
const OPTION_LABEL: Record<SupplierOption, string> = {
  referrals: 'Échanges de références',
  affiliate: 'Programme d’affiliation',
  member_benefit: 'Avantage exclusif membres UNPRO',
  distributor: 'Distributeur des services UNPRO',
};

/** En-tête lisible par l'équipe, placé dans le champ `message` existant (toujours en français). */
export function supplierMessageHeader(plan: SupplierPlan, options: SupplierOptions): string {
  const opts = SUPPLIER_OPTIONS.map(k => `${OPTION_LABEL[k]} : ${options[k] ? 'oui' : 'non'}`).join(' · ');
  return `[Formule demandée] ${PLAN_LABEL[plan]}\n[Options] ${opts}\n[Statut] Demande à examiner par l’équipe · aucun paiement effectué`;
}

/** Longueur laissée au texte libre une fois l'en-tête réservé. */
export function supplierMessageRoom(plan: SupplierPlan, options: SupplierOptions): number {
  return SUPPLIER_MESSAGE_MAX - supplierMessageHeader(plan, options).length - 2;
}

/** Message transmis : en-tête des choix + texte libre, jamais plus de 2000 caractères. */
export function composeSupplierMessage(plan: SupplierPlan, options: SupplierOptions, text: string): string {
  const header = supplierMessageHeader(plan, options);
  const free = text.trim().slice(0, Math.max(0, supplierMessageRoom(plan, options)));
  return free ? `${header}\n\n${free}` : header;
}
