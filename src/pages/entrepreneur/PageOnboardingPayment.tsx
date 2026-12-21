import { useEffect, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { buildActivation350Links } from "@/lib/activation350Links";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, CreditCard, Lock, Shield, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { rememberClaraReferences } from "@/services/clara/claraSession";
import { useToast } from "@/hooks/use-toast";
import { CONTRACTOR_PLANS } from "@/config/contractorPlans";
import { redirectToCheckout } from "@/lib/redirectToCheckout";
import { fetchPricingQuote, type PricingQuote } from "@/services/contractorPricingQuoteService";

export default function PageOnboardingPayment() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const quoteId = searchParams.get("quoteId") || searchParams.get("quote_id");
  const planParam = searchParams.get("plan");
  const [quote, setQuote] = useState<PricingQuote | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const { toast } = useToast();

  useEffect(() => {
    if (!quoteId) return;
    let cancelled = false;
    (async () => {
      try {
        const q = await fetchPricingQuote(quoteId);
        if (!cancelled && q) setQuote(q);
      } catch {
        if (!cancelled) toast({ title: "Devis", description: "Tarif catalogue affiché.", variant: "default" });
      }
    })();
    return () => { cancelled = true; };
  }, [quoteId, toast]);

  // Aucun forfait par défaut : sans devis ni forfait choisi, activation standard 350 $.
  const planCode = (quote?.recommended_plan as string) || planParam || "";
  const planObj = CONTRACTOR_PLANS.find((p) => p.slug === planCode);
  const planName = planObj?.name || planCode;
  // Quotes store CENTS; the static catalog stores DOLLARS. Never mix.
  const monthlyPrice =
    typeof quote?.recommended_monthly_price === "number"
      ? quote.recommended_monthly_price / 100
      : planObj?.monthlyPrice ?? 0;

  // Aucun prix annuel calculé côté client : le montant réel est résolu par le
  // serveur de paiement. On n'affiche que le tarif mensuel confirmé.
  const currentPrice = monthlyPrice;

  const handleCheckout = async () => {
    if (!planCode) return;
    setIsLoading(true);
    try {
      // Use canonical checkout function so personalized quote price is honored.
      const { data, error } = await supabase.functions.invoke("create-checkout-session", {
        body: {
          planId: planCode,
          billingInterval: billingCycle === "yearly" ? "year" : "month",
          quoteId: quoteId || undefined,
          // No client-side amount: create-checkout-session resolves the canonical price.
          promoCode: couponCode || undefined,
          successUrl: `${window.location.origin}/entrepreneur/payment-success${quoteId ? `?quote_id=${quoteId}` : ""}`,
          cancelUrl: `${window.location.origin}/entrepreneur/payment-cancelled`,
        },
      });

      if (error) throw error;
      if (data?.url) {
        // ONE CLARA : la conversation conserve le devis et la session de paiement.
        rememberClaraReferences({
          pricing_quote_id: quoteId || undefined,
          checkout_session_id: data?.sessionId ?? data?.session_id ?? undefined,
        });
        redirectToCheckout(data.url);
      } else if (data?.activated) {
        navigate(`/entrepreneur/payment-success${quoteId ? `?quote_id=${quoteId}` : ""}`);
      } else {
        throw new Error("Aucune URL de checkout reçue");
      }
    } catch (err: any) {
      toast({
        title: "Erreur de paiement",
        description: err?.message || "Impossible de lancer le paiement. Réessayez.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!quoteId && !planParam) return <Navigate to={buildActivation350Links(searchParams).activate} replace />;

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6 max-w-lg mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" />
            Paiement sécurisé
          </h1>
          <p className="text-xs text-muted-foreground">Étape 4/5 — Activez votre plan {planName}</p>
        </div>
      </div>

      {/* Plan Summary */}
      <Card className="border-primary/20">
        <CardContent className="p-4 space-y-3">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-foreground">Plan {planName}</span>
            <span className="text-xl font-black text-foreground">{currentPrice}$ / mois</span>
          </div>

          {/* Billing Toggle */}
          <div className="flex gap-2">
            <button
              className={`flex-1 text-xs py-2 rounded-lg border transition-all ${
                billingCycle === "monthly" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
              }`}
              onClick={() => setBillingCycle("monthly")}
            >
              Mensuel
            </button>
            <button
              className={`flex-1 text-xs py-2 rounded-lg border transition-all ${
                billingCycle === "yearly" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
              }`}
              onClick={() => setBillingCycle("yearly")}
            >
              Annuel
            </button>
          </div>

          {billingCycle === "yearly" && (
            <p className="text-[11px] text-muted-foreground">
              Le montant annuel exact est confirmé à l'étape de paiement.
            </p>
          )}

          {/* Coupon */}
          <div className="flex gap-2">
            <Input
              placeholder="Code promo"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              className="text-sm"
            />
          </div>
        </CardContent>
      </Card>

      {/* Trust Signals */}
      <div className="flex items-center gap-4 justify-center text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><Lock className="h-3 w-3" /> SSL 256-bit</span>
        <span className="flex items-center gap-1"><Shield className="h-3 w-3" /> Stripe sécurisé</span>
      </div>

      {/* CTA */}
      <Button className="w-full" size="lg" onClick={handleCheckout} disabled={isLoading}>
        {isLoading ? (
          <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Redirection…</>
        ) : (
          billingCycle === "monthly"
            ? `Payer ${currentPrice}$ / mois — Activer mon plan`
            : "Continuer vers le paiement annuel"
        )}
      </Button>

      <p className="text-[10px] text-center text-muted-foreground">
        Annulation possible à tout moment. Taxes applicables en sus.
      </p>
    </div>
  );
}
