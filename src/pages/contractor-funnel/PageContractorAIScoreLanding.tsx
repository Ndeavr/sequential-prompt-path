/**
 * PageContractorAIScoreLanding — /contractor/ai-score/:prospectId
 *
 * Landing publique (sans auth) pour un entrepreneur prospect.
 * Affiche le score AIPP puis l'activation standard : offre canonique
 * entry_activation_350 (350 $ + taxes, paiement unique, 12 mois, aucun
 * rendez-vous inclus par défaut). Le paiement n'est jamais créé ici : le CTA
 * mène au récapitulatif canonique (create-checkout-session, webhook signé).
 * Les forfaits de rendez-vous restent une option distincte, sur devis serveur.
 */
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { Card } from "@/components/ui/card";
import { Loader2, Sparkles, Shield, ArrowRight } from "lucide-react";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { STANDARD_ACTIVATION_COPY } from "@/lib/contractor/standardActivationCopy";
import { buildActivation350Links } from "@/lib/activation350Links";
import { toast } from "sonner";

type Prospect = {
  id: string;
  business_name: string;
  trade: string | null;
  city: string | null;
  aipp_score: number | null;
  review_count: number | null;
  review_rating: number | null;
  rbq: string | null;
  website_url: string | null;
};

type AIPPSnapshot = {
  strengths?: string[];
  weaknesses?: string[];
};

export default function PageContractorAIScoreLanding() {
  const { prospectId } = useParams<{ prospectId: string }>();
  const [prospect, setProspect] = useState<Prospect | null>(null);
  const [snapshot, setSnapshot] = useState<AIPPSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const { lang } = useLanguage();
  const act = STANDARD_ACTIVATION_COPY[lang === "en" ? "en" : "fr"];
  const [sp] = useSearchParams();
  const links = buildActivation350Links(sp);

  useEffect(() => {
    if (!prospectId) return;
    (async () => {
      const { data, error } = await supabase
        .from("contractor_prospects")
        .select(
          "id,business_name,trade,city,aipp_score,review_count,review_rating,rbq,website_url",
        )
        .eq("id", prospectId)
        .maybeSingle();
      if (error || !data) {
        toast.error("Profil introuvable");
        setLoading(false);
        return;
      }
      setProspect(data as Prospect);

      // Fetch AIPP snapshot for strengths/weaknesses (best-effort)
      const { data: snap } = await supabase
        .from("prospect_aipp_snapshots" as any)
        .select("strengths,weaknesses")
        .eq("prospect_id", prospectId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (snap) setSnapshot(snap as AIPPSnapshot);

      setLoading(false);
    })();
  }, [prospectId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050816] text-white flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (!prospect) {
    return (
      <div className="min-h-screen bg-[#050816] text-white flex items-center justify-center p-6">
        <Card className="bg-white/5 border-white/10 p-8 max-w-md text-center">
          <p className="text-zinc-300">{act.notFound}</p>
        </Card>
      </div>
    );
  }

  const score = prospect.aipp_score ?? 50;
  const scoreColor =
    score >= 70 ? "text-emerald-400" :
    score >= 40 ? "text-amber-400" : "text-red-400";

  return (
    <>
      <Helmet>
        <title>{`${prospect.business_name} · ${act.title} · UNPRO`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="min-h-screen bg-[#050816] text-white">
        {/* Background layers */}
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute top-0 left-0 w-[600px] h-[600px] bg-blue-500/10 rounded-full blur-3xl" />
          <div className="absolute bottom-0 right-0 w-[600px] h-[600px] bg-cyan-500/10 rounded-full blur-3xl" />
        </div>

        <div className="relative max-w-3xl mx-auto px-6 py-12 space-y-8">
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-blue-300">
              <Sparkles className="w-3.5 h-3.5" /> Analyse UNPRO
            </div>
            <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">
              {prospect.business_name}
            </h1>
            <p className="text-zinc-400 text-sm">
              {prospect.trade ?? "Entrepreneur"} · {prospect.city ?? "Québec"}
            </p>
          </div>

          {/* AIPP Score */}
          <Card className="bg-white/5 border-white/10 p-6 rounded-3xl">
            <div className="text-xs uppercase tracking-wider text-zinc-400 mb-2">Score AIPP — Visibilité IA</div>
            <div className="flex items-baseline gap-3">
              <span className={`text-6xl font-semibold font-mono ${scoreColor}`}>{Math.round(score)}</span>
              <span className="text-zinc-500">/100</span>
            </div>
            <div className="mt-3 h-2 bg-white/5 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  score >= 70 ? "bg-emerald-500" : score >= 40 ? "bg-amber-500" : "bg-red-500"
                }`}
                style={{ width: `${score}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-4 mt-6 text-sm">
              <div>
                <div className="text-xs text-zinc-400 mb-1">Forces détectées</div>
                <ul className="space-y-1">
                  {(snapshot?.strengths ?? [
                    `${prospect.review_count ?? 0} avis Google`,
                    prospect.rbq ? "RBQ vérifié" : "Présence locale",
                    prospect.website_url ? "Site web actif" : "Identité de marque",
                  ]).slice(0, 3).map((s, i) => (
                    <li key={i} className="text-emerald-300 text-xs">✓ {s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-xs text-zinc-400 mb-1">Opportunités</div>
                <ul className="space-y-1">
                  {(snapshot?.weaknesses ?? [
                    "Visibilité IA limitée",
                    "Territoire sous-exploité",
                    "Capacité non monétisée",
                  ]).slice(0, 3).map((s, i) => (
                    <li key={i} className="text-amber-300 text-xs">→ {s}</li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>

          {/* Activation standard */}
          <Card data-testid="ai-score-standard-activation" className="bg-gradient-to-br from-blue-500/20 to-cyan-500/10 border-blue-500/30 p-6 rounded-3xl text-white">
            <div className="text-xs uppercase tracking-wider text-blue-200 mb-1">{act.eyebrow}</div>
            <div className="text-2xl font-semibold">{act.title}</div>
            <div className="mt-3 text-3xl font-semibold text-blue-200">{act.price}</div>
            <div className="text-sm text-zinc-200">{act.priceNote}</div>
            <p className="mt-3 text-sm text-zinc-100">{act.total}</p>
            <p className="mt-3 flex gap-2 text-sm text-zinc-100" data-testid="ai-score-appointments-disclosure">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
              {act.appointments}
            </p>
          </Card>

          {/* CTA */}
          <Link
            to={links.activate}
            data-testid="ai-score-activate"
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-blue-500 px-5 py-3 text-center text-base font-semibold text-white hover:bg-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            <Sparkles className="h-5 w-5" aria-hidden /> {act.cta} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link
            to={links.more}
            data-testid="ai-score-more"
            className="flex min-h-11 w-full items-center justify-center rounded-2xl border border-white/20 px-5 py-3 text-center text-sm font-medium text-zinc-100 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            {act.more}
          </Link>

          <p className="text-center text-xs text-zinc-300">{act.recap}</p>
        </div>
      </div>
    </>
  );
}
