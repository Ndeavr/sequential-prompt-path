import { useCallback, useEffect, useMemo, useRef, useState, type HTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, ExternalLink, Images, MapPin, MessageCircleMore, Phone, ShieldCheck, Sparkles, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import ProfessionalVerificationsCard from "@/components/compliance/ProfessionalVerificationsCard";
import ServiceTerritoryMap from "./ServiceTerritoryMap";
import ProfileSummary, { areaLabel } from "./ProfileSummary";
import { publicProfileAction } from "./profileAction";
import { requestedContractorDisplay, requestedContractorCopy, validatedGoogleMapsUrl } from "@/lib/brand/canonicalContractor";
import { useGold } from "@/features/gold/useGold";
import GoldBadge from "@/features/gold/GoldBadge";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { useAlexVoice } from "@/contexts/AlexVoiceContext";
import { useContractorPublicProjects, useContractorReviewSources, useHomeownerContractorCompatibility } from "@/hooks/useContractorPublicPage";
import { usePublicContractorReviews } from "@/hooks/usePublicContractors";
import { useAuth } from "@/hooks/useAuth";
import type { Json } from "@/integrations/supabase/types";
import "./publicProfile.css";

type ContractorRecord = {
  id?: string; slug?: string | null; unpro_registered_at?: string | null;
  business_name?: string | null; specialty?: string | null; city?: string | null;
  public_status?: string | null; logo_url?: string | null; portfolio_urls?: string[] | null;
  profession_code?: string | null; neq?: string | null; rbq_number?: string | null;
  description?: string | null; legal_name?: string | null; website?: string | null; phone?: string | null;
  rating?: number | null; review_count?: number | null; google_business_url?: string | null;
  booking_enabled?: boolean | null; is_accepting_appointments?: boolean | null;
};
type ProfileData = ContractorRecord & {
  contractor?: ContractorRecord;
  projects?: Array<{ id: string; title?: string | null; city?: string | null; year?: number | null; description?: string | null; before_url?: string | null; after_url?: string | null; photos?: Json }>;
  services?: Array<{ service_name_fr?: string | null; service_name_en?: string | null; description_fr?: string | null; description_en?: string | null }>;
  service_areas?: Array<{ city_name?: string | null; city_slug?: string | null; is_primary?: boolean | null }>;
  media?: Array<{ media_type?: string | null; public_url?: string | null; title?: string | null; description?: string | null; alt_text?: string | null }>;
};
const RAW_PUBLIC = /^https:\/\/raw\.githubusercontent\.com\/Ndeavr\/sequential-prompt-path\/[^/]+\/public(\/.+)$/;
// Native raster files extracted from the brand's official site (same artwork, crisp).
const NATIVE_ASSETS: Record<string, string> = {
  "/brands/isr/isr-logo-square.svg": "/brands/isr/isr-logo-official.png",
  "/brands/isr/cca-montreal-rive-nord-2027.svg": "/brands/isr/cca-montreal-rive-nord-2027.png",
};
export function resolvePublicAsset(url?: string | null) {
  if (!url) return null;
  const path = url.match(RAW_PUBLIC)?.[1] ?? (url.startsWith("/") ? url : null);
  if (!path) return url;
  return NATIVE_ASSETS[path] ?? path;
}


const tabs = [
  { id: "overview", label: "Aperçu", en: "Overview", icon: Sparkles },
  { id: "services", label: "Services", en: "Services", icon: Wrench },
  { id: "projects", label: "Réalisations", en: "Projects", icon: Images },
  { id: "territory", label: "Territoire", en: "Service area", icon: MapPin },
  { id: "verifications", label: "Vérifications", en: "Credentials", icon: ShieldCheck },
  { id: "reviews", label: "Avis", en: "Reviews", icon: MessageCircleMore },
] as const;

export default function ContractorPublicExperience({ profileData, compact = false }: { profileData: ProfileData; compact?: boolean }) {
  const record = profileData.contractor ?? profileData;
  const display = requestedContractorDisplay(record);
  const contractor = { ...record, business_name: display.name, specialty: display.specialty,
    phone: display.phone, description: requestedContractorCopy(record.slug, record.description) };
  const painting = contractor.slug === "la-boite-a-outils";
  const contractorId = contractor.id;
  const photoPreview = useWorkPhotoPreview(painting && contractorId === "2bf0f030-e6ea-4e03-bf6e-5b6060179075");
  const { lang } = useLanguage();
  const fr = lang === "fr";
  const t = (a: string, b: string) => fr ? a : b;
  const gold = useGold(contractorId);
  const clara = useAlexVoice();
  const { user } = useAuth();
  const { data: compatibility } = useHomeownerContractorCompatibility(contractorId);
  const { data: reviews = [] } = usePublicContractorReviews(contractorId);
  const { data: reviewSources = [] } = useContractorReviewSources(contractorId);
  const { data: queriedProjects = [] } = useContractorPublicProjects(contractorId);
  const projects = profileData.projects ?? queriedProjects;
  const areas = profileData.service_areas ?? [];
  const services = profileData.services ?? [];
  const serviceNames = contractorId === "2bf0f030-e6ea-4e03-bf6e-5b6060179075" && painting
    ? [
      t("Peinture intérieure", "Interior painting"),
      t("Réparation de plâtre", "Plaster repair"),
      t("Réparation de trous et de fissures", "Hole and crack repair"),
      t("Préparation et sablage des surfaces", "Surface preparation and sanding"),
      t("Peinture de murs et plafonds", "Wall and ceiling painting"),
      t("Peinture de portes, cadres et moulures", "Door, frame and trim painting"),
      t("Retouches et remise à neuf", "Touch-ups and refinishing"),
      t("Tirage de joints", "Drywall taping and joint finishing"),
      t("Réparation de gypse", "Drywall repair"),
      t("Peinture commerciale", "Commercial painting"),
    ]
    : Array.from(new Set((services.length ? services.map(s => !fr && s.service_name_en ? s.service_name_en : s.service_name_fr) : [contractor.specialty]).map(s => requestedContractorCopy(contractor.slug, s)).filter((s): s is string => !!s)));
  const media = useMemo(() => profileData.media ?? [], [profileData.media]);
  const awards = media.filter(m => m.media_type === "award" && m.public_url);
  const videos = media.filter(m => m.media_type === "video" && m.public_url);
  const images = useMemo(() => Array.from(new Set([
    ...media.filter(m => !m.media_type || ["photo", "before_after", "project"].includes(m.media_type)).map(m => resolvePublicAsset(m.public_url)),
    ...(contractor.portfolio_urls ?? []).map(resolvePublicAsset),
    ...projects.flatMap(p => [p.after_url, p.before_url, ...(Array.isArray(p.photos) ? p.photos.filter((v): v is string => typeof v === "string") : [])]),
  ].filter((v): v is string => !!v))), [media, contractor.portfolio_urls, projects]);
  const [brokenImages, setBrokenImages] = useState<string[]>([]);
  const [logoBroken, setLogoBroken] = useState(false);
  const visibleImages = images.filter(src => !brokenImages.includes(src));
  const cover = visibleImages[0];
  const imageFailed = (src: string) => setBrokenImages(prev => prev.includes(src) ? prev : [...prev, src]);
  const logoUrl = resolvePublicAsset(contractor.logo_url);
  const action = publicProfileAction(contractor, lang);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const [activeTab, setActiveTab] = useState<string>("overview");
  // Note Google : seulement avec un lien Google Maps vérifiable et une note réelle.
  const googleSource = reviewSources.find(source => source.source_name.toLowerCase().includes("google"));
  const googleReviewsUrl = googleSource?.profile_url
    ?? (Number(contractor.rating) > 0 && Number(contractor.review_count) > 0 ? validatedGoogleMapsUrl(contractor.google_business_url) : undefined);
  const hasReviews = reviews.length > 0 || reviewSources.length > 0 || !!googleReviewsUrl;
  const visibleTabs = tabs.filter(tab =>
    (tab.id !== "projects" || visibleImages.length > 0 || videos.length > 0) &&
    (tab.id !== "reviews" || hasReviews) &&
    (tab.id !== "services" || serviceNames.length > 0) &&
    (tab.id !== "territory" || areas.length > 0 || contractor.city)
  );
  const unproRating = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : null;
  const selectTab = (id: string) => {
    setActiveTab(id);
    sectionRefs.current[id]?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };
  const checkWithClara = () => {
    if (!contractorId) return;
    clara.openAlex("contractor_compatibility", `Le propriétaire veut vérifier si ${contractor.business_name} convient à son projet. Comprendre le besoin d'abord, une question à la fois. Recueillir seulement les renseignements manquants pour le projet actif, conserver l'adresse et le contexte déjà déclarés. Évaluer selon les données vérifiées seulement. Entrepreneur: ${contractorId}`);
  };
  const primary = (className = "") => action && (
    <Button asChild size="lg" className={`min-h-12 h-auto w-full gap-2 whitespace-normal rounded-button px-5 py-3 text-center ${className}`}>
      {action.kind === "booking" ? <Link to={user ? action.href : `/login?redirect=${encodeURIComponent(action.href)}`}><CalendarDays className="h-4 w-4 shrink-0" aria-hidden />{action.label}</Link> : <a href={action.href} {...(action.kind === "website" ? { target: "_blank", rel: "noopener noreferrer" } : {})}><Phone className="h-4 w-4 shrink-0" aria-hidden />{action.label}</a>}
    </Button>
  );
  const actions = <>
    {primary()}
    {action && action.kind !== "booking" && <p className="text-sm leading-relaxed text-text-secondary">{t("Contact direct · réservation en ligne non disponible", "Direct contact · online booking unavailable")}</p>}
  </>;
  const claraAction = contractorId && <Button variant="outline" onClick={checkWithClara} data-testid="profile-clara-cta" className="min-h-12 h-auto w-full gap-2 whitespace-normal rounded-button border-primary/30 bg-card py-3 text-primary"><MessageCircleMore className="h-4 w-4 shrink-0" aria-hidden />{t("Parler avec Clara", "Talk with Clara")}</Button>;

  if (new URLSearchParams(window.location.search).get("gold_badge") === "1") return <article className="contractor-public-light p-2"><GoldBadge member={gold.data} lang={lang} /></article>;

  return (
    <article className="contractor-public-light min-h-full" lang={fr ? "fr-CA" : "en-CA"}>
      <section ref={node => { sectionRefs.current.overview = node; }} className={`scroll-mt-24 px-5 pt-8 pb-7 ${compact ? "" : "sm:px-8 sm:pt-12 lg:px-12"}`}>
        <div className={`grid items-center gap-7 ${compact ? "" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12"}`}>
          <div className="min-w-0">
            <p className="mb-5 text-sm font-semibold text-primary">{contractor.specialty || t("Votre projet, votre professionnel", "Your project, your professional")}</p>
            <ProfileSummary name={contractor.business_name ?? ""} logoUrl={logoBroken ? null : logoUrl} onLogoError={() => setLogoBroken(true)} publicStatus={contractor.public_status} area={areaLabel(areas.find(a => a.is_primary)?.city_name ?? areas[0]?.city_name ?? contractor.city, areas.length, lang)} lang={lang} />
            {painting && <a href={`tel:${display.phone}`} className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline"><Phone className="h-4 w-4" aria-hidden />{display.phoneDisplay}</a>}
            {contractor.description && <p className="mt-5 whitespace-pre-line break-words text-base leading-relaxed text-text-body">{contractor.description}</p>}
            <div className={`mt-6 space-y-3 ${compact ? "" : "lg:max-w-sm"}`}>{actions}</div>
          </div>
          {cover && <figure className="min-w-0 overflow-hidden rounded-lg"><img {...photoPreview.photoProps} src={cover} alt={media.find(m => resolvePublicAsset(m.public_url) === cover)?.alt_text || t(`Réalisation de ${contractor.business_name}`, `Project by ${contractor.business_name}`)} onError={() => imageFailed(cover)} className="aspect-[4/3] w-full object-cover" loading="eager" decoding="async" /></figure>}
        </div>
      </section>
      <nav aria-label={t("Sections du profil", "Profile sections")} className="sticky top-14 z-20 overflow-x-auto border-y border-border bg-card [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex min-w-max px-3">
          {visibleTabs.map(({ id, label, en }) => <Button key={id} variant="ghost" onClick={() => selectTab(id)} aria-current={activeTab === id ? "page" : undefined} className={`h-12 rounded-none border-b-2 px-4 text-sm ${activeTab === id ? "border-primary text-primary" : "border-transparent text-text-secondary"}`}>{fr ? label : en}</Button>)}
        </div>
      </nav>
      <div className={`grid gap-8 px-5 pb-10 ${compact ? "" : "sm:px-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12 lg:px-12"}`}>
        <div className="min-w-0">
          {serviceNames.length > 0 && <section ref={node => { sectionRefs.current.services = node; }} className="profile-section" aria-labelledby="services-title">
            <h2 id="services-title">{t("Services offerts", "Services offered")}</h2>
            <ul className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">{serviceNames.map(service => <li key={service} className="flex items-start gap-3"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden /><span className="text-base text-text-body">{service}</span></li>)}</ul>
          </section>}
          {(visibleImages.length > 0 || videos.length > 0) && <section ref={node => { sectionRefs.current.projects = node; }} className="profile-section" aria-labelledby="projects-title">
            <h2 id="projects-title">{t("Le travail, en images", "The work, in pictures")}</h2>
            {projects.filter(p => p.before_url && p.after_url).map(project => <div key={project.id} className="mt-5">
              {project.title && <h3 className="mb-3 font-semibold">{project.title}</h3>}
              <div className="grid grid-cols-2 gap-3">{[{ src: project.before_url, label: t("Avant", "Before") }, { src: project.after_url, label: t("Après", "After") }].map(({ src, label }) => src && !brokenImages.includes(src) && <figure key={label}><img {...photoPreview.photoProps} src={src} alt={`${label} — ${project.title ?? contractor.business_name}`} onError={() => imageFailed(src)} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" /><figcaption className="mt-2 text-sm text-text-secondary">{label}</figcaption></figure>)}</div>
              {project.description && <p className="mt-3 text-sm leading-relaxed text-text-secondary">{project.description}</p>}
            </div>)}
            <div className="mt-5 grid grid-cols-2 gap-3">{visibleImages.map((src, index) => <img {...photoPreview.photoProps} key={src} src={src} alt={media.find(m => resolvePublicAsset(m.public_url) === src)?.alt_text || t(`Réalisation ${index + 1} de ${contractor.business_name}`, `Project ${index + 1} by ${contractor.business_name}`)} onError={() => imageFailed(src)} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />)}</div>
            {videos.map(video => video.public_url && <video key={video.public_url} src={video.public_url} controls playsInline preload="metadata" aria-label={video.title || t("Vidéo de réalisation", "Project video")} className="mt-5 w-full rounded-lg" />)}
          </section>}
          {contractor.description && <section className="profile-section"><h2>{t("À propos", "About")}</h2><p className="mt-4 whitespace-pre-line text-base leading-relaxed text-text-body">{contractor.description}</p></section>}
          {contractorId && <section ref={node => { sectionRefs.current.verifications = node; }} className="profile-section" aria-label={t("Vérifications", "Credentials")}><ProfessionalVerificationsCard contractorId={contractorId} professionCode={contractor.profession_code} businessName={contractor.business_name} neq={contractor.neq} rbqNumber={contractor.rbq_number} className="border-border bg-card" /></section>}
          {awards.length > 0 && <section className="profile-section"><h2>{t("Distinctions", "Recognition")}</h2><div className="mt-4 space-y-4">{awards.map(award => {
            const src = resolvePublicAsset(award.public_url);
            return <div key={src} className="flex items-center gap-4">{src && !brokenImages.includes(src) && <img src={src} onError={() => imageFailed(src)} alt={award.alt_text || award.title || t("Distinction externe", "External recognition")} loading="lazy" className="h-24 w-24 shrink-0 object-contain" />}<div className="min-w-0">{award.title && <h3 className="font-semibold">{award.title}</h3>}{award.description && <p className="mt-1 text-sm text-text-secondary">{award.description}</p>}</div></div>;
          })}</div></section>}
          {hasReviews && <section ref={node => { sectionRefs.current.reviews = node; }} className="profile-section" aria-labelledby="reviews-title"><h2 id="reviews-title">{t("Les avis, à la source", "Reviews, at the source")}</h2><div className="mt-4 space-y-4">
            {reviews.length > 0 && <ReviewSource title="Avis UNPRO" rating={unproRating} count={reviews.length} provenance={t("Source : avis publiés sur UNPRO", "Source: reviews published on UNPRO")} />}
            {googleReviewsUrl && <ReviewSource title="Avis Google" rating={(contractor.review_count ?? 0) > 0 ? contractor.rating ?? null : null} count={contractor.review_count ?? 0} provenance={t("Source : fiche Google", "Source: Google business profile")} href={googleReviewsUrl} lang={lang} />}
            {reviews.map(review => <blockquote key={review.id} className="border-l-2 border-primary pl-4">{review.content && <p className="text-base leading-relaxed text-text-body">{review.content}</p>}<p className="mt-2 text-sm text-text-secondary">UNPRO · {review.rating}/5{review.verification_status === "verified" ? t(" · Vérifié", " · Verified") : ""}</p></blockquote>)}
          </div></section>}
          {(areas.length > 0 || contractor.city) && <section ref={node => { sectionRefs.current.territory = node; }} className="profile-section" aria-labelledby="territory-title"><h2 id="territory-title">{t("Près de votre projet", "Near your project")}</h2><ServiceTerritoryMap businessName={contractor.business_name} areas={areas} fallbackCity={contractor.city} illustrationSrc={contractorId === "2bf0f030-e6ea-4e03-bf6e-5b6060179075" ? "/images/territories/montreal-laval-rive-sud.png" : undefined} /></section>}
          <section className="profile-section"><h2>{t("Votre prochaine étape", "Your next step")}</h2><div className="mt-5 max-w-sm space-y-3">{claraAction}</div>
            {painting && <a href={`tel:${display.phone}`} className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline"><Phone className="h-4 w-4" aria-hidden />{display.phoneDisplay}</a>}
            {(contractor.legal_name || contractor.website) && <div className="mt-5 space-y-2 text-sm text-text-secondary">{contractor.legal_name && <p>{contractor.legal_name}</p>}{publicProfileAction({ website: contractor.website }, lang)?.href && <a href={publicProfileAction({ website: contractor.website }, lang)?.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-primary underline">{t("Site officiel", "Official website")}<ExternalLink className="h-4 w-4" /></a>}</div>}
            <div className="mt-5"><GoldBadge member={gold.data} registeredAt={contractor.unpro_registered_at} lang={lang} /></div>
          </section>
        </div>
        {!compact && <aside className="hidden min-w-0 pt-8 lg:block"><div className="sticky top-32 space-y-4 border-l border-border pl-7"><h2 className="text-xl font-bold">{t("Parlons de votre projet", "Let’s talk about your project")}</h2><p className="text-base leading-relaxed text-text-secondary">{contractor.specialty}</p>{actions}{compatibility && <p className="text-sm text-text-secondary">{t("Compatibilité avec votre projet", "Compatibility with your project")} : {compatibility.score}%</p>}</div></aside>}
      </div>
      {photoPreview.image && createPortal(<div data-work-photo-preview role="dialog" aria-label={t("Aperçu de la photo", "Photo preview")} className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/85 p-4 pointer-events-none" style={{ animation: "work-photo-reveal 180ms ease-out" }}>
        <style>{`@keyframes work-photo-reveal { from { opacity: 0; } to { opacity: 1; } } @keyframes work-photo-enlarge { from { transform: scale(.96); } to { transform: scale(1); } } @media (prefers-reduced-motion: reduce) { [data-work-photo-preview], [data-work-photo-preview] img { animation: none !important; } }`}</style>
        <div data-work-photo-preview className="absolute inset-0 flex items-center justify-center p-4" style={{ animation: "work-photo-reveal 180ms ease-out" }}><img src={photoPreview.image.src} alt={photoPreview.image.alt} className="max-h-full max-w-full object-contain" style={{ animation: "work-photo-enlarge 180ms ease-out" }} draggable={false} /></div>
      </div>, document.body)}
    </article>
  );
}

function ReviewSource({ title, rating, count, provenance, href, lang = "fr" }: { title: string; rating: number | null; count: number; provenance: string; href?: string | null; lang?: "fr" | "en" }) {
  return <div className="rounded-lg border border-border bg-card p-4"><h3 className="font-semibold">{title}</h3>{rating != null && count > 0 && <p className="mt-2 text-lg font-bold">{rating.toFixed(1)} / 5 <span className="text-sm font-normal text-text-secondary">· {count} {lang === "fr" ? "avis" : "reviews"}</span></p>}{href && <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline">{lang === "fr" ? "Lire les avis sur Google" : "Read reviews on Google"}<ExternalLink className="h-4 w-4" /></a>}<p className="mt-2 text-sm text-text-secondary">{provenance}</p></div>;
}

// Only opted-in work photos participate; the overlay never intercepts native scrolling.
function useWorkPhotoPreview(enabled: boolean) {
  const [image, setImage] = useState<{ src: string; alt: string } | null>(null);
  const gesture = useRef<{ id: number; x: number; y: number; held: boolean; image: { src: string; alt: string } } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>();
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  const clearTimers = useCallback(() => {
    clearTimeout(holdTimer.current);
    clearTimeout(closeTimer.current);
  }, []);
  const cancel = useCallback(() => {
    clearTimers();
    gesture.current = null;
    setImage(null);
  }, [clearTimers]);
  const brief = useCallback((photo: { src: string; alt: string }) => {
    clearTimers();
    setImage(photo);
    closeTimer.current = setTimeout(() => setImage(null), 1500);
  }, [clearTimers]);
  useEffect(() => {
    if (!enabled) { cancel(); return; }
    const move = (event: PointerEvent) => {
      const press = gesture.current;
      if (press && event.pointerId === press.id && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancel();
    };
    const release = (event: PointerEvent) => {
      const press = gesture.current;
      if (!press || event.pointerId !== press.id) return;
      gesture.current = null;
      if (press.held) cancel(); else brief(press.image);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") cancel(); };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("scroll", cancel, true);
    window.addEventListener("keydown", escape);
    return () => {
      clearTimers();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("scroll", cancel, true);
      window.removeEventListener("keydown", escape);
    };
  }, [enabled, cancel, brief, clearTimers]);
  const photoProps: HTMLAttributes<HTMLImageElement> = enabled ? {
    role: "button", tabIndex: 0, draggable: false,
    style: { touchAction: "pan-y pinch-zoom", WebkitTouchCallout: "none", userSelect: "none", cursor: "zoom-in" },
    onContextMenu: event => event.preventDefault(),
    onDragStart: event => event.preventDefault(),
    onPointerDown: event => {
      if (event.button !== 0 || event.isPrimary === false) { cancel(); return; }
      cancel();
      const photo = event.currentTarget;
      const press = { id: event.pointerId, x: event.clientX, y: event.clientY, held: false, image: { src: photo.currentSrc || photo.src, alt: photo.alt } };
      gesture.current = press;
      holdTimer.current = setTimeout(() => {
        if (gesture.current !== press) return;
        press.held = true;
        setImage(press.image);
      }, 250);
    },
    // Pointer-up is authoritative: ignore all synthesized clicks, including after scrolling.
    onClick: event => event.preventDefault(),
    onKeyDown: event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) brief({ src: event.currentTarget.src, alt: event.currentTarget.alt });
      }
    },
  } : {};
  return { image, photoProps };
}
