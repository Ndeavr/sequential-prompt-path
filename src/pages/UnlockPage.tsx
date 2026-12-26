/**
 * UNPRO — Unlock Landing Page
 * Dynamic intent-based landing page for QR scans and shared links.
 * New users are prompted to create a free account before continuing.
 */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/components/ui/LanguageToggle";
import MainLayout from "@/layouts/MainLayout";
import { QR_INTENTS, type QrIntent } from "@/config/qrIntents";
import { logQrScan, getAmbassadorOfferStatus } from "@/services/qrSharing";
import { captureAttribution } from "@/hooks/useReferralAttribution";
import { useAuth } from "@/hooks/useAuth";
import { saveAuthIntent } from "@/services/auth/authIntentService";
import {
  Crown, Shield, Zap, Check,
  ChefHat, Bath, Search, AlertTriangle, Palette, Building2, UserPlus, Award, Sparkles,
  ArrowRight, Lock,
} from "lucide-react";

const ICON_MAP: Record<string, React.ElementType> = {
  ChefHat, Bath, Search, AlertTriangle, Palette, Building2, UserPlus, Award, Crown, Sparkles,
};

const UnlockPage = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const intentSlug = params.get("intent") || "ai-design";
  const referrerId = params.get("referrer_id");
  const variant = params.get("variant") || "a";
  const source = params.get("source") || "link";

  const intent = useMemo(
    () => QR_INTENTS.find((i) => i.slug === intentSlug) || QR_INTENTS[4],
    [intentSlug]
  );

  const isAmbassador = intentSlug === "ambassador-lifetime";
  const [offerStatus, setOfferStatus] = useState<{ remaining: number; totalSlots: number } | null>(null);

  // Track scan on mount
  useEffect(() => {
    logQrScan({ intentSlug, referrerUserId: referrerId || undefined, variant, sessionId: crypto.randomUUID() });
    captureAttribution(params);
  }, []);

  // Fetch ambassador scarcity
  useEffect(() => {
    if (!isAmbassador) return;
    let active = true;
    const refresh = () => {
      if (document.hidden) return;
      getAmbassadorOfferStatus().then(value => { if (active) setOfferStatus(value); })
        .catch(() => { if (active) setOfferStatus(null); });
    };
    refresh();
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isAmbassador]);

  const handleCTA = () => {
    const destination = intent.destinationPath;
    if (user) {
      navigate(destination);
    } else {
      // Save intent so user is redirected after signup/login
      saveAuthIntent({
        returnPath: destination,
        action: "unlock_intent",
        metadata: { intent: intentSlug, referrerId, variant },
      });
      navigate("/signup");
    }
  };

  if (isAmbassador) {
    return <AmbassadorLanding remaining={offerStatus?.remaining} />;
  }

  return <GenericIntentLanding intent={intent} onCTA={handleCTA} isAuthenticated={!!user} />;
};

export default UnlockPage;

/* ─── Generic Intent Landing ─── */

function GenericIntentLanding({
  intent,
  onCTA,
  isAuthenticated,
}: {
  intent: QrIntent;
  onCTA: () => void;
  isAuthenticated: boolean;
}) {
  const Icon = ICON_MAP[intent.icon] || Sparkles;
  const randomCopy = intent.copyVariants[0];

  return (
    <MainLayout>
      <div className="min-h-[85vh] flex flex-col items-center justify-center px-5 py-10">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-sm text-center"
        >
          {/* Icon */}
          <div className={`h-16 w-16 rounded-2xl mx-auto mb-5 flex items-center justify-center bg-gradient-to-br ${intent.gradient} ring-1 ring-border/10 shadow-lg`}>
            <Icon className="h-8 w-8 text-primary" />
          </div>

          {/* Badge */}
          {intent.badge && (
            <Badge className="mb-3 bg-primary/10 text-primary border-0 text-[11px]">{intent.badge}</Badge>
          )}

          {/* Title */}
          <h1 className="text-xl sm:text-2xl font-bold text-foreground font-display leading-tight mb-2">
            {intent.subtitleFr}
          </h1>

          {/* Copy */}
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            {randomCopy}
          </p>

          {/* CTA */}
          <Button
            onClick={onCTA}
            size="lg"
            className="w-full rounded-2xl h-12 text-base font-semibold gap-2 shadow-lg shadow-primary/20"
          >
            {isAuthenticated ? (
              <>
                {intent.ctaFr}
                <ArrowRight className="h-4 w-4" />
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                Créer mon compte gratuit
              </>
            )}
          </Button>

          {!isAuthenticated && (
            <p className="text-xs text-muted-foreground mt-3">
              Déjà membre ?{" "}
              <Link to="/login" className="text-primary font-medium hover:underline">
                Connexion
              </Link>
            </p>
          )}

          {/* Trust signals */}
          {!isAuthenticated && (
            <div className="mt-8 flex items-center justify-center gap-4 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1"><Shield className="h-3 w-3" /> Gratuit</span>
              <span className="flex items-center gap-1"><Zap className="h-3 w-3" /> 30 secondes</span>
              <span className="flex items-center gap-1"><Check className="h-3 w-3" /> Sans engagement</span>
            </div>
          )}
        </motion.div>
      </div>
    </MainLayout>
  );
}

