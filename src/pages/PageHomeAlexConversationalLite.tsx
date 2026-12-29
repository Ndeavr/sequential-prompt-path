import { ConversationPreference } from "./AlignmentQuestionnairePage";
import SelectedPlanCheckoutCard from "@/components/entrepreneur/SelectedPlanCheckoutCard";
import { readPlanCheckoutCard } from "@/services/clara/claraPlanSelection";
import { PaintingQuickStart } from "./PaintingQuickStart";
/**
 * PageHomeAlexConversationalLite — V9: Live AI + Inline Voice + Mute + Transcription
 */
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { useLocation, useSearchParams } from "react-router-dom";
import RenoBulles from "./RenoBulles";
import { claraEntry, paintingMessage } from "@/lib/claraEntry";
import { hasConsent, CONSENT_CHANGED_EVENT } from "@/lib/cookieConsent";
import PaintingAppointmentRequest from "@/pages/PaintingAppointmentRequest";
import { PAINTING_PIXEL_ID, isPaintingAdLanding, isPaintingHomeownerLanding, measurePaintingRequest, paintingAttribution, paintingAttributionParams, syncPaintingPixelConsent } from "@/lib/paintingCampaign";
import { useAlexConversationLite } from "@/hooks/useAlexConversationLite";
import { useLiveVoice } from "@/hooks/useLiveVoice";
import { audioEngine } from "@/services/audioEngineUNPRO";
import { detectIntentAndLocation, buildAlexOpening, POPULAR_SEARCH_INTENTS } from "@/services/intentLocationDetector";
import HeroSectionAlexOrbLite from "@/components/alex-conversation/HeroSectionAlexOrbLite";
import LayoutAlexCinematicShell from "@/components/alex-conversation/LayoutAlexCinematicShell";
import InputAlexDockExpanded from "@/components/alex-conversation/InputAlexDockExpanded";
import BubbleAlexMessage from "@/components/alex-conversation/BubbleAlexMessage";
import BubbleUserMessage from "@/components/alex-conversation/BubbleUserMessage";
import LoaderAlexThinking from "@/components/alex-conversation/LoaderAlexThinking";
import BannerIntentDetected from "@/components/alex-conversation/BannerIntentDetected";
import CardAccountPromptInline from "@/components/alex-conversation/CardAccountPromptInline";
import CardEntrepreneurInline from "@/components/alex-conversation/CardEntrepreneurInline";
import CardAvailabilitySlot from "@/components/alex-conversation/CardAvailabilitySlot";
import CardUrgencyAction from "@/components/alex-conversation/CardUrgencyAction";
import CardProjectSuggestion from "@/components/alex-conversation/CardProjectSuggestion";
import CardLoginPromptInline from "@/components/alex-conversation/CardLoginPromptInline";
import CardNoMatchFallback from "@/components/alex-conversation/CardNoMatchFallback";
import CardBusinessAnalysisScore from "@/components/alex-conversation/CardBusinessAnalysisScore";
import CardQuoteAnalysisBreakdown from "@/components/alex-conversation/CardQuoteAnalysisBreakdown";
import CardPhotoDesignSuggestions from "@/components/alex-conversation/CardPhotoDesignSuggestions";
import CardPhotoProblemDiagnosis from "@/components/alex-conversation/CardPhotoProblemDiagnosis";
import CardAIPPScore from "@/components/alex-conversation/CardAIPPScore";
import CardImprovementActions from "@/components/alex-conversation/CardImprovementActions";
import CardAlexProblemSummary from "@/components/alex-conversation/CardAlexProblemSummary";
import CardAlexProfileCompletionRequired from "@/components/alex-conversation/CardAlexProfileCompletionRequired";
import CardAlexAddressRequired from "@/components/alex-conversation/CardAlexAddressRequired";
import CardAlexBookingNextStep from "@/components/alex-conversation/CardAlexBookingNextStep";
import WidgetUploadInline from "@/components/alex-conversation/WidgetUploadInline";
import SheetEntrepreneurDetails from "@/components/alex-conversation/SheetEntrepreneurDetails";
import SheetBookingSlots from "@/components/alex-conversation/SheetBookingSlots";
import PanelAlexInlineFormRenderer from "@/components/alex-conversation/PanelAlexInlineFormRenderer";
import PanelAlexContractorPicker from "@/components/alex-conversation/PanelAlexContractorPicker";
import PanelAlexBookingScheduler from "@/components/alex-conversation/PanelAlexBookingScheduler";
import PanelAlexCheckoutEmbedded from "@/components/alex-conversation/PanelAlexCheckoutEmbedded";
import PanelAlexBeforeAfterStudio from "@/components/alex-conversation/PanelAlexBeforeAfterStudio";
import PanelAlexInlineImageGallery from "@/components/alex-conversation/PanelAlexInlineImageGallery";
import PanelAlexNextBestActionCard from "@/components/alex-conversation/PanelAlexNextBestActionCard";
import PanelAlexLiveTaskStack from "@/components/alex-conversation/PanelAlexLiveTaskStack";
import CardAlexAddressConfirmation from "@/components/alex-conversation/CardAlexAddressConfirmation";
import PanelAlexFormAutoFillPreview from "@/components/alex-conversation/PanelAlexFormAutoFillPreview";
import ButtonAlexMuteToggle from "@/components/alex-conversation/ButtonAlexMuteToggle";
import PanelAlexEntrepreneurOnboarding from "@/components/alex-conversation/PanelAlexEntrepreneurOnboarding";
import PanelAlexStripePaymentInline from "@/components/alex-conversation/PanelAlexStripePaymentInline";
import CardPlanComparisonInline from "@/components/alex-conversation/CardPlanComparisonInline";
import CardRevenueProjectionInline from "@/components/alex-conversation/CardRevenueProjectionInline";
import AlertHallucinationDetected from "@/components/alex-conversation/AlertHallucinationDetected";
import { MOCK_SLOTS, type MockContractor, type MockSlot } from "@/components/alex-conversation/types";
import { toast } from "sonner";
import { useContractorMode } from "@/hooks/useContractorMode";
import PanelContractorAdvisorAlex from "@/components/PanelContractorAdvisorAlex";
import StandardActivationCard from "@/components/entrepreneur/StandardActivationCard";

