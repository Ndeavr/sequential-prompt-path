import { useState, type MouseEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Expand, Loader2, Pencil } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/ui/LanguageToggle";
import ContractorPublicExperience from "@/features/contractorProfile/public/ContractorPublicExperience";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useContractorProfile } from "@/hooks/useContractor";
import { useContractorFullProfile } from "@/hooks/useContractorPublicPage";

const COPY = {
  fr: {
    title: "Aperçu du profil", eyebrow: "Aperçu privé", heading: "Voici votre profil public",
    sub: "Il s’affiche ici exactement comme pour les propriétaires.", edit: "Modifier le profil",
    full: "Voir le profil en plein écran", saved: "Modifications enregistrées", frame: "Touchez le cadre ou le logo pour modifier",
    unavailable: "Aperçu indisponible", unavailableSub: "Connectez-vous au compte propriétaire de ce profil pour le prévisualiser.",
    admin: "Aperçu administrateur — cette fiche appartient à un autre compte.",
  },
  en: {
    title: "Profile preview", eyebrow: "Private preview", heading: "Here is your public profile",
    sub: "It appears here exactly as homeowners see it.", edit: "Edit profile",
    full: "View the profile full screen", saved: "Changes saved", frame: "Tap the frame or the logo to edit",
    unavailable: "Preview unavailable", unavailableSub: "Sign in to the account that owns this profile to preview it.",
    admin: "Administrator preview — this profile belongs to another account.",
  },
};

export default function PageProPublicProfile() {
  const { isLoading: authLoading, isAdmin } = useAuth();
  const { contractorId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { lang } = useLanguage();
  const t = COPY[lang] ?? COPY.fr;
  const { data: ownedProfile, isLoading: ownerLoading } = useContractorProfile();
  const isOwner = !!ownedProfile?.id && ownedProfile.id === contractorId;
  // Un administrateur peut prévisualiser une autre fiche; la base refuse tout autre compte.
  const asAdmin = !isOwner && isAdmin && /^[0-9a-f-]{36}$/i.test(contractorId);
  const { data: adminTarget, isLoading: targetLoading } = useQuery({
    queryKey: ["contractor-profile-admin-target", contractorId],
    enabled: asAdmin && !ownerLoading,
    queryFn: async () => {
      const { data, error } = await supabase.from("contractors").select("id, slug, business_name").eq("id", contractorId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const target = isOwner ? ownedProfile : asAdmin ? adminTarget : null;
  // Le slug charge la fiche publique complète (logo, photos, note); sinon repli par identifiant.
  const { data, isLoading } = useContractorFullProfile(target ? target.slug || target.id : undefined);
  const saved = (location.state as { saved?: boolean } | null)?.saved === true;
  const [opening, setOpening] = useState(false);

  const openEditor = () => {
    if (opening) return;
    setOpening(true);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const editor = isOwner ? "/pro/profile" : `/pro/profile?contractor=${contractorId}`;
    window.setTimeout(() => navigate(editor), reduce ? 0 : 420);
  };
  // Seuls le cadre et le logo ouvrent l'éditeur : les liens de la fiche restent utilisables.
  const onFrameClick = (event: MouseEvent<HTMLDivElement>) => {
    const el = event.target as HTMLElement;
    if (el === event.currentTarget || el.closest("[data-frame-edge],[data-profile-logo]")) openEditor();
  };

  if (authLoading || ownerLoading || targetLoading || isLoading) {
    return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  if (!target || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
        <div><h1 className="text-xl font-bold">{t.unavailable}</h1><p className="mt-2 text-sm text-muted-foreground">{t.unavailableSub}</p></div>
      </div>
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[radial-gradient(circle_at_50%_10%,hsl(var(--primary)/0.18),transparent_35%),linear-gradient(180deg,hsl(var(--background)),hsl(var(--muted)/0.3))] px-3 py-7 sm:px-6 lg:py-12">
      <Helmet><title>{t.title} — {target.business_name}</title></Helmet>
      <div className="mx-auto max-w-6xl">
        <div className="mb-7 flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">{t.eyebrow}</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{t.heading}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{asAdmin ? t.admin : t.sub}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="h-11 w-11" aria-label={t.edit} title={t.edit} onClick={openEditor}><Pencil className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" className="h-11 w-11" aria-label={t.full} title={t.full} onClick={() => navigate(`/contractors/${contractorId}`)}><Expand className="h-4 w-4" /></Button>
          </div>
        </div>

        {saved && (
          <div role="status" className="mx-auto mb-5 flex w-fit items-center gap-2 rounded-full border border-success/30 bg-success/10 px-4 py-2 text-sm font-semibold text-success shadow-lg">
            <CheckCircle2 className="h-4 w-4" />{t.saved}
          </div>
        )}

        <div className="relative mx-auto w-[88%] max-w-[430px] [perspective:1600px] sm:w-full">
          <div className="absolute -inset-8 -z-10 rounded-[4rem] bg-primary/15 blur-3xl" />
          <div
            data-testid="profile-phone-frame"
            data-opening={opening}
            title={t.frame}
            onClick={onFrameClick}
            className={`cursor-pointer rounded-[2.8rem] border-[9px] border-foreground/20 bg-foreground/20 p-1.5 transition-[transform,box-shadow] duration-[420ms] ease-[cubic-bezier(.22,1,.36,1)] will-change-transform motion-reduce:transition-none [&_[data-profile-logo]]:cursor-pointer ${opening
              ? "[transform:none] shadow-[0_30px_70px_-30px_hsl(var(--foreground)/0.7)]"
              : "[transform:rotateY(-8deg)_rotateX(2deg)] shadow-[28px_45px_90px_-30px_hsl(var(--foreground)/0.8),10px_12px_35px_-15px_hsl(var(--primary)/0.45)]"}`}
          >
            <div data-frame-edge className="mx-auto mb-1 h-5 w-24 rounded-full bg-background" aria-hidden="true" />
            <div className="h-[73vh] min-h-[620px] cursor-auto overflow-y-auto rounded-[2rem] bg-background [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <ContractorPublicExperience profileData={data} compact />
            </div>
            <div data-frame-edge className="mx-auto my-2 h-1 w-24 rounded-full bg-white/25" aria-hidden="true" />
          </div>
        </div>
      </div>
    </main>
  );
}
