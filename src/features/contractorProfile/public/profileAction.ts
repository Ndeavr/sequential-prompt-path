type ActionProfile = {
  id?: string;
  slug?: string | null;
  specialty?: string | null;
  booking_enabled?: boolean | null;
  is_accepting_appointments?: boolean | null;
  phone?: string | null;
  website?: string | null;
};

export function publicProfileAction(profile: ActionProfile, lang: "fr" | "en" = "fr") {
  const fr = lang === "fr";
  const inspection = profile.slug === "isolation-solution-royal";
  if (profile.id && profile.booking_enabled === true && profile.is_accepting_appointments === true) {
    return { kind: "booking" as const, href: `/dashboard/book/${encodeURIComponent(profile.id)}`, label: inspection ? (fr ? "Planifier mon inspection" : "Schedule my inspection") : (fr ? "Planifier un rendez-vous" : "Schedule an appointment") };
  }
  const phone = profile.phone?.replace(/[^+\d]/g, "");
  if (phone && /\d{7,}/.test(phone)) return { kind: "contact" as const, href: `tel:${phone}`, label: fr ? "Appeler l’entreprise" : "Call the business" };
  if (profile.website) {
    try {
      const url = new URL(/^https?:\/\//i.test(profile.website) ? profile.website : `https://${profile.website}`);
      if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return { kind: "website" as const, href: url.href, label: fr ? "Contacter sur le site officiel" : "Contact on the official website" };
    } catch { /* No usable public contact. */ }
  }
  return null;
}