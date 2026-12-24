/**
 * UNPRO — Structured Mobile Drawer (Intent-Based)
 */
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Phone, UserRound, PackageCheck } from "lucide-react";
import { PUBLIC_PHONE } from "@/config/publicContact";
import { logFunnelEvent } from "@/lib/analytics/logFunnelEvent";
import { useAuth } from "@/hooks/useAuth";
import { useScrollLock } from "@/hooks/useScrollLock";
import { useAlexVoice } from "@/contexts/AlexVoiceContext";
import { useLanguage } from "@/components/ui/LanguageToggle";
import LanguageToggle from "@/components/ui/LanguageToggle";
import ThemeSwitcher from "@/components/theme/ThemeSwitcher";
import { getDrawerSections } from "@/config/navigationConfig";
import { resolveIcon } from "./IconResolver";
import BadgePersonaActiveNavigation from "./BadgePersonaActiveNavigation";
import MenuRoleSwitcherUniversal from "./MenuRoleSwitcherUniversal";
import HeaderSearch from "./HeaderSearch";
import SmartCTA from "@/components/cta/SmartCTA";
import MegaMenuMobileSection from "./MobileMenu";
import type { UserRole } from "@/types/navigation";
import ServiceUniverseLinks from "@/components/menu/ServiceUniverseLinks";

interface Props {
  onClose: () => void;
  ctx: any;
  activeRole: string;
  isHome?: boolean;
}

