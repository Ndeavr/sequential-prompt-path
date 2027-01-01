/**
 * UNPRO — SEO Content Assembly Service
 * Composes unique page content from structured fragments.
 * Designed for 30,000+ pages via combinatorial assembly.
 */

import type { SeoCity } from "../data/cities";
import type { SeoService } from "../data/services";
import type { SeoProblem } from "../data/problems";
import { getFaqsByTopics, type SeoFaq } from "../data/faqs";
import { SEO_SERVICES, getServiceBySlug } from "../data/services";
import { SEO_PROBLEMS, getProblemBySlug } from "../data/problems";
import { SEO_CITIES, getCityBySlug, getNearbyCityObjects } from "../data/cities";
import { SEO_GUIDES } from "../data/guides";

// ─── Service + Location Page ────────────────────────────────────────

/**
 * Search-result wording for a few existing pages, keyed "service/city".
 * Same URL and same page content; only the title and description differ from the shared pattern.
 * `dropFaqTopic` leaves out a general question that contradicts the one-compatible-contractor promise.
 */
export const SERVICE_LOCATION_SEARCH_COPY: Record<string, { metaTitle: string; metaDescription: string; dropFaqTopic?: string }> = {
  "peinture-exterieure/dorval": {
    metaTitle: "Peinture extérieure à Dorval : prix et soumission | UNPRO",
    metaDescription: "Peinture extérieure à Dorval : découvrez les facteurs de coût pour votre maison. Décrivez votre projet à Clara pour vérifier les disponibilités d'un peintre.",
    dropFaqTopic: "soumission",
  },
  "isolation-entretoit/montreal": {
    metaTitle: "Isolation d’entretoit à Montréal : prix et conseils | UNPRO",
    metaDescription: "Isolation d’entretoit à Montréal : facteurs de coût, types d’isolant et moments pour agir. Décrivez votre projet à Clara pour vérifier les disponibilités.",
    dropFaqTopic: "soumission",
  },
};

export interface ServiceLocationPageData {
  h1: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  whyItMatters: string;
  pricingFactors: string[];
  whenToAct: string[];
  costEstimate: { low: number; high: number; unit: string };
  localContext: string;
  contractorType: string;
  faqs: SeoFaq[];
  relatedServicePages: { slug: string; citySlug: string; label: string }[];
  relatedProblemPages: { slug: string; citySlug: string; label: string }[];
  nearbyCityPages: { slug: string; serviceSlug: string; label: string }[];
  searchUrl: string;
  jsonLd: Record<string, unknown>;
}

export function buildServiceLocationPage(
  serviceSlug: string,
  citySlug: string
): ServiceLocationPageData | null {
  const service = getServiceBySlug(serviceSlug);
  const city = getCityBySlug(citySlug);
  if (!service || !city) return null;

  const searchCopy = SERVICE_LOCATION_SEARCH_COPY[`${service.slug}/${city.slug}`];
  const h1 = `${service.name} à ${city.name}`;
  const metaTitle = searchCopy?.metaTitle ?? `${service.name} ${city.name} | UNPRO`;
  const metaDescription = searchCopy?.metaDescription ?? `Trouvez un entrepreneur fiable pour ${service.name.toLowerCase()} à ${city.name}. Décrivez votre projet à Clara pour vérifier les disponibilités.`;

  const intro = `Besoin d'un professionnel en ${service.name.toLowerCase()} à ${city.name} ? Clara vous aide à trouver un entrepreneur selon vos besoins et les disponibilités. ${service.shortDescription} Dans la région de ${city.region}, les conditions climatiques particulières (${city.climateTags.join(", ")}) rendent ce service d'autant plus important.`;

  const localContext = `${city.housingHints} Dans la région de ${city.name}, les ${city.climateTags.join(" et ")} influencent directement les besoins en ${service.name.toLowerCase()}. Notre système intelligent sélectionne un entrepreneur vérifié qui connaît les particularités de votre région.`;

  const faqs = searchCopy?.dropFaqTopic
    ? getFaqsByTopics([service.contractorType, service.slug, "general"], 6).filter((f) => !f.topics.includes(searchCopy.dropFaqTopic!)).slice(0, 5)
    : getFaqsByTopics([service.contractorType, service.slug, "general"], 5);

  const relatedServicePages = service.relatedServices
    .map((s) => getServiceBySlug(s))
    .filter((s): s is SeoService => !!s)
    .map((s) => ({ slug: s.slug, citySlug: city.slug, label: `${s.name} à ${city.name}` }));

  const relatedProblemPages = service.relatedProblems
    .map((p) => getProblemBySlug(p))
    .filter((p): p is SeoProblem => !!p)
    .map((p) => ({ slug: p.slug, citySlug: city.slug, label: `${p.name} à ${city.name}` }));

  const nearbyCityPages = getNearbyCityObjects(city).map((nc) => ({
    slug: nc.slug,
    serviceSlug: service.slug,
    label: `${service.name} à ${nc.name}`,
  }));

  const searchUrl = `/conversation?q=${encodeURIComponent(`${service.name} à ${city.name}`)}&lang=fr`;

  // JSON-LD structured data
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: h1,
    description: service.shortDescription,
    provider: {
      "@type": "Organization",
      name: "UNPRO",
      url: "https://unpro.ca",
    },
    areaServed: {
      "@type": "City",
      name: city.name,
      containedInPlace: {
        "@type": "AdministrativeArea",
        name: city.region,
      },
    },
    offers: {
      "@type": "AggregateOffer",
      lowPrice: service.costEstimate.low,
      highPrice: service.costEstimate.high,
      priceCurrency: "CAD",
    },
  };

  return {
    h1, metaTitle, metaDescription, intro, whyItMatters: service.whyItMatters,
    pricingFactors: service.pricingFactors, whenToAct: service.whenToAct,
    costEstimate: service.costEstimate,
    localContext, contractorType: service.contractorType, faqs,
    relatedServicePages, relatedProblemPages, nearbyCityPages, searchUrl, jsonLd,
  };
}