function AmbassadorLanding({ remaining }: { remaining?: number }) {
  const { lang } = useLanguage();
  const [params] = useSearchParams();
  const en = (params.get("lang") || lang) === "en";
  const soldOut = remaining === 0;
  const status = remaining == null
    ? (en ? "Availability confirmed at checkout" : "Disponibilité à confirmer sur Stripe")
    : soldOut ? (en ? "Sold out" : "Complet")
    : en ? `${remaining} of 50 spots left` : `${remaining} place${remaining === 1 ? "" : "s"} restante${remaining === 1 ? "" : "s"} sur 50`;
  return <MainLayout>
    <section className="bg-gradient-to-b from-amber-500/10 to-transparent px-4 pt-8 pb-40">
      <div className="mx-auto max-w-xl text-center space-y-4">
        <Crown className="mx-auto h-10 w-10 text-amber-500" />
        <p className="font-semibold">{en ? "Pioneer membership · 50 Québec businesses" : "Membre pionnier · 50 entreprises du Québec"}</p>
        <p role="status" className="inline-block rounded-full bg-amber-500/15 px-4 py-2 font-bold text-amber-800 dark:text-amber-300">{status}</p>
        <h1 className="text-3xl font-bold tracking-tight">{en ? "10 years of exclusive appointments" : "10 ans de rendez-vous exclusifs"}</h1>
        <p>{en ? "UNPRO guarantees one qualified appointment for every slot you open to UNPRO. If any are unfilled after 10 years, your membership continues free until they are booked." : "UNPRO garantit un rendez-vous qualifié par plage ouverte à UNPRO. S’il reste des plages à combler après 10 ans, votre adhésion est prolongée gratuitement jusqu’à ce que ces rendez-vous soient réservés."}</p>
        <div className="rounded-3xl border bg-card p-5 shadow-sm space-y-3">
          <p>{en ? "One-time payment before tax" : "Paiement unique avant taxes"}</p>
          <p className="text-4xl font-bold whitespace-nowrap">{en ? "CA$19,980" : "19 980 $ CA"}</p>
          <p>{en ? "Total including GST and QST" : "Total avec TPS et TVQ"} <strong className="whitespace-nowrap">{en ? "CA$22,972.01" : "22 972,01 $ CA"}</strong></p>
          <p className="text-sm text-muted-foreground">{en ? "Québec billing address required. One membership per business. No automatic renewal. No guarantee of signed contracts." : "Adresse de facturation au Québec requise. Une adhésion par entreprise. Aucun renouvellement automatique. Aucun contrat de travaux garanti."}</p>
          <Button asChild className="w-full min-h-12"><a href={soldOut ? "/entrepreneurs" : "https://buy.stripe.com/28E00ibB01Az14kg5524003"}>{soldOut ? (en ? "Other plans" : "Voir les autres formules") : (en ? "Pay with Stripe" : "Payer sur Stripe")}</a></Button>
        </div>
      </div>
    </section>
  </MainLayout>;
}