export default function DrawerNavigationMobileIntent({
  onClose,
  ctx,
  activeRole,
  isHome = false,
}: Props) {
  const { signOut } = useAuth();
  const { lang, setLang } = useLanguage();
  const { openAlex } = useAlexVoice();
  const isGuest = !ctx;

  const sections = getDrawerSections(activeRole as UserRole | "guest");

  const dashboardTo = activeRole === "admin" ? "/admin" : activeRole === "contractor" ? "/pro" : "/dashboard";
  const accountTo = activeRole === "contractor" ? "/pro/account" : "/dashboard/account";
  const drawerTop = isHome
    ? "calc(66px + env(safe-area-inset-top))"
    : "calc(3rem + env(safe-area-inset-top))";

  // Page scroll stays locked while the drawer is open; only the drawer content scrolls.
  useScrollLock(true);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-x-0 bottom-0 z-[55]"
      style={{ top: drawerTop }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-xl" onClick={onClose} />

      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 300 }}
        className="absolute right-0 top-0 bottom-0 w-full max-w-sm bg-card flex flex-col"
      >
        <div className="p-5 flex-1 overflow-y-auto overscroll-contain">
          {/* Header — the top bar above already shows the logo and the close control. */}


          {/* Mobile-only display controls — kept out of the top bar. */}
          <div className="mb-3 flex min-h-12 items-center justify-between gap-3 border-y border-border/30 py-2">
            <LanguageToggle lang={lang} onChange={setLang} />
            <ThemeSwitcher variant="light-dark" />
          </div>

          <Link
            to={ctx ? accountTo : "/role"}
            onClick={onClose}
            className="mb-5 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/40"
          >
            <UserRound className="h-5 w-5 text-muted-foreground" />
            {ctx
              ? lang === "en" ? "My profile" : "Mon profil"
              : lang === "en" ? "Sign in" : "Connexion"}
          </Link>

          {/* Search */}
          <div className="mb-5"><ServiceUniverseLinks lang={lang} onClose={onClose} /></div>
          <div className="mb-5">
            <HeaderSearch lang={lang} variant="mobile" onClose={onClose} />
          </div>

          {/* Public call line — shared guest + signed-in, near the quick actions. */}
          <a
            href={PUBLIC_PHONE.tel}
            onClick={() => {
              void logFunnelEvent({ event_type: "call_cta_clicked", metadata: { context: "mobile_drawer", route: window.location.pathname } });
              onClose();
            }}
            aria-label={lang === "en" ? `Call UNPRO at ${PUBLIC_PHONE.display}` : `Appeler UNPRO au ${PUBLIC_PHONE.display}`}
            className="mb-5 flex min-h-11 items-center gap-3 rounded-xl border border-primary/25 bg-primary/10 px-3 text-sm font-medium text-primary-tint transition-colors hover:bg-primary/15"
          >
            <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
            {lang === "en" ? "Call UNPRO" : "Appeler UNPRO"}
            <span className="ml-auto text-xs font-normal text-muted-foreground">{PUBLIC_PHONE.display}</span>
          </a>

          <Link
            to={lang === "en" ? "/strategic-partnerships" : "/partenariats-strategiques"}
            onClick={onClose}
            className="mb-5 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/40"
          >
            <PackageCheck className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            {lang === "en" ? "Partnerships" : "Partenariats"}
          </Link>
          <Link
            to={lang === "en" ? "/suppliers" : "/fournisseurs"}
            onClick={onClose}
            className="mb-5 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/40"
          >
            <PackageCheck className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            {lang === "en" ? "Suppliers" : "Fournisseurs"}
          </Link>
          <Link
            to={lang === "en" ? "/chartered-appraisers" : "/evaluateurs"}
            onClick={onClose}
            className="mb-5 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/40"
          >
            <PackageCheck className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            {lang === "en" ? "Appraisers" : "Évaluateurs"}
          </Link>

          {!isGuest ? (
            <>
              {/* Section 1 — Active persona + role switcher */}
              <div className="mb-5 space-y-3">
                <BadgePersonaActiveNavigation />
                <MenuRoleSwitcherUniversal onSwitch={onClose} />
              </div>

              {/* Dashboard link */}
              <Link
                to={dashboardTo}
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-3 rounded-xl btn-liquid-metal font-semibold text-sm mb-4"
              >
                {lang === "en" ? "Dashboard" : "Tableau de bord"}
              </Link>

              {/* Drawer sections */}
              {sections.map((section) => (
                <div key={section.id} className="mb-4">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2 px-1">
                    {lang === "en" && section.labelEn ? section.labelEn : section.label}
                  </p>
                  <div className="space-y-0.5">
                    {section.items.map((item) => {
                      const Icon = resolveIcon(item.icon);
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-foreground hover:bg-muted/40 transition-colors"
                        >
                          <Icon className="h-4 w-4 text-muted-foreground" />
                          {lang === "en" && item.labelEn ? item.labelEn : item.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Clara CTA */}
              <button
                onClick={() => { onClose(); openAlex("general"); }}
                className="flex items-center gap-3 px-3 py-3 rounded-xl bg-gradient-to-r from-primary/10 to-secondary/10 text-foreground font-medium text-sm mb-4 w-full text-left"
              >
                ✨ {lang === "en" ? "Talk to Clara" : "Parler à Clara"}
              </button>

              {/* Footer */}
              <div className="mt-auto pt-4 border-t border-border/30 space-y-1">
                <Link to="/settings" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-muted-foreground hover:bg-muted/40 transition-colors">
                  {lang === "en" ? "Settings" : "Paramètres"}
                </Link>
                <button
                  onClick={() => { signOut(); onClose(); }}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-destructive hover:bg-destructive/5 transition-colors w-full text-left"
                >
                  {lang === "en" ? "Sign Out" : "Déconnexion"}
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Guest quick actions */}
              <div className="space-y-1 mb-6">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2 px-1">
                  {lang === "en" ? "Quick Actions" : "Actions rapides"}
                </p>
                <Link to="/role" onClick={onClose} className="flex items-center gap-3 px-3 py-3 rounded-xl btn-liquid-metal font-semibold text-sm">
                  {lang === "en" ? "Get Started Free" : "Commencer gratuitement"}
                </Link>
                <button
                  onClick={() => { onClose(); openAlex("general"); }}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl bg-gradient-to-r from-primary/10 to-secondary/10 text-foreground font-medium text-sm w-full text-left"
                >
                  ✨ {lang === "en" ? "Talk to Clara" : "Parler à Clara"}
                </button>
                <Link to="/proprietaires/passeport-maison" onClick={onClose} className="flex items-center gap-3 px-3 py-3 rounded-xl surface-metal-glass text-foreground font-medium text-sm">
                  {lang === "en" ? "Create My Home Passport" : "Créer mon Passeport Maison"}
                </Link>
              </div>

              {/* Guest sections */}
              {sections.map((section) => (
                <div key={section.id} className="mb-4">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2 px-1">
                    {lang === "en" && section.labelEn ? section.labelEn : section.label}
                  </p>
                  <div className="space-y-0.5">
                    {section.items.map((item) => {
                      const Icon = resolveIcon(item.icon);
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-foreground hover:bg-muted/40 transition-colors"
                        >
                          <Icon className="h-4 w-4 text-muted-foreground" />
                          {lang === "en" && item.labelEn ? item.labelEn : item.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}

              <MegaMenuMobileSection lang={lang} onClose={onClose} />
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
