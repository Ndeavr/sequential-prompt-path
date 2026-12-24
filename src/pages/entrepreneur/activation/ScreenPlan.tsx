/**
 * Screen 7 — Plan Recommendation
 * When Founder slots remain: single Founder card (offre d'entrée 350 $, paiement unique).
 * Otherwise: legacy 3-plan grid.
 */
import { ActivationDailyInline } from "@/components/entrepreneur/ActivationDailyPrice";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Check, Sparkles, Star, ChevronDown, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import FunnelLayout from "@/components/contractor-funnel/FunnelLayout";
import { useActivationFunnel } from "@/hooks/useActivationFunnel";
import { useHesitationRescue } from "@/hooks/useHesitationRescue";
import { useFounderSlots } from "@/hooks/useFounderSlots";
import StickyMobileCTA from "@/components/ui/StickyMobileCTA";
import { PUBLIC_CONTRACTOR_PLANS } from "@/config/contractorPlans";
import FounderOfferCard from "@/features/founderMode/FounderOfferCard";
import OfferDecisionCard from "@/components/offers/OfferDecisionCard";
import { useContractorOffer } from "@/hooks/useContractorOffer";

const PLANS = PUBLIC_CONTRACTOR_PLANS.map((p) => ({
  code: p.slug,
  name: p.name,
  price_monthly: p.monthlyPrice,
  appointments: p.appointmentsIncluded,
  features: p.features,
  recommended: p.featured,
  socialProof: p.featured ? "Choisi par 68% des entrepreneurs" : undefined,
  subtitle: p.subtitle,
}));

