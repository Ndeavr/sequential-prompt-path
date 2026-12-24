/**
 * useAlexHomeownerSession — Manages homeowner voice closer session state.
 */
import { useState, useCallback, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { persistDesignChatPhotos, type DesignChatContext } from "@/lib/design/handoff";
import { isQualificationEngineEnabled } from "@/lib/alexFeatureFlags";
import type { DesignAddressConfirmation } from "@/lib/design/address";
import { useLanguage } from "@/components/ui/LanguageToggle";

const FUNCTIONS_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

interface HomeownerMessage {
  id: string;
  sender: "user" | "alex";
  text: string;
  timestamp: Date;
  metadata?: { [key: string]: unknown; next_question?: { ui: string; options?: { value: string; label_fr: string; label_en?: string }[] }; dossier_error?: string | null };
}

interface DiagnosisData {
  project_type: string | null;
  city: string | null;
  urgency: string | null;
  professional_type: string | null;
}

interface NextAction {
  type: string;
  label_fr: string;
  label_en: string;
}

export function useAlexHomeownerSession(designContext?: DesignChatContext) {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const resumeKey = designContext ? `unpro-design-chat:${user?.id ?? "guest"}:${designContext.versionId}` : null;
  const [sessionToken] = useState(() => {
    try { if (resumeKey) { const saved = sessionStorage.getItem(resumeKey); if (saved) return saved; const id = crypto.randomUUID(); sessionStorage.setItem(resumeKey, id); return id; } } catch { /* memory-only fallback */ }
    return crypto.randomUUID();
  });
  const [messages, setMessages] = useState<HomeownerMessage[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStep, setCurrentStep] = useState("diagnosis");
  const [diagnosis, setDiagnosis] = useState<DiagnosisData | null>(null);
  const [nextAction, setNextAction] = useState<NextAction | null>(null);
  const [language, setLanguage] = useState<"fr" | "en">(lang);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);
  const designFilesRef = useRef<{ beforeFileId: string; afterFileId: string } | null>(null);
  const [hasMatches, setHasMatches] = useState(false);
  const startedRef = useRef(false);
  useEffect(() => { setLanguage(lang); }, [lang]);

  const getToken = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  }, []);

  const startSession = useCallback(async () => {
    if (startedRef.current) return;
    startedRef.current = true;

    try {
      // Create session in DB
      if (!designContext) await supabase.from("alex_homeowner_sessions").insert({
        session_token: sessionToken,
        user_id: user?.id || null,
        language: "fr",
        locale_code: "fr-FR",
        current_step: "diagnosis",
      });

      const greeting = user
        ? "Bonjour. Comment puis-je vous aider?"
        : "Bonjour. Comment puis-je vous aider avec votre projet?";

      setMessages([{
        id: crypto.randomUUID(),
        sender: "alex",
        text: greeting,
        timestamp: new Date(),
      }]);
      setSessionStarted(true);
    } catch (err) {
      console.error("Failed to start homeowner session:", err);
      startedRef.current = false;
    }
  }, [sessionToken, user, designContext]);

  const sendMessage = useCallback(async (text: string, addressConfirmation?: DesignAddressConfirmation) => {
    if (!text.trim() || isProcessing) return;

    const userMsg: HomeownerMessage = {
      id: crypto.randomUUID(),
      sender: "user",
      text,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsProcessing(true);

    try {
      const token = await getToken();
      const useV3 = !!designContext || isQualificationEngineEnabled();
      if (designContext && user && !designFilesRef.current) designFilesRef.current = await persistDesignChatPhotos(designContext);
      const endpoint = useV3 ? "alex-qualify-turn" : "alex-homeowner-process-turn";
      const payload = useV3
        ? { session_token: sessionToken, user_message: text, language, address_confirmation: addressConfirmation,
            design_context: designContext ? { description: designContext.description, room_type: designContext.roomType, version_id: designContext.versionId, ...designFilesRef.current } : undefined }
        : { homeowner_session_id: sessionToken, user_message: text, message_mode: "text" };

      const resp = await fetch(`${FUNCTIONS_BASE}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });

      const data = await resp.json().catch(() => null);

      // La conversation ne reste jamais muette : toute réponse vide ou en
      // échec produit une relance utilisable, sans exposer d'erreur technique.
      if (!resp.ok || !data) {
        throw new Error(`turn_failed_${resp.status}`);
      }

      if (useV3) {
        const alexText = data.status === "qualified"
          ? (data.summary_fr ?? data.recommendation_headline_fr ?? "")
          : (data.next_question?.q ?? "");
        setMessages((prev) => [...prev, {
          id: crypto.randomUUID(),
          sender: "alex",
          text: alexText || "Pouvez-vous m'en dire un peu plus sur votre projet ?",
          timestamp: new Date(),
          metadata: {
            status: data.status,
            score: data.score,
            next_question: data.next_question,
            graph_summary: data.graph_summary ?? data.graph,
            ready_for_match: data.ready_for_match,
            recommendation_headline_fr: data.recommendation_headline_fr,
            project_id: data.project_id ?? null,
            dossier_error: data.dossier_error ?? null,
            address_status: data.graph_summary?.address_status ?? null,
          },
        }]);
        if (data.project_id) setProjectId(data.project_id);
        if (data.lead_id) setLeadId(data.lead_id);
        if (typeof data.has_matches === "boolean") setHasMatches(data.has_matches);
        if (data.status === "qualified") setCurrentStep("matching");
      } else {
        const chunk = data.alex_response_chunks?.[0]?.text;
        setMessages((prev) => [...prev, {
          id: crypto.randomUUID(),
          sender: "alex",
          text: chunk || "Pouvez-vous m'en dire un peu plus sur votre projet ?",
          timestamp: new Date(),
          metadata: { next_action: data.next_action, scores: data.scores },
        }]);
        if (data.diagnosis) setDiagnosis(data.diagnosis);
        if (data.next_action) setNextAction(data.next_action);
        if (data.language) setLanguage(data.language);
      }
    } catch (err) {
      console.error("Homeowner process turn error:", err);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "alex",
          text: language === "fr"
            ? "Je n'ai pas pu traiter votre dernier message. Reformulez-le et je continue."
            : "I couldn't process your last message. Rephrase it and I'll continue.",
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsProcessing(false);
    }
  }, [sessionToken, isProcessing, getToken, language, designContext, user]);

  return {
    sessionToken,
    messages,
    isProcessing,
    currentStep,
    diagnosis,
    nextAction,
    language,
    sessionStarted,
    projectId,
    leadId,
    hasMatches,
    startSession,
    sendMessage,
  };
}