export default function PageHomeAlexConversationalLite() {
  const [params] = useSearchParams();
  if ((isPaintingAdLanding(params) || params.get("start") === "paint") && params.get("start") !== "chat" && !params.get("scope")) return <PaintingQuickStart params={params} />;
  const entry = claraEntry(params);
  if (entry) return <CampaignConversation key={JSON.stringify([entry.message, entry.scope?.id])} entry={entry} />;
  if (isPaintingHomeownerLanding(params)) return <PaintingAppointmentRequest />;
  return <ClaraConversation />;
}

function CampaignConversation({ entry }: { entry: NonNullable<ReturnType<typeof claraEntry>> }) {
  const variant = "bulles";
  const events = useRef(new Set<string>());
  const track = useCallback((event: string) => {
    if (events.current.has(event) || !hasConsent("analytics")) return;
    events.current.add(event);
    const target = window as Window & { dataLayer?: unknown[] };
    (target.dataLayer ??= []).push({ event, experiment: "clara_direct_v2", variant });
  }, [variant]);
  useEffect(() => {
    track("clara_entry");
    const reply = () => track("clara_first_reply");
    window.addEventListener("unpro:clara-reply", reply);
    return () => window.removeEventListener("unpro:clara-reply", reply);
  }, [track]);
  const [params] = useSearchParams();
  const en = params.get("lang") === "en";
  const scope = entry.scope;
  const message = !scope ? entry.message : en
    ? "I need an interior painter for " + (scope.id === "house" ? "the whole house" : "a few rooms") + (entry.city ? " in " + entry.city : "")
    : paintingMessage(scope.label, entry.city);
  const paid = isPaintingAdLanding(params);
  // Campaign labels survive sign-in: the return address keeps the UTM labels only.
  const resume = "/conversation?" + new URLSearchParams([...Object.entries({ ab: "clara", lang: en ? "en" : "fr", service: entry.interior ? "peinture intérieure" : entry.service, ville: entry.city, scope: scope?.id ?? "" }), ...paintingAttributionParams(params)]);
  const attribution = JSON.stringify(paintingAttribution(params));
  useEffect(() => {
    // Read by Réno-Bulles after sign-in, when the visitor returns outside this page (same tab, two hours).
    try { sessionStorage.setItem("unpro:painting:campaign:v1", JSON.stringify({ paid, attribution, lang: en ? "en" : "fr", pixelId: PAINTING_PIXEL_ID, until: Date.now() + 7200000 })); } catch { /* optional storage */ }
  }, [paid, attribution, en]);
  useEffect(() => {
    if (!paid) return;
    const sync = () => { try { syncPaintingPixelConsent(hasConsent("marketing")); } catch { /* measurement never blocks the request */ } };
    sync(); window.addEventListener(CONSENT_CHANGED_EVENT, sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener(CONSENT_CHANGED_EVENT, sync); window.removeEventListener("storage", sync); };
  }, [paid]);
  useEffect(() => {
    const lang = en ? "en" : "fr";
    const onStep = (event: Event) => {
      const detail = (event as CustomEvent<{ step?: unknown; code?: unknown; result?: unknown }>).detail;
      const step = typeof detail?.step === "string" && /^[a-z_]{1,40}$/.test(detail.step) ? detail.step : null;
      if (!step) return;
      if (typeof detail.code === "string" && /^[a-z0-9_]{1,40}$/.test(detail.code))
        window.__lovableEvents?.track?.("project.painting_error", { flow: "clara", step, code: detail.code, paid, lang });
      else window.__lovableEvents?.track?.("project.painting_step", { flow: "clara", step, paid, lang });
      // lead_created only for a request the server confirmed as saved.
      if (paid && step === "lead_saved") measurePaintingRequest(detail.result, hasConsent("marketing"));
    };
    window.addEventListener("unpro:reno-funnel", onStep);
    return () => window.removeEventListener("unpro:reno-funnel", onStep);
  }, [paid, en]);
  return <RenoBulles entry={message} resume={resume} attribution={attribution} />;
}