export default function ScreenPlan() {
  const navigate = useNavigate();
  const { state, updateFunnel } = useActivationFunnel();
  const [selectedPlan, setSelectedPlan] = useState(state.selected_plan && state.selected_plan !== "founder" ? state.selected_plan : "");
  const [showWhy, setShowWhy] = useState(false);
  const founder = useFounderSlots();
  useHesitationRescue({ screenKey: "plan" });

  const handleSelectPlan = async (planCode: string) => {
    setSelectedPlan(planCode);
    await updateFunnel({ selected_plan: planCode, billing_cycle: "monthly" });
  };

  const handleContinue = () => {
    // Aucun forfait choisi : activation standard 350 $, jamais un forfait par défaut.
    if (!selectedPlan) { void handleActivateFounder(); return; }
    updateFunnel({ selected_plan: selectedPlan, billing_cycle: "monthly" });
    navigate("/entrepreneur/activer/paiement");
  };

  const handleActivateFounder = async () => {
    await updateFunnel({ selected_plan: "founder", billing_cycle: "monthly" });
    navigate("/entrepreneur/activer/paiement");
  };

  // DÉCISION D'OFFRE — calculée par le serveur (ville + catégorie normalisée).
  const decisionCity =
    state.selected_zones?.[0] ||
    (state.imported_data?.city as string | undefined) ||
    null;
  const decisionCategory =
    state.selected_services?.[0] ||
    (state.imported_data?.category as string | undefined) ||
    (state.imported_data?.trade as string | undefined) ||
    null;
  const offer = useContractorOffer(decisionCity, decisionCategory);

  if (offer.decision.offer !== "unknown" || offer.loading || offer.error) {
    return (
      <FunnelLayout currentStep="plan_recommendation" showProgress={false}>
        <div className="max-w-lg mx-auto pb-28 sm:pb-0">
          <OfferDecisionCard
            decision={offer.decision}
            city={decisionCity}
            loading={offer.loading}
            error={offer.error}
            onRetry={offer.reload}
            onAcceptFree={() => navigate("/join/profile")}
            onAcceptExpress={handleActivateFounder}
            onPrecise={() => navigate("/entrepreneur/activer/profil")}
          />
        </div>
      </FunnelLayout>
    );
  }

  // FOUNDER PATH — show single card while slots remain
  if (!founder.loading && founder.remaining > 0) {
    return (
      <FunnelLayout currentStep="plan_recommendation" showProgress={false}>
        <div className="max-w-lg mx-auto pb-28 sm:pb-0">
          <FounderOfferCard onActivate={handleActivateFounder} />
          <StickyMobileCTA
            label={`Activer — 350 $ · ${founder.remaining}/${founder.total} places`}
            onClick={handleActivateFounder}
            icon={<ArrowRight className="w-5 h-5 mr-2" />}
          />
        </div>
      </FunnelLayout>
    );
  }



  return (
    <FunnelLayout currentStep="plan_recommendation" showProgress={false}>
      <div className="max-w-lg mx-auto pb-28 sm:pb-0">
        {/* AI recommendation */}
        <motion.div
          className="rounded-xl border border-primary/30 bg-primary/5 p-4 mb-4 flex items-start gap-3"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Sparkles className="w-5 h-5 text-primary mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-foreground">
              Selon votre territoire et votre capacité, le meilleur plan est{" "}
              <span className="text-primary font-bold">Premium</span>
            </p>
            <button
              onClick={() => setShowWhy(!showWhy)}
              className="text-xs text-primary/70 hover:text-primary mt-1 flex items-center gap-1"
            >
              Pourquoi Premium?
              <ChevronDown className={cn("w-3 h-3 transition-transform", showWhy && "rotate-180")} />
            </button>
            {showWhy && (
              <motion.ul
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="mt-2 space-y-1 text-xs text-muted-foreground"
              >
                <li>• Forte demande dans votre territoire</li>
                <li>• Plusieurs services sélectionnés</li>
                <li>• Calendrier de rendez-vous activé</li>
                <li>• Visibilité IA prioritaire incluse</li>
              </motion.ul>
            )}
          </div>
        </motion.div>

        {/* Social proof */}
        <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground mb-4">
          <Users className="w-3.5 h-3.5" />
          <span>147 profils activés ce mois</span>
        </div>

        {/* Plan cards */}
        <div className="space-y-3 mb-6">
          {PLANS.map((plan) => {
            const price = plan.price_monthly;
            const isSelected = selectedPlan === plan.code;

            return (
              <motion.button
                key={plan.code}
                onClick={() => handleSelectPlan(plan.code)}
                className={cn(
                  "w-full text-left rounded-xl border p-4 transition-all",
                  isSelected
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-border/50 bg-card/50 hover:border-primary/30",
                  plan.recommended && "relative"
                )}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                {plan.recommended && (
                  <span className="absolute -top-2.5 left-4 px-2 py-0.5 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center gap-1">
                    <Star className="w-3 h-3" /> RECOMMANDÉ
                  </span>
                )}

                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-lg font-bold text-foreground">{plan.name}</h3>
                  <div className="text-right">
                    <span className="text-2xl font-bold text-foreground">{price}$</span>
                    <span className="text-xs text-muted-foreground">/mois</span>
                  </div>
                </div>

                <p className="text-xs text-primary font-medium mb-2">
                  {plan.appointments} rendez-vous inclus/mois
                </p>

                {plan.socialProof && (
                  <p className="text-[10px] text-emerald-500 font-medium mb-2">{plan.socialProof}</p>
                )}

                <div className="space-y-1">
                  {plan.features.map((feature) => (
                    <div key={feature} className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                      {feature}
                    </div>
                  ))}
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Desktop CTA */}
        <Button
          size="lg"
          className="w-full h-14 text-base font-semibold rounded-xl hidden sm:flex"
          onClick={handleContinue}
        >
          {selectedPlan ? "Activer ce plan" : "Activer mon profil — 350 $ + taxes"}
          <ArrowRight className="w-5 h-5 ml-2" />
        </Button>
        {!selectedPlan && <ActivationDailyInline lang="fr" className="mt-2 text-center" />}
      </div>

      <StickyMobileCTA
        label={selectedPlan ? "Activer ce plan" : "Activer mon profil — 350 $ + taxes"}
        onClick={handleContinue}
        icon={<ArrowRight className="w-5 h-5 mr-2" />}
      />
    </FunnelLayout>
  );
}
