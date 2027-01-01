export type CampaignLang = "fr" | "en";
export const SMS_PHONE = "+14503286776";
export const SMS_DISPLAY = "450-328-6776";
export const CAMPAIGN_PATHS = { fr: "/soumissionxsms", en: "/en/soumissionxsms" } as const;
export const SERVICES = [
  { id: "insulation", fr: ["Isoler votre", "entretoit ?", "ISO"], en: ["Insulate your", "attic?", "INSULATION"] },
  { id: "painting", fr: ["Travaux de", "peinture ?", "PEINTURE"], en: ["Need a", "painter?", "PAINTING"] },
  { id: "plumbing", fr: ["Besoin d’un", "plombier ?", "PLOMBERIE"], en: ["Need a", "plumber?", "PLUMBING"] },
  { id: "electrical", fr: ["Travaux", "électriques ?", "ÉLECTRICITÉ"], en: ["Need an", "electrician?", "ELECTRICAL"] },
  { id: "roofing", fr: ["Refaire votre", "toiture ?", "TOITURE"], en: ["Need a", "new roof?", "ROOFING"] },
  { id: "gutters", fr: ["Remplacer vos", "gouttières ?", "GOUTTIÈRES"], en: ["Need new", "gutters?", "GUTTERS"] },
  { id: "windows", fr: ["Portes et", "fenêtres ?", "FENÊTRES"], en: ["New doors", "or windows?", "WINDOWS"] },
  { id: "heatpump", fr: ["Installer une", "thermopompe ?", "THERMOPOMPE"], en: ["Need a", "heat pump?", "HEAT PUMP"] },
  { id: "bathroom", fr: ["Rénover votre", "salle de bain ?", "SALLE DE BAIN"], en: ["Renovate your", "bathroom?", "BATHROOM"] },
  { id: "kitchen", fr: ["Rénover votre", "cuisine ?", "CUISINE"], en: ["Renovate your", "kitchen?", "KITCHEN"] },
  { id: "landscaping", fr: ["Aménager votre", "terrain ?", "PAYSAGEMENT"], en: ["Upgrade your", "outdoors?", "LANDSCAPING"] },
  { id: "foundation", fr: ["Problème de", "fondation ?", "FONDATION"], en: ["Foundation", "problems?", "FOUNDATION"] },
] as const;
export type CampaignService = typeof SERVICES[number];
/** Opens the user's composer, not a message send; iOS uses '&body=' and Android uses '?body='. */
export function smsHref(keyword: string, iOS: boolean): string {
  return `sms:${SMS_PHONE}${iOS ? "&" : "?"}body=${encodeURIComponent(keyword)}`;
}
export function spritePosition(index: number): string {
  return `${(index % 4) * 100 / 3}% ${Math.floor(index / 4) * 50}%`;
}