function ClaraConversation({ entry }: { entry?: string } = {}) {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const firstName = user?.user_metadata?.first_name || user?.user_metadata?.name?.split(" ")[0];

  // Central contractor-mode gate: if the user is a contractor (role or profile),
  // we lock Alex into the autonomous Advisor surface and skip the homeowner shell.
  const { isContractorMode, isLoading: modeLoading } = useContractorMode();

  const {
    messages, isThinking, sendMessage, initialize, handleFileUpload,
    flowState, updateAuthState,
  } = useAlexConversationLite(firstName, isAuthenticated, false);

  // ── Inline Voice Integration ──
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceConnecting, setVoiceConnecting] = useState(false);
  const [voiceSpeaking, setVoiceSpeaking] = useState(false);
  const [isVoiceMuted, setIsVoiceMuted] = useState(() => {
    try { return localStorage.getItem("alex-voice-muted") === "true"; } catch { return false; }
  });

  // Voice messages live in a separate state because useAlexConversationLite
  // doesn't expose setMessages. Declared BEFORE useLiveVoice so the callback
  // closures don't hit a TDZ ReferenceError when they fire asynchronously.
  const [voiceMessages, setVoiceMessagesState] = useState<Array<{id: string; role: "alex" | "user"; content: string; timestamp: number; isVoice: boolean}>>([]);
  const setMessages = useCallback((updater: (prev: any[]) => any[]) => {
    setVoiceMessagesState(updater);
  }, []);

  const voice = useLiveVoice({
    onConnect: () => {
      setVoiceActive(true);
      setVoiceConnecting(false);
      toast.success("Mode vocal activé");
    },
    onDisconnect: () => {
      setVoiceActive(false);
      setVoiceConnecting(false);
      setVoiceSpeaking(false);
    },
    onTranscript: (text) => {
      // Alex's spoken response → add as alex bubble
      if (text && text.trim()) {
        setMessages(prev => {
          const id = `voice-alex-${Date.now()}`;
          if (prev.length > 0 && prev[prev.length - 1].content === text && prev[prev.length - 1].role === "alex") return prev;
          return [...prev, { id, role: "alex" as const, content: text, timestamp: Date.now(), isVoice: true }];
        });
        setVoiceSpeaking(true);
      }
    },
    onUserTranscript: (text) => {
      // User's speech → add as user bubble
      if (text && text.trim()) {
        setMessages(prev => {
          const id = `voice-user-${Date.now()}`;
          if (prev.length > 0 && prev[prev.length - 1].content === text && prev[prev.length - 1].role === "user") return prev;
          return [...prev, { id, role: "user" as const, content: text, timestamp: Date.now(), isVoice: true }];
        });
        setVoiceSpeaking(false);
        // Also send to AI for processing (fire-and-forget for text thread)
        sendMessage(text);
      }
    },
    onError: (err) => {
      setVoiceConnecting(false);
      toast.error("Erreur de connexion vocale");
      console.error("[Voice]", err);
    },
  });

  // Merge conversation messages + voice messages for display
  const allMessages = useMemo(() => {
    const combined = [...messages, ...voiceMessages];
    combined.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
    return combined;
  }, [messages, voiceMessages]);

  // Apply mute state via ElevenLabs volume control
  useEffect(() => {
    if (voice.isActive && voice.conversation) {
      try {
        voice.conversation.setVolume({ volume: isVoiceMuted ? 0 : 1 });
      } catch {}
    }
    try { localStorage.setItem("alex-voice-muted", String(isVoiceMuted)); } catch {}
  }, [isVoiceMuted, voice.isActive, voice.conversation]);

  const handleMuteToggle = useCallback(() => {
    setIsVoiceMuted(prev => !prev);
  }, []);

  const scrollRef = useRef<HTMLDivElement>(null);
  const initRef = useRef(false);
  const intentInjectedRef = useRef(false);
  const intentTimerRef = useRef<number | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string>();
  const prevAuthRef = useRef(isAuthenticated);
  const [accountPromptDismissed, setAccountPromptDismissed] = useState(false);

  const [detailContractor, setDetailContractor] = useState<MockContractor | null>(null);
  const [bookingContractor, setBookingContractor] = useState<MockContractor | null>(null);

  // ── Intent detection from URL params ──
  const urlIntent = searchParams.get("intent");
  const urlLabel = searchParams.get("label");
  const urlQuery = entry || searchParams.get("q");

  const detectedContext = useMemo(() => {
    if (urlIntent) {
      const popular = POPULAR_SEARCH_INTENTS.find(p => p.key === urlIntent);
      if (popular) {
        return {
          intentKey: popular.key,
          intentLabel: urlLabel || popular.label,
          openingPhrase: popular.openingFr,
          city: null as string | null,
        };
      }
    }
    if (urlQuery) {
      const detection = detectIntentAndLocation(urlQuery);
      return {
        intentKey: detection.intentKey,
        intentLabel: detection.intentLabel || urlLabel,
        openingPhrase: detection.openingPhrase ? buildAlexOpening(detection) : null,
        city: detection.city,
      };
    }
    return null;
  }, [urlIntent, urlLabel, urlQuery]);

  // ── Account prompt logic ──
  const userMessageCount = allMessages.filter(m => m.role === "user").length;
  const alexMessageCount = allMessages.filter(m => m.role === "alex").length;
  const shouldShowAccountPrompt = !isAuthenticated
    && !accountPromptDismissed
    && userMessageCount >= 1
    && alexMessageCount >= 1
    && detectedContext?.intentKey;

  // GUARD: single initialization
  useEffect(() => {
    if (!initRef.current) {
      initRef.current = true;
      audioEngine.unlock();
      if (!entry) initialize();
    }
  }, [initialize, entry]);

  useEffect(() => {
    if (entry && alexMessageCount && userMessageCount)
      window.dispatchEvent(new Event("unpro:clara-reply"));
  }, [entry, alexMessageCount, userMessageCount]);

  // ── Inject intent context ──
  useEffect(() => {
    if (intentInjectedRef.current) return;
    if (!detectedContext) return;
    if (messages.length > 0) return;
    if (!initRef.current) return;

    intentInjectedRef.current = true;
    // Le message d'accueil fait changer messages.length juste après : le
    // minuteur ne doit pas être annulé par ce re-rendu (sinon ?q= est perdu).
    intentTimerRef.current = window.setTimeout(() => {
      intentTimerRef.current = null;
      if (urlQuery) {
        sendMessage(urlQuery);
      } else if (detectedContext.intentLabel) {
        sendMessage(detectedContext.intentLabel);
      }
    }, 300);
  }, [detectedContext, messages.length, sendMessage, urlQuery]);
  useEffect(() => () => {
    // Démontage (ou double montage en développement) avant l'envoi :
    // on annule et on permet une nouvelle planification au remontage.
    if (intentTimerRef.current) {
      window.clearTimeout(intentTimerRef.current);
      intentTimerRef.current = null;
      intentInjectedRef.current = false;
    }
  }, []);

  // GUARD: detect auth change
  useEffect(() => {
    if (isAuthenticated && !prevAuthRef.current) {
      updateAuthState(true, firstName);
    }
    prevAuthRef.current = isAuthenticated;
  }, [isAuthenticated, firstName, updateAuthState]);

  // Auto-scroll
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
    }
  }, [allMessages, isThinking, shouldShowAccountPrompt]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    };
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  // ── Mic toggle: inline voice ──
  const handleMicToggle = useCallback(() => {
    if (voiceActive) {
      voice.stop();
    } else {
      audioEngine.unlock();
      setVoiceConnecting(true);
      voice.start();
    }
  }, [voiceActive, voice]);

  // Auto-start voice on /alex/voice
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (location.pathname === "/conversation/voice" && !autoStartedRef.current && !voiceActive) {
      autoStartedRef.current = true;
      setTimeout(() => {
        setVoiceConnecting(true);
        voice.start();
      }, 500);
    }
  }, [location.pathname, voiceActive, voice]);

  const handleSlotSelect = useCallback((slot: MockSlot) => {
    setSelectedSlotId(slot.id);
  }, []);

  const handleBookingConfirm = useCallback((slot: MockSlot) => {
    if (!isAuthenticated) {
      toast.info("Connectez-vous pour confirmer votre rendez-vous.");
      setBookingContractor(null);
      return;
    }
    audioEngine.play("success");
    toast.success(`Rendez-vous confirmé : ${slot.label}`);
    setBookingContractor(null);
  }, [isAuthenticated]);

  // ─── CARD RENDERER ───
  const renderCard = (msg: typeof allMessages[0]) => {
    const cardType = (msg as any).cardType;
    const cardData = (msg as any).cardData;
    if (!cardType) return null;
    
    switch (cardType) {
      case "problem_summary":
        return <CardAlexProblemSummary problemType={cardData?.problemType} projectType={cardData?.projectType} urgency={cardData?.urgency} summary={cardData?.summary} />;
      case "profile_completion":
        return <CardAlexProfileCompletionRequired missingFields={flowState.userContext.missingFields} completionPercent={60} />;
      case "address_required":
        return <CardAlexAddressRequired reason="Votre adresse permet de trouver les meilleurs entrepreneurs dans votre secteur." onAddAddress={() => sendMessage("Montréal")} />;
      case "entrepreneur":
        return (
          <div className="space-y-2">
            <CardEntrepreneurInline contractor={cardData} onViewProfile={() => setDetailContractor(cardData)} onViewSlots={() => setBookingContractor(cardData)} />
            <CardAlexBookingNextStep contractorName={cardData?.name} specialty={cardData?.specialty} score={cardData?.score} nextSlotLabel="Lun 14 avr · 9h" onBook={() => setBookingContractor(cardData)} />
          </div>
        );
      case "availability":
        return <CardAvailabilitySlot slots={MOCK_SLOTS} selectedId={selectedSlotId} onSelect={handleSlotSelect} />;
      case "urgency": return <CardUrgencyAction />;
      case "project_suggestion": return <CardProjectSuggestion />;
      case "login_prompt": return <CardLoginPromptInline />;
      case "no_match": return <CardNoMatchFallback />;
      case "business_analysis": return <CardBusinessAnalysisScore data={cardData} />;
      case "quote_analysis": return <CardQuoteAnalysisBreakdown data={cardData} />;
      case "photo_design": return <CardPhotoDesignSuggestions data={cardData} />;
      case "photo_problem": return <CardPhotoProblemDiagnosis data={cardData} onFindPro={() => sendMessage("Trouvez-moi un professionnel")} />;
      case "aipp_score": return <CardAIPPScore entityName={cardData?.entityName} score={cardData?.score} tier={cardData?.tier} />;
      case "improvement_actions": return <CardImprovementActions actions={cardData || []} />;
      case "upload_photo": return <WidgetUploadInline type="photo" onFileSelected={(f) => handleFileUpload(f, "photo")} />;
      case "upload_quote": return <WidgetUploadInline type="quote" onFileSelected={(f) => handleFileUpload(f, "quote")} />;
      case "inline_form":
        return <PanelAlexInlineFormRenderer data={cardData} onSubmit={(vals) => sendMessage(`Formulaire soumis: ${JSON.stringify(vals)}`)} />;
      case "contractor_picker":
        return <PanelAlexContractorPicker data={cardData} onSelect={(c) => setDetailContractor(c)} onViewProfile={(c) => setDetailContractor(c)} />;
      case "booking_scheduler":
        return <PanelAlexBookingScheduler data={cardData} onConfirm={(slot) => { audioEngine.play("success"); toast.success(`Rendez-vous confirmé : ${slot.label}`); }} />;
      case "checkout_embedded":
        return <PanelAlexCheckoutEmbedded data={cardData} onCheckout={() => { window.location.href = `/checkout/native/${cardData?.planCode}`; }} />;
      case "before_after":
        return <PanelAlexBeforeAfterStudio data={cardData} onRegenerate={() => sendMessage("Régénérer l'avant/après")} />;
      case "image_gallery":
        return <PanelAlexInlineImageGallery data={cardData} />;
      case "next_best_action":
        return <PanelAlexNextBestActionCard data={cardData} onAccept={(key) => sendMessage(cardData?.label || key)} />;
      case "task_progress":
        return <PanelAlexLiveTaskStack data={cardData} />;
      case "address_confirmation":
        return <CardAlexAddressConfirmation data={cardData} onConfirm={() => sendMessage("Adresse confirmée")} onEdit={(addr) => sendMessage(`Nouvelle adresse: ${addr}`)} />;
      case "form_autofill_preview":
        return <PanelAlexFormAutoFillPreview data={cardData} onConfirm={() => sendMessage("Données confirmées")} onEdit={() => sendMessage("Je veux modifier mes informations")} />;
      case "entrepreneur_onboarding":
        return (
          <PanelAlexEntrepreneurOnboarding
            prefilled={cardData}
            onComplete={(info) => sendMessage(`Inscription: ${info.businessName} | ${info.contactName} | ${info.phone} | ${info.service}`)}
          />
        );
      case "stripe_payment_inline": {
        // Aucune donnée de forfait : activation de base 350 $. Un forfait choisi garde son
        // identifiant, son prix et son cycle; des données incomplètes sont refusées, jamais remplacées.
        if (!cardData || Object.keys(cardData).length === 0) return <StandardActivationCard />;
        const selectedPlan = readPlanCheckoutCard(cardData);
        if (!selectedPlan) return <p role="alert" className="text-sm text-foreground">Ce forfait n'a pas pu être confirmé. Choisissez-le de nouveau dans la comparaison.</p>;
        return <SelectedPlanCheckoutCard plan={selectedPlan} />;
      }
      case "plan_comparison":
        return (
          <CardPlanComparisonInline
            plans={cardData?.plans || []}
            recommendedCode={cardData?.recommendedCode}
            onSelectPlan={(plan) => sendMessage(`Je choisis le plan ${plan.name}`)}
          />
        );
      case "revenue_projection":
        return <CardRevenueProjectionInline plan={cardData?.plan} avgContractValue={cardData?.avgContractValue} closeRate={cardData?.closeRate} />;
      case "hallucination_alert":
        return <AlertHallucinationDetected detectedTerms={cardData?.detectedTerms || []} severity={cardData?.severity || "low"} autoCorrected={cardData?.autoCorrected || false} />;
      default: return null;
    }
  };

  // Voice state labels
  const thinkingLabel = voiceActive
    ? (voice.isSpeaking ? "Clara parle..." : "Clara écoute...")
    : undefined;

  // Contractor mode short-circuit: skip homeowner shell, mount Advisor only.
  if (!entry && !modeLoading && isContractorMode) {
    return (
      <LayoutAlexCinematicShell>
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain touch-pan-y px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))]"
          style={{ WebkitOverflowScrolling: "touch" }}
          aria-label="Conseils Clara pour entrepreneurs"
        >
          <PanelContractorAdvisorAlex surface="chat" hideOpenChatCta />
          {user && <ConversationPreference pro />}
        </div>
      </LayoutAlexCinematicShell>
    );
  }

  return (
    <LayoutAlexCinematicShell>

      {/* Compact Header */}
      <HeroSectionAlexOrbLite
        isListening={voiceActive && !voice.isSpeaking}
        isSpeaking={voiceActive && voice.isSpeaking}
        isThinking={isThinking}
      />

      {/* Intent Detection Banner */}
      {detectedContext && (
        <BannerIntentDetected
          intentLabel={detectedContext.intentLabel}
          city={detectedContext.city}
        />
      )}

      {/* Conversation Canvas */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 pb-3 pt-3 space-y-3 scroll-smooth"
        style={{ scrollbarWidth: "none" }}
      >
        <div className="max-w-3xl mx-auto w-full">
          <AnimatePresence mode="popLayout">
            {allMessages.map(msg => (
              <div key={msg.id} className="space-y-2 mb-3">
                {msg.role === "alex" && msg.content && (
                  <BubbleAlexMessage content={msg.content} />
                )}
                {msg.role === "user" && <BubbleUserMessage content={msg.content} />}
                {renderCard(msg)}
              </div>
            ))}
          </AnimatePresence>

          {user && !modeLoading && !isContractorMode && <ConversationPreference />}
          {isThinking && <LoaderAlexThinking label={thinkingLabel} />}

          {/* Voice listening indicator */}
          {voiceActive && !isThinking && !voice.isSpeaking && (
            <LoaderAlexThinking label="Clara écoute..." />
          )}

          {/* Account prompt */}
          {shouldShowAccountPrompt && (
            <div className="my-4">
              <CardAccountPromptInline
                onContinueAsGuest={() => setAccountPromptDismissed(true)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Input Dock with Mute Toggle */}
      <div className="max-w-3xl mx-auto w-full px-0">
        <div className="flex items-center">
          {voiceActive && (
            <div className="pl-2">
              <ButtonAlexMuteToggle
                isMuted={isVoiceMuted}
                onToggle={handleMuteToggle}
              />
            </div>
          )}
          <div className="flex-1">
            <InputAlexDockExpanded
              onSend={sendMessage}
              onMicToggle={handleMicToggle}
              isMicActive={voiceActive}
              isVoiceConnecting={voiceConnecting}
              disabled={isThinking}
              placeholder={voiceActive ? "Mode vocal actif — Clara vous écoute" : "Décrivez votre besoin..."}
            />
          </div>
        </div>
      </div>

      {/* Sheets */}
      <SheetEntrepreneurDetails
        contractor={detailContractor}
        open={!!detailContractor}
        onClose={() => setDetailContractor(null)}
        onBooking={() => {
          const c = detailContractor;
          setDetailContractor(null);
          if (c) setBookingContractor(c);
        }}
      />
      <SheetBookingSlots
        open={!!bookingContractor}
        onClose={() => setBookingContractor(null)}
        contractor={bookingContractor}
        slots={MOCK_SLOTS}
        onConfirm={handleBookingConfirm}
      />
    </LayoutAlexCinematicShell>
  );
}
