/**
 * UNPRO — Main Layout (Dark Sharp System)
 * Above-the-fold = static shell. All non-critical UI is deferred until
 * after first user interaction or idle to keep mobile TBT low.
 */

import type { ReactNode } from "react";
import { useEmbedMode } from "@/features/connect/EmbedModeContext";
import { lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
import SmartHeader from "@/components/navigation/SmartHeader";
import SectionMemoireMaison from "@/components/layout/SectionMemoireMaison";
import SiteFooterPremium from "@/components/layout/SiteFooterPremium";
import LegalFooterBar from "@/components/legal/LegalFooterBar";
import FooterSEOGrid from "@/components/navigation/FooterSEOGrid";
import { useLanguage } from "@/components/ui/LanguageToggle";
import DeferredAfterInteractive from "@/components/system/DeferredAfterInteractive";
import PageShell from "@/layouts/PageShell";
import BottomDockSafeArea from "@/components/layout/BottomDockSafeArea";

const AlexCompanionOrb = lazy(() => import("@/components/alex/AlexCompanionOrb"));
const MobileBottomNav = lazy(() => import("@/components/home-unicorn/BottomDockGlass"));
const CommandPalette = lazy(() => import("@/components/navigation/CommandPalette"));
const SeoStructuredDataInjector = lazy(() => import("@/seo/components/SeoStructuredDataInjector"));
const MobileQAOverlay = lazy(() => import("@/components/dev/MobileQAOverlay"));

import { useJourneyTracker } from "@/hooks/useJourneyTracker";

// Journey tracker runs only after interaction so it never blocks first paint.
function DeferredJourneyTracker() {
  useJourneyTracker();
  return null;
}

interface MainLayoutProps {
  children: ReactNode;
  hideMemorySection?: boolean;
  hideFooter?: boolean;
}

const MainLayout = ({ children, hideMemorySection, hideFooter }: MainLayoutProps) => {
  const { pathname } = useLocation();
  const { lang } = useLanguage();
  const embed = useEmbedMode();

  const showAlex = !["/alex", "/", "/index"].includes(pathname) && !pathname.startsWith("/conversation");
  const showSEOGrid = ["/problemes", "/services", "/villes", "/professionnels"].some(
    (prefix) => pathname.startsWith(prefix)
  );
  // SmartHeader is now shown everywhere, including `/` (the "fin des 3 soumissions"
  // home has no header of its own and needs logo + nav + FR/EN toggle).
  const showSmartHeader = true;
  // Light homeowner surface: header + content share the `.home-light` tokens
  // (white glass nav, royal-blue actions) while the footer stays navy.
  const isLightHome = pathname === "/" || pathname === "/index";

  // UNPRO Connect: inside an embed frame the page renders without navigation or footer.
  if (embed) return <>{children}</>;

  return (
    <div
      className={`min-h-[100svh] flex flex-col relative w-full max-w-full overflow-visible${
        isLightHome ? " home-light" : ""
      }`}
    >
      {/* Cinematic background now lives in src/app/App.tsx (StableBackgroundLayer)
          — mounted once above the router so route changes never remount it. */}



      {showSmartHeader && <SmartHeader />}
      <PageShell variant="marketing" dockSafe={!isLightHome} className="flex-1 relative z-0">{children}</PageShell>

      {showSEOGrid && <FooterSEOGrid />}
      {!hideMemorySection && <SectionMemoireMaison />}
      {!isLightHome && !hideFooter && <SiteFooterPremium />}
      {!hideFooter && <LegalFooterBar withLogo={isLightHome} />}
      {/* Global dock-safe spacer — guarantees footer + last block clear
          the fixed BottomDock on mobile even if body:has() is unsupported. */}
      {!isLightHome && <BottomDockSafeArea />}

      {/* All deferred — never blocks first paint */}
      <DeferredAfterInteractive>
        <Suspense fallback={null}>
          {!isLightHome && <MobileBottomNav />}
          {showAlex && (
            <div className="hidden md:block">
              <AlexCompanionOrb />
            </div>
          )}
          <CommandPalette lang={lang} />
          <SeoStructuredDataInjector />
          <DeferredJourneyTracker />
          <MobileQAOverlay />
        </Suspense>
      </DeferredAfterInteractive>
    </div>
  );
};

export default MainLayout;