// ─── Problem + Location Page ────────────────────────────────────────

export interface ProblemLocationPageData {
  h1: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  symptoms: string[];
  commonCauses: string[];
  risks: string[];
  whatToCheck: string[];
  urgency: string;
  costEstimate: { low: number; high: number; unit: string };
  localContext: string;
  contractorTypes: string[];
  faqs: SeoFaq[];
  relatedProblemPages: { slug: string; citySlug: string; label: string }[];
  relatedServicePages: { slug: string; citySlug: string; label: string }[];
  nearbyCityPages: { slug: string; problemSlug: string; label: string }[];
  searchUrl: string;
  jsonLd: Record<string, unknown>;
}

export function buildProblemLocationPage(
  problemSlug: string,
  citySlug: string
): ProblemLocationPageData | null {
  const problem = getProblemBySlug(problemSlug);
  const city = getCityBySlug(citySlug);
  if (!problem || !city) return null;

  const h1 = `${problem.name} à ${city.name}`;
  const metaTitle = `${problem.name} ${city.name} | UNPRO`;
  const metaDescription = `Trouvez un entrepreneur fiable pour ${problem.name.toLowerCase()} à ${city.name}. Décrivez votre projet à Clara pour vérifier les disponibilités.`;

  const intro = `${problem.shortDescription} À ${city.name}, les conditions locales (${city.climateTags.join(", ")}) peuvent aggraver ce problème. Clara vous aide à vérifier si un professionnel est disponible dans votre secteur.`;

  const localContext = `${city.housingHints} Le climat de ${city.name} (${city.climateTags.join(", ")}) peut contribuer directement à ce type de problème. Une intervention adaptée aux conditions locales est essentielle.`;

  const urgencyLabel = { low: "Faible", medium: "Moyenne", high: "Élevée", critical: "Critique" }[problem.urgency];

  const faqs = getFaqsByTopics(problem.contractorTypes.concat([problem.slug]), 5);

  const relatedProblemPages = problem.relatedProblems
    .map((p) => getProblemBySlug(p))
    .filter((p): p is SeoProblem => !!p)
    .map((p) => ({ slug: p.slug, citySlug: city.slug, label: `${p.name} à ${city.name}` }));

  const relatedServicePages = problem.relatedServices
    .map((s) => getServiceBySlug(s))
    .filter((s): s is SeoService => !!s)
    .map((s) => ({ slug: s.slug, citySlug: city.slug, label: `${s.name} à ${city.name}` }));

  const nearbyCityPages = getNearbyCityObjects(city).map((nc) => ({
    slug: nc.slug,
    problemSlug: problem.slug,
    label: `${problem.name} à ${nc.name}`,
  }));

  const searchUrl = `/conversation?q=${encodeURIComponent(`${problem.name} à ${city.name}`)}&lang=fr`;

  // JSON-LD structured data
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: `Comment résoudre : ${h1}`,
    description: problem.shortDescription,
    step: problem.whatToCheck.map((step, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      text: step,
    })),
    estimatedCost: {
      "@type": "MonetaryAmount",
      currency: "CAD",
      minValue: problem.costEstimate.low,
      maxValue: problem.costEstimate.high,
    },
  };

  return {
    h1, metaTitle, metaDescription, intro,
    symptoms: problem.symptoms, commonCauses: problem.commonCauses,
    risks: problem.risks, whatToCheck: problem.whatToCheck,
    urgency: urgencyLabel, costEstimate: problem.costEstimate,
    localContext, contractorTypes: problem.contractorTypes,
    faqs, relatedProblemPages, relatedServicePages, nearbyCityPages, searchUrl, jsonLd,
  };
}

// ─── Sitemap helpers ────────────────────────────────────────────────

export function getAllServiceLocationSlugs(): { service: string; city: string }[] {
  return SEO_SERVICES.flatMap((s) => SEO_CITIES.map((c) => ({ service: s.slug, city: c.slug })));
}

export function getAllProblemLocationSlugs(): { problem: string; city: string }[] {
  return SEO_PROBLEMS.flatMap((p) => SEO_CITIES.map((c) => ({ problem: p.slug, city: c.slug })));
}

export function getAllGuideSlugs(): string[] {
  return SEO_GUIDES.map((g) => g.slug);
}

/** Total programmatic page count */
export function getTotalSeoPageCount(): number {
  return (SEO_SERVICES.length * SEO_CITIES.length) + (SEO_PROBLEMS.length * SEO_CITIES.length) + SEO_GUIDES.length;
}
