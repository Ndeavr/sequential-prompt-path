import { benefitAnswer, benefitIntent, benefitUrl } from "@/lib/benefitIntent";
import { formatClaraPageContext, getClaraPageContext } from "@/services/clara/claraPageContext";
import { buildClaraHistory } from "@/services/clara/claraConversationHistory";
/**
 * Clara inline conversation, backed by the existing text, voice and upload flows.
 *
 * ONE CLARA : cette boîte n'a plus d'état conversationnel parallèle. Elle lit et
 * écrit dans la session Clara canonique, ce qui rend la conversation persistante
 * après rafraîchissement, réouverture, authentification et changement d'appareil.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { readHomeCampaign, homeCampaignAttribution, homeCampaignContext, homeCampaignByIntent, resolveHomeCampaign, type HomeCampaign } from "@/services/clara/claraHomeCampaign";
import { motion } from "framer-motion";
import { ArrowUp, Camera, EllipsisVertical, FileText, History, Home, Image as ImageIcon, Mic, RotateCcw, SquarePen, Video, X } from "lucide-react";
import { CameraPlusIcon } from "@/components/icons/CameraPlusIcon";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { cleanAlexText } from "@/utils/sanitizeAlexText";
import { useAlexVoice } from "@/contexts/AlexVoiceContext";
import { useAlexVoiceLockedStore } from "@/stores/alexVoiceLockedStore";
import { useAlexStore } from "@/features/alex/state/alexStore";
import { useAlexConversation } from "@/features/alex/hooks/useAlexConversation";
import { trackCopilotEvent } from "@/utils/trackCopilotEvent";
import { trackFunnelStep } from "@/lib/analytics/funnelSteps";
import {
  appendClaraMessage,
  peekClaraSessionToken,
  listClaraConversations,
  rememberClaraReferences,
  resumeClaraConversation,
  startNewClaraSession,
  startOrResumeClaraSession,
  type ClaraHistoryEntry,
} from "@/services/clara/claraSession";
import {
  CLARA_CONTRACTOR_TRANSITION_TEXT,
  CLARA_CONTRACTOR_VOICE_FINISHED_EVENT,
  CLARA_VOICE_CLOSED_EVENT,
  CLARA_VOICE_MESSAGE_EVENT,
  CLARA_VOICE_TEXT_INPUT_EVENT,
} from "@/services/clara/claraVoiceBridge";
import {
  applyAnswer,
  isAddressAnswer,
  CLARA_ADDRESS_CLARIFICATION,
  CLARA_CONTRACTOR_ANALYSIS_NOTE,
  CLARA_CONTRACTOR_OPENING,
  getClaraQualification,
  hydrateClaraQualification,
  nextQualificationStep,
  type ClaraQualificationStep,
  saveClaraQualification,
  isContractorConversationTurn,
  mentionsRbq,
  mapRbqAnswer,
  isAmbiguousRbqAnswer,
  CLARA_RBQ_QUICK_REPLIES,
  CLARA_RBQ_QUESTION,
} from "@/services/clara/claraContractorQualification";
import { playTyping, createStreamingTyping } from "@/services/clara/claraTyping";
import { detectClaraWorkflowIntent } from "@/services/alexIntentClassifier";
import {
  destinationCtaLabel,
  openClaraDestination,
  openFailureMessage,
  openSuccessMessage,
  resolveClaraDestination,
  rewriteGuidance,
  stripOpenAnnouncement,
} from "@/services/clara/claraNavigation";
import {
  logClaraWorkflowEvent,
  nextWorkflowState,
  readWorkflow,
  rememberWorkflow,
  type ClaraWorkflowIntent,
  type ClaraWorkflowState,
} from "@/services/clara/claraWorkflow";
import {
  DOSSIER_OPEN_EVENT,
  mentionsDossier,
  rememberInDossier,
} from "@/services/clara/claraDossier";
import { logFunnelEvent } from "@/lib/analytics/logFunnelEvent";
import { authorInterestReply, CLARA_PROJECT_INSPIRATION_EVENT, findCompatibleReply, inspirationChoices, inspirationGreeting, matchInspirationChoice, parseInspirationDetail, type ProjectInspiration } from "@/services/clara/claraProjectInspiration";
import { CLARA_HOMEOWNER_REQUEST_EVENT, hasExplicitHomeownerFlow, hasActiveContractorFlow, isContractorContext, resolveClaraContractorEntry, pauseActiveContractorFlow, readHomeCursor, rememberActiveContractorFlow, rememberHomeCursor } from "@/services/clara/claraContractorResume";
import ClaraContractorFlow, { type ClaraContractorFlowHandle } from "@/components/home-light/ClaraContractorFlow";
import RegisterPropertyCTA from "@/components/home-light/RegisterPropertyCTA";
import { shouldOfferHomeownerRegistration } from "@/services/clara/claraPropertyRegistrationOpportunity";
import { CLARA_NEXT_STEP_TEXT, openClaraPricingNextStep, promisesDeferredFollowup } from "@/services/clara/claraNextStep";
import { buildCallbackDescription, claraCallbackSavedText, claraCallbackText, readPendingClaraCallback, rememberClaraCallback, signalsNoContractor, type ClaraCallbackKind } from "@/services/clara/claraCallback";
import ClaraCallbackCard from "./ClaraCallbackCard";
import DossierMaisonSheet from "@/components/dossier-maison/DossierMaisonSheet";
import { usePopularQuestions } from "@/hooks/usePopularQuestions";
import { logQuestion } from "@/services/popularQuestions";
import { canRunClaraAction, contractorSuggestionsWithScore, filterSuggestionsForRole, resolveContractorJourneyState } from "@/services/clara/claraRoleGuard";
import { useContractorProfile } from "@/hooks/useContractor";

const CHOOSE_ADDRESS = "Choisir mon adresse";
const FAKE_DONE = /^(c['’]est fait|c['’]est bon|un instant|ok|d['’]accord|fait)\b/i;

import { useLanguage } from "@/components/ui/LanguageToggle";
import { localizeClaraScript } from "@/services/clara/claraLocale";
import { Conversation, ConversationContent, ConversationScrollButton, ConversationViewportFollow } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputButton,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputAttachments,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { answerIntake, buildIntakeGreeting, getClaraFormIntake } from "@/services/clara/claraFormIntake";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { useClaraMediaQueue } from "@/services/clara/claraMediaQueue";
import { prepareImageForUpload } from "@/services/clara/claraMedia";

const ClaraContextPanel = lazy(() => import("@/components/home-light/ClaraContextPanel"));
import type { ClaraSurfaceMode } from "@/components/home-light/ClaraContextPanel";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

type MsgAttachment = { url: string; kind: "image" | "video" | "document"; name: string };
type MsgAction = { label: string; intent: string };
type Msg = {
  id: string;
  role: "user" | "assistant";
  text: string;
  audience?: ClaraAudience;
  type?: string;
  status?: "pending" | "streaming" | "complete" | "failed";
  attachments?: MsgAttachment[];
  action?: MsgAction;
};

function reconcileMessages(current: Msg[], incoming: Msg[]): Msg[] {
  if (current.length === 0) return incoming.map((message) => ({ ...message, status: "complete" }));
  const pending = new Map(incoming.map((message) => [message.id, message]));
  const merged = current.map((message) => {
    const persisted = pending.get(message.id);
    if (!persisted) return message;
    pending.delete(message.id);
    if (message.status === "streaming") return message;
    return { ...message, ...persisted, status: "complete" as const };
  });
  for (const message of incoming) {
    if (pending.has(message.id)) merged.push({ ...message, status: "complete" });
  }
  return merged;
}

const QUOTE_PATTERN = /\b(soumission|soumissions|devis|comparer|comparaison)\b/i;
const CONTRACTOR_PATTERN = /\b(vérifi|verification|entrepreneur|contracteur|construction|plombier|peintre|couvreur|électricien|mon entreprise|je suis pro)\b/i;
const APPOINTMENT_PATTERN = /\b(rendez-vous|réserver|disponibilit|horaire|quand)\b/i;
const MATCH_PATTERN = /\b(jumelage|recommande|entrepreneur compatible|bon entrepreneur)\b/i;
const PROJECT_PATTERN = /\b(réparer|rénover|moderniser|améliorer|cuisine|salle de bain|toit|toiture|fuite|eau|fissure|projet)\b/i;

function detectSurfaceMode(text: string): ClaraSurfaceMode {
  if (QUOTE_PATTERN.test(text)) return "QUOTE";
  if (CONTRACTOR_PATTERN.test(text)) return "CONTRACTOR";
  if (APPOINTMENT_PATTERN.test(text)) return "APPOINTMENT";
  if (MATCH_PATTERN.test(text)) return "MATCH";
  if (PROJECT_PATTERN.test(text)) return "PROJECT";
  return "IDLE";
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * La voix est suggérée par le CONTEXTE, jamais par un minuteur : Clara vient de
 * poser une question ouverte, le client décrit une situation, ou l'échange écrit
 * s'allonge. Jamais pour une donnée courte (courriel, téléphone, adresse, code,
 * montant, oui/non) ni pendant un envoi de fichier.
 */
const SHORT_ANSWER_PATTERN =
  /(courriel|adresse courriel|e-?mail|téléphone|numéro|code|adresse|montant|budget exact|oui ou non|code postal)/i;
const OPEN_QUESTION_PATTERN =
  /(décrivez|expliquez|racontez|qu'est-ce qui|comment|pourquoi|dites-moi|parlez-moi|que se passe)/i;

export function shouldSuggestVoice(input: {
  lastAssistantText: string | null;
  lastUserText: string | null;
  userMessageCount: number;
  uploading: boolean;
  voiceActive: boolean;
}): boolean {
  if (input.uploading || input.voiceActive) return false;
  const assistant = (input.lastAssistantText ?? "").trim();
  if (!assistant) return false;
  if (SHORT_ANSWER_PATTERN.test(assistant)) return false;
  const isQuestion = assistant.includes("?");
  const openQuestion = isQuestion && OPEN_QUESTION_PATTERN.test(assistant);
  const longUserMessage = (input.lastUserText ?? "").trim().length >= 140;
  const longConversation = input.userMessageCount >= 3 && isQuestion;
  return openQuestion || longUserMessage || longConversation;
}

/**
 * Clara décide elle-même quand une question a des réponses fermées : elle
 * termine alors son message par un marqueur `[[CHOIX: A | B | C]]`.
 * Le marqueur n'est jamais affiché ; il devient des boutons de réponse rapide.
 */
export const CHOICE_MARKER = /\[\[\s*(?:CHOIX|CHOICE)\s*:([^\]]*)\]\]/i;

export function extractQuickReplies(raw: string): { text: string; options: string[] } {
  const match = raw.match(CHOICE_MARKER);
  if (!match) return { text: raw, options: [] };
  let options = match[1]
    .split("|")
    .map((option) => option.trim())
    .filter(Boolean)
    .slice(0, 4);
  if (/photo|image/i.test(raw)) {
    const wantsPhoto = options.some((option) => /photo|image|envoyer|ajouter/i.test(option));
    const skipsPhoto = options.some((option) => /sans|continue|pas de photo/i.test(option));
    if (wantsPhoto || skipsPhoto) options = ["📷 Ajouter une photo", "Continuer sans photo"];
  }
  return { text: raw.replace(CHOICE_MARKER, "").trim(), options };
}

type QuickReplies = { messageId: string; options: string[] };

type IntentSuggestion = {
  label: string;
  intent: ClaraWorkflowIntent;
  source: "default" | "trending";
};

const DEFAULT_INTENT_SUGGESTIONS: IntentSuggestion[] = [
  { label: "Je cherche un courtier immobilier", intent: "homeowner_problem", source: "default" },
  { label: "Nettoyer mes conduits d’air", intent: "homeowner_problem", source: "default" },
  { label: "Je suis entrepreneur", intent: "contractor_onboarding", source: "default" },
];

/** Public détecté par Clara : il détermine seul les choix proposés. */
type ClaraAudience = "homeowner" | "contractor";

/**
 * Clara ne dit jamais qu'elle ouvre l'inscription sans que l'écran s'ouvre :
 * cette formule déclenche l'ouverture réelle du parcours entrepreneur.
 */
const ANNOUNCES_CONTRACTOR_FORM =
  /(formulaire d['’]inscription|ouvre (?:votre |le )?(?:formulaire|dossier|inscription)|votre inscription)/i;

/** Un choix cliquable d'ouverture : il agit, il n'est jamais renvoyé comme texte. */
const OPEN_CHOICE = /^ouvrir\b|inscription|activer mon profil/i;
type ContractorChoice = "score" | "contracts" | "profile";
const CONTRACTOR_SUGGESTIONS: { label: string; choice: ContractorChoice }[] = [
  { label: "Vérifier mon score IA", choice: "score" },
  { label: "Obtenir plus de contrats", choice: "contracts" },
  { label: "Compléter mon profil", choice: "profile" },
];
const CLARA_CONTRACTOR_SCORE_TEXT =
  "Je regarde votre présence en ligne, ce que les IA comprennent de votre entreprise et ce qui pourrait vous empêcher d’être recommandé.";
/** Lecture après la fin complète du texte, puis exactement 3 pulsations. */
const TRANSITION_READ_MS = 900;
const TRANSITION_PULSE_MS = 550;
const TRANSITION_PULSES = 3;

interface ClaraConversationBoxProps {
  /** Optional editable draft, never submitted automatically. Read only on mount. */
  initialComposerText?: string;
  onConversationActiveChange?: (active: boolean) => void;
  surface?: "home" | "embedded";
  onDestinationOpened?: () => void;
  /** Arrivée directe sur une page entrepreneur : le rôle est fixé avant toute salutation. */
  forcedAudience?: "contractor";
  /** Première question du parcours entrepreneur, seulement pour une nouvelle entreprise. */
  contractorOpening?: string;
  heading?: string;
  /** Clara remplit le formulaire visible de la page (même session entrepreneur). */
  formIntake?: boolean;
  /** Résumé explicitement transmis par le propriétaire après son clic sur le calculateur. */
  grantHandoff?: { id: string; text: string; projectContext?: Record<string, unknown> } | null;
}

export default function ClaraConversationBox({ onConversationActiveChange, surface = "embedded", onDestinationOpened, forcedAudience, contractorOpening, heading, initialComposerText = "", formIntake = false, grantHandoff = null }: ClaraConversationBoxProps) {
  const forcedContractor = forcedAudience === "contractor";
  const forcedHomeowner = Boolean(grantHandoff);
  const location = useLocation();
  const campaignEntry = !forcedContractor && surface === "home" ? readHomeCampaign(location.search, location.pathname) : null;
  const [activeCampaign, setActiveCampaign] = useState<HomeCampaign | null>(() => campaignEntry ?? (!forcedContractor && hasExplicitHomeownerFlow() ? homeCampaignByIntent(readHomeCursor()?.campaign) : null));
  const hydratedCampaignRef = useRef<string | null>(null);
  const campaignHydrationRequestRef = useRef(0);
  // Rôle établi synchronement avant le premier rendu, donc avant toute salutation.
  const { openAlex, closeAlex } = useAlexVoice();
  const { handleUpload } = useAlexConversation();
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const { data: ownContractor } = useContractorProfile();
  const [openingPage, setOpeningPage] = useState(false);
  const openingPageRef = useRef(false);

  const copy = lang === "fr"
    ? {
        placeholder: "Décrivez votre besoin…",
        placeholderActive: "Répondez à Clara…",
        listening: "Clara vous écoute…",
        attach: "Ajouter une photo ou un document",
        camera: "Prendre une photo",
        voice: "Parler à Clara",
        send: "Envoyer",
        working: "Analyse en cours…",
        fallback: "Je continue ici avec vous. Reformulez en une phrase.",
        reset: "Nouvelle conversation",
        resetConfirm: "Commencer une nouvelle conversation ?",
        resetYes: "Commencer",
        resetNo: "Annuler",

      }
    : {
        placeholder: "Describe what you need…",
        placeholderActive: "Reply to Clara…",
        listening: "Clara is listening…",
        attach: "Add a photo or document",
        camera: "Take a photo",
        voice: "Talk to Clara",
        send: "Send",
        working: "Analyzing…",
        fallback: "I’m here with you. Please rephrase your request in one sentence.",
        reset: "New conversation",
        resetConfirm: "Start a new conversation?",
        resetYes: "Start",
        resetNo: "Cancel",
      };

  const [messages, setMessages] = useState<Msg[]>([]);
  const [hydrationComplete, setHydrationComplete] = useState(false);
  const lastGrantHandoffRef = useRef<string | null>(null);
  /** Fil courant lisible sans fermeture périmée (anti-doublon des tours de Clara). */
  const messagesRef = useRef<Msg[]>([]);
  messagesRef.current = messages;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ClaraSurfaceMode>(() => activeCampaign || forcedHomeowner ? "PROJECT" : forcedContractor || hasActiveContractorFlow() ? "CONTRACTOR" : "IDLE");
  const [quoteCount, setQuoteCount] = useState(0);
  const [contextStatus, setContextStatus] = useState<string | null>(null);
  const [quickReplies, setQuickReplies] = useState<QuickReplies | null>(null);
  const [transitionPause, setTransitionPause] = useState(false);
  /** Clara écrit : l’écriture elle-même tient lieu d’indicateur. */
  const [claraTyping, setClaraTyping] = useState(false);
  /** Courte respiration avant la réponse : « Clara écrit… » dans le fil. */
  const [claraBreathing, setClaraBreathing] = useState(false);

  const [audience, setAudienceState] = useState<ClaraAudience>(() => activeCampaign || forcedHomeowner ? "homeowner" : forcedContractor || hasActiveContractorFlow() ? "contractor" : "homeowner");
  /** Rôle courant lisible immédiatement (les rappels asynchrones ne doivent jamais se tromper de parcours). */
  const audienceRef = useRef<ClaraAudience>(audience);
  const audienceEpochRef = useRef(0);
  const setAudience = useCallback((next: ClaraAudience) => {
    if (audienceRef.current !== next) audienceEpochRef.current += 1;
    audienceRef.current = next;
    setAudienceState(next);
  }, []);
  const [switchConfirm, setSwitchConfirm] = useState(false);
  // Passage en entrepreneur : toute fenêtre propriétaire se ferme immédiatement.
  useEffect(() => {
    if (audience !== "homeowner") { setDossierOpen(false); setDossierEditAddress(false); }
    else setSwitchConfirm(false);
  }, [audience]);
  const [composerText, setComposerText] = useState(initialComposerText);
  const [composerFocused, setComposerFocused] = useState(false);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [confirmReset, setConfirmReset] = useState(false);
  // Le micro est un MODE de la même conversation : aucun état de session ici.
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceGlow, setVoiceGlow] = useState(false);
  const [voiceTip, setVoiceTip] = useState<string | null>(null);
  const [inputSuggestion, setInputSuggestion] = useState<"media" | "design" | null>(null);
  const [mediaGlow, setMediaGlow] = useState(false);
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const inputSuggestionsShown = useRef(new Set<string>());
  const voiceTipShown = useRef(false);
  const voiceCooldownUntil = useRef(0);
  // Dossier maison : s'ouvre PAR-DESSUS la conversation, jamais en navigation.
  const [dossierOpen, setDossierOpen] = useState(false);
  const [dossierEditAddress, setDossierEditAddress] = useState(false);
  // Vrai seulement après une adresse réellement enregistrée par le serveur.
  const dossierAddressSavedRef = useRef(false);
  const dossierPendingRef = useRef(false);
  /** Le dossier ne s'ouvre de lui-même qu'une fois : ensuite, le bouton suffit. */
  const dossierAutoOpened = useRef(false);
  // Conversations passées : liste réelle, jamais reconstruite localement.
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyItems, setHistoryItems] = useState<ClaraHistoryEntry[]>([]);


  const hydrated = useRef(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const videoCameraRef = useRef<HTMLInputElement>(null);
  const photoLibraryRef = useRef<HTMLInputElement>(null);
  const videoLibraryRef = useRef<HTMLInputElement>(null);
  const docLibraryRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const activeTypingIdRef = useRef<string | null>(null);
  // Parcours en cours : lu depuis la session canonique, jamais recréé localement.
  const workflowRef = useRef<ClaraWorkflowState | null>(null);
  // Dernière intention avec écran réel : sert au bouton visible d'ouverture.
  const lastIntentRef = useRef<ClaraWorkflowIntent | null>(null);

  // File d'attente média unique : progression réelle, reprise, rien de perdu.
  const mediaItems = useClaraMediaQueue((state) => state.items);
  const enqueueMedia = useClaraMediaQueue((state) => state.enqueue);
  const removeMedia = useClaraMediaQueue((state) => state.remove);
  const retryMedia = useClaraMediaQueue((state) => state.retry);
  const clearMedia = useClaraMediaQueue((state) => state.clear);
  const announcedMedia = useRef<Set<string>>(new Set());
  const localPreviewUrls = useRef<Set<string>>(new Set());
  const activationTracked = useRef(false);
  const contractorTransitionRef = useRef(false);
  /** Question de qualification en attente de réponse (une seule à la fois). */
  const qualificationStepRef = useRef<ClaraQualificationStep | null>(null);
  const continuePricingRef = useRef<() => Promise<void>>(async () => {});
  const continuingPricingRef = useRef(false);
  const [nextStepRetry, setNextStepRetry] = useState(false);
  // Aucun résultat ou panne : la conversation continue et la demande de rappel s'ouvre.
  const [callback, setCallback] = useState<ClaraCallbackKind | null>(() => (forcedContractor ? null : readPendingClaraCallback()));
  const offerCallback = useCallback((kind: ClaraCallbackKind | null) => { rememberClaraCallback(kind); setCallback(kind); }, []);
  /** Parcours entrepreneur mené entièrement dans le chat. */
  const [contractorFlow, setContractorFlow] = useState(false);
  const contractorFlowRef = useRef<ClaraContractorFlowHandle | null>(null);
  const mountedRef = useRef(true);
  const askNextRef = useRef<(() => Promise<boolean>) | null>(null);
  const transitionRef = useRef<((note: string) => Promise<void>) | null>(null);
  const homePromptRef = useRef<() => void>(() => {});
  const inspirationRef = useRef<ProjectInspiration | null>(null);

  useEffect(() => {
    // Remonté explicitement : en double montage (StrictMode), le nettoyage du
    // premier passage laissait la carte définitivement « démontée ».
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Clara ouvre elle-même le Dossier maison, dans la même conversation.
  useEffect(() => {
    // Garde de rôle : en parcours entrepreneur/affilié, l'ouverture est refusée à la source.
    const onOpen = () => { if (canRunClaraAction(audienceRef.current, "open_dossier_maison")) setDossierOpen(true); };
    window.addEventListener(DOSSIER_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(DOSSIER_OPEN_EVENT, onOpen);
  }, []);

  const createLocalPreview = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    localPreviewUrls.current.add(url);
    return url;
  }, []);

  const clearLocalPreviews = useCallback(() => {
    localPreviewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    localPreviewUrls.current.clear();
  }, []);

  useEffect(() => clearLocalPreviews, [clearLocalPreviews]);

  /**
   * Clavier stable (Android Gboard) : Clara ne rouvre JAMAIS le clavier d'elle-même.
   * Le focus n'est rendu que si l'utilisateur était en train d'écrire
   * (composer engagé), sinon un tap sur un choix ouvrirait le clavier.
   */
  const composerEngagedRef = useRef(false);
  const focusComposer = useCallback(() => {
    const textarea = textareaRef.current ?? rootRef.current?.querySelector("textarea");
    if (!(textarea instanceof HTMLTextAreaElement)) return;
    textarea.disabled = false;
    if (!composerEngagedRef.current || document.activeElement === textarea) return;
    textarea.focus({ preventScroll: true });
  }, []);

  /**
   * Le fil de discussion a UN seul conteneur de défilement. On ne ramène
   * jamais l'utilisateur en bas de force : on ne suit la conversation que
   * s'il s'y trouvait déjà (seuil natif d'environ 140 px).
   */
  const NEAR_BOTTOM_PX = 140;
  const getScroller = useCallback(
    () => rootRef.current?.querySelector<HTMLElement>(".home-clara-conversation > div") ?? null,
    [],
  );
  const isNearBottom = useCallback(() => {
    const scroller = getScroller();
    if (!scroller) return true;
    return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= NEAR_BOTTOM_PX;
  }, [getScroller]);
  const scrollToLatest = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      window.requestAnimationFrame(() => {
        const scroller = getScroller();
        if (!scroller) return;
        if (rootRef.current?.querySelector(".home-clara-examples")) return;
        scroller.scrollTo({ top: scroller.scrollHeight - scroller.clientHeight, behavior });
      });
    },
    [getScroller],
  );
  /**
   * Clavier mobile : le champ de saisie doit rester au-dessus du clavier.
   * On ne déplace la page que si la zone de saisie déborde réellement de la
   * fenêtre visible — jamais de recentrage automatique intempestif.
   */
  const keepComposerVisible = useCallback(() => {
    // StickToBottom owns follow/manual scrolling; viewport CSS owns composer.
    // Never scroll the document from a message, focus or composer resize.
  }, []);

  // Une fois engagée, la conversation reste active : un blur (clavier fermé)
  // ne refait jamais apparaître l'accueil, donc aucune hauteur qui saute.
  const [composerEverFocused, setComposerEverFocused] = useState(false);
  const isConversationActive = messages.length > 0 || mode !== "IDLE" || composerFocused || composerEverFocused;

  useEffect(() => {
    // Only the homepage owns the full-page conversation layout. Embedded
    // assistants must not lock the onboarding page or clear another chat's lock.
    if (surface === "home") {
      document.documentElement.dataset.claraConversationActive = String(isConversationActive);
      window.dispatchEvent(new CustomEvent("clara:conversation-active", { detail: { active: isConversationActive } }));
    }
    onConversationActiveChange?.(isConversationActive);
    if (isConversationActive && !activationTracked.current) {
      activationTracked.current = true;
      trackCopilotEvent("clara_conversation_activated", { surface: "home_clara_box" });
      trackCopilotEvent("clara_hero_collapsed", { surface: "home_clara_box" });
    }
    // Toujours retirer le verrou : au changement d'état l'effet le repose,
    // au démontage (navigation Clara) la page de destination défile nativement.
    return () => {
      if (surface === "home") delete document.documentElement.dataset.claraConversationActive;
    };
  }, [isConversationActive, onConversationActiveChange, surface]);

  /**
   * Nouvelle conversation : une VRAIE session canonique est créée côté serveur
   * (nouvel identifiant), l'état local est vidé et l'accueil revient.
   * Le compte, le profil, la maison et les préférences ne sont jamais touchés.
   */
  const startFreshConversation = useCallback(async () => {
    setConfirmReset(false);
    // La voix est un canal de la même conversation : on la coupe proprement avant.
    try {
      closeAlex();
    } catch {
      /* aucune session vocale active */
    }
    clearMedia();
    clearLocalPreviews();
    announcedMedia.current = new Set();
    workflowRef.current = null;
    rememberHomeCursor(null);
    setActiveCampaign(null);
    setMessages([]);
    setComposerEverFocused(false);
    setQuickReplies(null);
    offerCallback(null);
    setError(null);
    setQuoteCount(0);
    setContextStatus(null);
    setMode(forcedContractor ? "CONTRACTOR" : "IDLE");
    setAudience(forcedContractor ? "contractor" : "homeowner");
    qualificationStepRef.current = null;
    setContractorFlow(false);
    rememberActiveContractorFlow(false);
    activationTracked.current = false;
    trackCopilotEvent("clara_new_conversation", { surface: "home_clara_box" });
    try {
      await startNewClaraSession({ language: lang, entrypoint: "home_clara_box" });
      if (forcedContractor) {
        rememberActiveContractorFlow(true);
        rememberClaraReferences({ current_intent: "contractor_onboarding", detected_role: "CONTRACTOR" });
        setContractorFlow(true);
      }
    } catch {
      // La conversation reste utilisable : la session sera recréée à la première écriture.
    }
    focusComposer();
  }, [clearLocalPreviews, clearMedia, closeAlex, focusComposer, forcedContractor, lang, setAudience, offerCallback]);

  /** Conversations passées : la liste vient du serveur, jamais d'une copie locale. */
  const openHistory = useCallback(async () => {
    setHistoryOpen(true);
    setHistoryError(null);
    setHistoryLoading(true);
    try {
      setHistoryItems(await listClaraConversations());
    } catch {
      setHistoryError("Impossible d’afficher vos conversations pour le moment.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  /** Reprise d'une conversation existante : même fil, aucun message inventé. */
  const resumeConversation = useCallback(
    async (entry: ClaraHistoryEntry) => {
      setHistoryOpen(false);
      if (entry.current) return;
      setHistoryError(null);
      try {
        closeAlex();
      } catch {
        /* aucune session vocale active */
      }
      try {
        const state = await resumeClaraConversation(entry.session_token);
        setMessages((current) => reconcileMessages(current, state.messages.map((m) => ({ id: m.id, role: m.role, text: m.text }))));
        setQuickReplies(null);
        setError(null);
        setMode("IDLE");
        trackCopilotEvent("clara_conversation_resumed", { surface: "home_clara_box" });
        scrollToLatest("auto");
        focusComposer();
      } catch {
        setError("Impossible de rouvrir cette conversation. Réessayez dans un instant.");
      }
    },
    [closeAlex, focusComposer, scrollToLatest],
  );


  const handleResetClick = useCallback(() => {
    // Conversation vide : aucune confirmation inutile.
    if (messages.length === 0 && mediaItems.length === 0) {
      void startFreshConversation();
      return;
    }
    setConfirmReset((previous) => !previous);
  }, [mediaItems.length, messages.length, startFreshConversation]);

  // La salutation d'accueil n'est permise qu'AVANT toute interaction : texte,
  // voix ou média. Une fois la conversation démarrée, elle ne revient jamais,
  // même après un remontage du composant.
  const conversationStarted = isConversationActive;
  // Entrepreneur : Clara pose les questions dans le chat, aucun formulaire dessous.
  const contextVisible = !["IDLE", "LISTENING", "ANALYZING", "CONTRACTOR"].includes(mode);
  const popularQuestions = usePopularQuestions(3);
  const homeownerTrending = popularQuestions.items.filter((item) => item.intent !== "contractor");
  const intentSuggestions: IntentSuggestion[] = lang === "en"
    ? [
        { label: "I’m looking for a real estate broker", intent: "homeowner_problem", source: "default" },
        { label: "Clean my air ducts", intent: "homeowner_problem", source: "default" },
        { label: "I’m a contractor", intent: "contractor_onboarding", source: "default" },
      ]
    : surface !== "home" && popularQuestions.source === "trending" && homeownerTrending.length >= 3
    ? homeownerTrending.slice(0, 3).map((item) => ({
        label: item.label,
        intent: item.intent === "comparison" ? "quote_comparison" : "homeowner_problem",
        source: "trending",
      }))
    : DEFAULT_INTENT_SUGGESTIONS;

  // Reprise de LA conversation : rafraîchissement, retour, réouverture,
  // et même compte sur un autre appareil.
  useEffect(() => {
    if (hydrated.current && (!campaignEntry || hydratedCampaignRef.current === campaignEntry.intent)) return;
    hydrated.current = true;
    hydratedCampaignRef.current = campaignEntry?.intent ?? null;
    if (campaignEntry) setActiveCampaign(campaignEntry);
    const hydrationRequest = ++campaignHydrationRequestRef.current;
    const hydrationAudienceEpoch = audienceEpochRef.current;
    (async () => {
      try {
        const state = await startOrResumeClaraSession({ language: lang, entrypoint: "home_clara_box" });
        if (hydrationRequest !== campaignHydrationRequestRef.current || hydrationAudienceEpoch !== audienceEpochRef.current) return;

        const campaign = !forcedContractor ? resolveHomeCampaign(campaignEntry, !isContractorContext(state.context) ? readWorkflow(state.context)?.sub_workflow : null, !isContractorContext(state.context) ? readHomeCursor()?.campaign : null) : null;
        if (campaign && audienceEpochRef.current === hydrationAudienceEpoch) {
          // Suspend PRO, never rotate its session or edit the stored account role.
          pauseActiveContractorFlow();
          setActiveCampaign(campaign);
          setAudience("homeowner");
          setContractorFlow(false);
          setMode("PROJECT");
          const scoped = buildClaraHistory(state.messages, "homeowner").messages;
          const texts = new Set(scoped.map(message => message.content));
          const restored = state.messages.filter(message => texts.has(message.text.slice(0, 2000)))
            .map(message => ({ ...message, audience: "homeowner" as const }));
          const greetingId = `campaign-${campaign.intent}-${state.session_id}`;
          const alreadyGreeted = readWorkflow(state.context)?.sub_workflow === campaign.intent && state.messages.some(message => message.text === campaign.greeting);
          const campaignGreeting: Msg = { id: greetingId, role: "assistant", text: campaign.greeting, audience: "homeowner", status: "complete" };
          setMessages(current => reconcileMessages(current, alreadyGreeted ? restored : [...restored, campaignGreeting]));
          workflowRef.current = alreadyGreeted ? readWorkflow(state.context) : { ...nextWorkflowState(readWorkflow(state.context), "homeowner_problem").state, sub_workflow: campaign.intent };
          if (!alreadyGreeted) {
            rememberWorkflow(workflowRef.current);
            rememberClaraReferences({ current_intent: "PROJECT", detected_role: "HOMEOWNER" });
          }
          if (!alreadyGreeted) {
            rememberHomeCursor({ text: campaign.greeting, options: [...campaign.choices], campaign: campaign.intent, attribution: homeCampaignAttribution(location.search) });
            setQuickReplies({ messageId: greetingId, options: [...campaign.choices] });
            void appendClaraMessage({ role: "assistant", text: campaign.greeting, clientMessageId: greetingId, audience: "homeowner" }).catch(() => undefined);
            trackCopilotEvent("clara_chat_opened", { intent: campaign.intent, ...homeCampaignAttribution(location.search) });
          } else {
            const cursor = readHomeCursor();
            const last = restored.at(-1);
            if (last?.role === "assistant" && last.text === campaign.greeting) setQuickReplies({ messageId: last.id, options: [...campaign.choices] });
            else if (cursor && last?.role === "assistant" && last.text === cursor.text) setQuickReplies({ messageId: last.id, options: cursor.options });
          }
          return;
        }

        const resumedContractor = !forcedHomeowner && !hasExplicitHomeownerFlow() && isContractorContext(state.context);
        // Lien entrepreneur : un fil propriétaire existant reste sur le serveur
        // (historique), mais n'est jamais affiché ni hérité dans ce parcours.
        const homeownerTexts = forcedHomeowner
          ? new Set(buildClaraHistory(state.messages, "homeowner").messages.map(message => message.content))
          : null;
        const restored = forcedHomeowner
          ? state.messages.filter(m => homeownerTexts?.has(m.text.slice(0, 2000)))
              .map(m => ({ id: m.id, role: m.role, text: m.text, type: m.type, audience: "homeowner" as const }))
          : forcedContractor && !resumedContractor
            ? []
            : state.messages.map((m) => ({ id: m.id, role: m.role, text: m.text, type: m.type }));
        setMessages((current) => reconcileMessages(current, restored));
        workflowRef.current = readWorkflow(state.context);
        const latestUser = [...restored].reverse().find((message) => message.role === "user");
        const restoredMode = typeof state.context.current_intent === "string"
          ? state.context.current_intent.toUpperCase() as ClaraSurfaceMode
          : latestUser ? detectSurfaceMode(latestUser.text) : "IDLE";
        // Context and qualification must be restored with the messages.
        // A local marker only applies to this exact canonical conversation.
        hydrateClaraQualification(state.context.workflow as Record<string, unknown> | undefined);
        const contractor = !forcedHomeowner && resolveClaraContractorEntry(state.context, forcedAudience);
        if (audienceEpochRef.current !== 0) return;
        if (forcedContractor && !resumedContractor) {
          rememberClaraReferences({ current_intent: "contractor_onboarding", detected_role: "CONTRACTOR" });
        }
        if (forcedHomeowner) {
          pauseActiveContractorFlow();
          rememberClaraReferences({ current_intent: "PROJECT", detected_role: "HOMEOWNER" });
        }
        setAudience(contractor ? "contractor" : "homeowner");
        setContractorFlow(contractor);
        rememberActiveContractorFlow(contractor);
        setMode(contractor ? "CONTRACTOR" : restoredMode);
        // Rafraîchissement : les choix de la dernière question maison reviennent.
        const cursor = contractor ? null : readHomeCursor();
        const lastRestored = restored[restored.length - 1];
        if (cursor && cursor.options.length >= 2 && lastRestored?.role === "assistant" && lastRestored.text.trim() === cursor.text.trim()) {
          setQuickReplies({ messageId: lastRestored.id, options: cursor.options });
        }
      } catch {
        // Preserve this session’s in-chat progress when the server is unavailable.
        // An explicit role change made while hydration was pending always wins.
        if (!forcedHomeowner && !campaignEntry && audienceEpochRef.current === 0 && (forcedContractor || hasActiveContractorFlow())) {
          rememberActiveContractorFlow(true);
          setContractorFlow(true);
        }
      } finally {
        // A contextual message must never race the async restore of history.
        if (mountedRef.current && hydrationRequest === campaignHydrationRequestRef.current) {
          setHydrationComplete(true);
        }
      }
    })();
  }, [campaignEntry, forcedAudience, forcedContractor, forcedHomeowner, lang, location.search, setAudience]);

  const switchToHomeowner = useCallback(() => {
    // Persist first so a remount/hydration cannot restore the contractor view.
    pauseActiveContractorFlow();
    try { closeAlex(); } catch { /* aucune session vocale active */ }
    qualificationStepRef.current = null;
    contractorTransitionRef.current = false;
    setContractorFlow(false);
    setQuickReplies(null);
    setTransitionPause(false);
    activeTypingIdRef.current = null;
    setClaraTyping(false);
    setClaraBreathing(false);
    setBusy(false);
    setAudience("homeowner");
    setMode("PROJECT");
    lastIntentRef.current = "homeowner_problem";
    workflowRef.current = nextWorkflowState(workflowRef.current, "homeowner_problem").state;
    rememberWorkflow(workflowRef.current);
    rememberClaraReferences({ current_intent: "PROJECT", detected_role: "HOMEOWNER" });
    setSwitchConfirm(false);
    homePromptRef.current();
    focusComposer();
  }, [closeAlex, focusComposer, setAudience]);

  useEffect(() => {
    window.addEventListener(CLARA_HOMEOWNER_REQUEST_EVENT, switchToHomeowner);
    return () => window.removeEventListener(CLARA_HOMEOWNER_REQUEST_EVENT, switchToHomeowner);
  }, [switchToHomeowner]);

  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    const publishHeight = () => {
      rootRef.current?.style.setProperty("--clara-composer-height", `${composer.getBoundingClientRect().height}px`);
      keepComposerVisible();
    };
    publishHeight();
    const observer = new ResizeObserver(publishHeight);
    observer.observe(composer);
    return () => observer.disconnect();
  }, [keepComposerVisible]);

  useEffect(() => {
    const updateOnline = () => {
      const next = navigator.onLine;
      setOnline(next);
      if (next) setError((current) => current === "Connexion interrompue. Votre message reste ici." ? null : current);
    };
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  useEffect(() => keepComposerVisible(), [messages, busy, composerText, keepComposerVisible]);

  useEffect(() => {
    if (!quickReplies || busy || messages.length === 0 || !isNearBottom()) return;
    // Les choix apparaissent après la réponse : si le lecteur suivait déjà le
    // bas, leur dernière ligne doit rester atteignable au-dessus du composeur.
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => scrollToLatest("auto"));
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, [busy, quickReplies, messages.length, isNearBottom, scrollToLatest]);

  useEffect(() => {
    trackCopilotEvent("clara_chat_opened", { surface: "home_clara_box" });
  }, []);


  // ONE CLARA — la voix n'a pas d'historique séparé : chaque parole apparaît
  // ici en direct, puis l'état serveur fait autorité à la fermeture.
  useEffect(() => {
    const onVoiceMessage = (event: Event) => {
      const detail = (event as CustomEvent).detail as { id: string; role: "user" | "assistant"; text: string; requiresNextStep?: boolean };
      if (!detail?.text) return;
      if (detail.role === "assistant" && audienceRef.current === "contractor" && (detail.requiresNextStep || promisesDeferredFollowup(detail.text))) {
        detail.text = CLARA_NEXT_STEP_TEXT;
        // Stop the voice transport before showing the concrete next screen.
        window.dispatchEvent(new CustomEvent(CLARA_VOICE_TEXT_INPUT_EVENT));
        useAlexVoiceLockedStore.getState().closeVoiceSession("fallback_to_chat");
        setVoiceActive(false);
        void continuePricingRef.current();
      }
      // Anti-duplication : même identifiant, ou même énoncé final déjà affiché
      // (les transcriptions partielles ne doivent jamais créer un doublon).
      const normalized = detail.text.trim().toLowerCase();
      setMessages((previous) => {
        if (previous.some((m) => m.id === detail.id)) {
          return previous.map((message) => message.id === detail.id
            ? { ...message, text: detail.text, status: "complete" }
            : message);
        }
        const last = [...previous].reverse().find((m) => m.role === detail.role);
        if (last && last.text.trim().toLowerCase() === normalized) return previous;
        return [...previous, { id: detail.id, role: detail.role, text: detail.text, status: "complete", audience: audienceRef.current }];
      });
      if (detail.role === "user") {
        setQuickReplies(null);
        if (audienceRef.current === "contractor") contractorFlowRef.current?.captureVoice(detail.text);
        // Réponse vocale à la question en cours : même enregistrement que le texte.
        if (qualificationStepRef.current) {
          if (qualificationStepRef.current.field === "service_areas" && isAddressAnswer(detail.text)) return;
          applyAnswer(qualificationStepRef.current, detail.text);
          qualificationStepRef.current = null;
          // Même machine d’états que le texte : question suivante ou transition.
          void askNextRef.current?.().then((asked) => {
            if (!asked) void transitionRef.current?.(detail.text);
          });
        }
        const nextMode = detectSurfaceMode(detail.text);
        if (nextMode !== "IDLE") setMode(nextMode);
      }
    };

    const onVoiceClosed = () => {
      // Retour au clavier : même conversation, simple changement de canal.
      setVoiceActive(false);
      if (!continuingPricingRef.current) contractorFlowRef.current?.resumeAfterVoice();
      trackCopilotEvent("clara_input_mode_changed", { surface: "home_clara_box", mode: "text" });
      void (async () => {
        try {
          const state = await startOrResumeClaraSession({ language: lang, entrypoint: "home_clara_box" });
          setMessages((current) => reconcileMessages(current, state.messages.map((m) => ({ id: m.id, role: m.role, text: m.text }))));
        } catch {
          // Les messages déjà visibles restent affichés.
        }
      })();
    };

    window.addEventListener(CLARA_VOICE_MESSAGE_EVENT, onVoiceMessage);
    window.addEventListener(CLARA_VOICE_CLOSED_EVENT, onVoiceClosed);
    return () => {
      window.removeEventListener(CLARA_VOICE_MESSAGE_EVENT, onVoiceMessage);
      window.removeEventListener(CLARA_VOICE_CLOSED_EVENT, onVoiceClosed);
    };
  }, [lang]);

  // Résultat média : seulement ce que l'analyse a réellement produit.
  useEffect(() => {
    for (const item of mediaItems) {
      if (item.status !== "done" || !item.summary) continue;
      if (announcedMedia.current.has(item.id)) continue;
      announcedMedia.current.add(item.id);

      const messageId = uid();
      setMessages((previous) => [...previous, { id: messageId, role: "assistant", text: item.summary as string }]);
      setContextStatus(item.summary);
      void appendClaraMessage({
        role: "assistant",
        text: item.summary,
        clientMessageId: messageId,
      }).catch(() => {});
    }
  }, [mediaItems]);

  /**
   * Ouverture unique : Clara et le bouton visible passent exactement ici.
   * Aucune confirmation n'est écrite avant que la route ait réellement changé.
   */
  const runOpen = useCallback(
    async (intent: ClaraWorkflowIntent, note?: string) => {
      const destination = resolveClaraDestination(intent);
      if (!destination || openingPageRef.current) return false;
      openingPageRef.current = true;
      try {
        if (window.matchMedia("(max-width: 1023px)").matches) {
          const messageId = uid();
          const text = destination.ctaLabel === "Ouvrir le formulaire"
            ? "Je vous ouvre le formulaire. Je reste ici si vous avez une question."
            : "Je vous ouvre la page. Je reste ici si vous avez une question.";
          (document.activeElement as HTMLElement | null)?.blur();
          setMessages((previous) => [...previous, { id: messageId, role: "assistant", text }]);
          void appendClaraMessage({ role: "assistant", text, clientMessageId: messageId }).catch(() => {});
          await new Promise<void>((resolve) => window.setTimeout(resolve, 1600));
          if (!mountedRef.current) return false;
          setOpeningPage(true);
          await new Promise<void>((resolve) => window.setTimeout(resolve,
            window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320));
          if (!mountedRef.current) return false;
        }

        trackCopilotEvent("clara_navigation_attempted", { surface: "home_clara_box", kind: destination.path });
        logClaraWorkflowEvent("workflow_started", { intent, step: destination.path });
        const { ok } = await openClaraDestination(navigate, destination, { intent, note });

        const messageId = uid();
        const text = ok ? openSuccessMessage(destination) : openFailureMessage(destination);
        setMessages((previous) => [
          ...previous,
          { id: messageId, role: "assistant", text, action: ok ? undefined : { label: destinationCtaLabel(destination), intent } },
        ]);
        void appendClaraMessage({ role: "assistant", text, clientMessageId: messageId }).catch(() => {});
        trackCopilotEvent(ok ? "clara_navigation_succeeded" : "clara_navigation_failed", {
          surface: "home_clara_box",
          kind: destination.path,
        });
        if (ok) onDestinationOpened?.();
        return ok;
      } finally {
        openingPageRef.current = false;
        if (mountedRef.current) setOpeningPage(false);
      }
    },
    [navigate, onDestinationOpened],
  );

  const openContractorAfterTransition = useCallback(async (note?: string) => {
    const destination = resolveClaraDestination("contractor_onboarding");
    if (!destination) return false;
    const { ok } = await openClaraDestination(navigate, destination, {
      intent: "contractor_onboarding",
      note,
    });
    if (!ok && mountedRef.current) {
      const messageId = uid();
      const text = openFailureMessage(destination);
      setMessages((previous) => [...previous, {
        id: messageId,
        role: "assistant",
        text,
        action: { label: destinationCtaLabel(destination), intent: "contractor_onboarding" },
      }]);
      void appendClaraMessage({ role: "assistant", text, clientMessageId: messageId }).catch(() => {});
    }
    return ok;
  }, [navigate]);

  const finishContractorTransition = useCallback(async (note?: string) => {
    if (!mountedRef.current) return;
    // Point d'abandon mesurable no 1 : intention entrepreneur exprimée à l'accueil.
    void trackFunnelStep("home_contractor_click", { metadata: { surface: "home_clara_box" } });
    // Le texte est déjà entièrement affiché : pause de lecture, puis 3 pulsations.
    await new Promise<void>((resolve) => window.setTimeout(resolve, TRANSITION_READ_MS));
    if (!mountedRef.current || audienceRef.current !== "contractor") return;
    setTransitionPause(true);
    await new Promise<void>((resolve) => window.setTimeout(resolve, TRANSITION_PULSE_MS * TRANSITION_PULSES + 80));
    if (!mountedRef.current || audienceRef.current !== "contractor") return;
    const ok = await openContractorAfterTransition(note);
    // Jamais de cul-de-sac : si l'ouverture échoue, la conversation redevient utilisable.
    if (mountedRef.current) {
      setTransitionPause(false);
      setBusy(false);
      contractorTransitionRef.current = false;
      if (!ok) setMode("IDLE");
    }
  }, [openContractorAfterTransition]);

  /** Écrit une phrase de Clara dans la conversation visible ET canonique. */
  const sayClara = useCallback(async (rawText: string, rawQuick?: string[]) => {
    if (!mountedRef.current) return;
    const speechAudience = audienceRef.current;
    const speechEpoch = audienceEpochRef.current;
    const text = localizeClaraScript(rawText, lang);
    const quick = rawQuick?.map((item) => localizeClaraScript(item, lang));
    // A resumed flow can replay a welcome + question pair. Check the whole
    // unanswered assistant turn, but allow the same question after a user reply.
    const unanswered = [];
    for (let i = messagesRef.current.length - 1; i >= 0; i--) {
      const message = messagesRef.current[i];
      if (message.role !== "assistant") break;
      unanswered.push(message);
    }
    const existing = unanswered.find((message) =>
      (!message.audience || message.audience === speechAudience)
      && message.text.trim() === text.trim(),
    );
    if (existing) {
      setQuickReplies(quick && quick.length >= 2 ? { messageId: existing.id, options: quick } : null);
      return;
    }
    const messageId = uid();
    setQuickReplies(null);
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    // Courte respiration avant la réponse : « Clara écrit… » reste dans le fil.
    if (!reducedMotion) {
      setClaraBreathing(true);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 400 + Math.round(Math.random() * 300)));
      if (!mountedRef.current || audienceEpochRef.current !== speechEpoch) return;
      setClaraBreathing(false);
    }
    activeTypingIdRef.current = messageId;
    setMessages((previous) => [...previous, { id: messageId, role: "assistant", text: "", status: "streaming", audience: speechAudience }]);
    // Affichage progressif seulement : le texte enregistré reste exact.
    setClaraTyping(true);
    await playTyping(text, (value) => {
      setMessages((previous) => previous.map((m) => (m.id === messageId ? { ...m, text: value, status: "streaming" } : m)));
    }, { reducedMotion, isAlive: () => mountedRef.current && activeTypingIdRef.current === messageId });

    if (!mountedRef.current || audienceEpochRef.current !== speechEpoch) return;
    if (activeTypingIdRef.current !== messageId) {
      setMessages((previous) => previous.map((m) => (m.id === messageId ? { ...m, status: "complete" } : m)));
      setClaraTyping(false);
      return;
    }
    setQuickReplies(quick && quick.length >= 2 ? { messageId, options: quick } : null);
    // L’enregistrement se fait en arrière-plan : aucun « Analyse en cours… » après une question.
    setClaraTyping(false);
    activeTypingIdRef.current = null;
    setMessages((previous) => previous.map((m) => (m.id === messageId ? { ...m, text, status: "complete" } : m)));
    void appendClaraMessage({ role: "assistant", text, clientMessageId: messageId, audience: speechAudience }).catch(() => undefined);
  }, [lang]);

  homePromptRef.current = () => {
    const cursor = readHomeCursor();
    const intro = lang === "en" ? "Of course. Tell me about your property project in a few words." : "Bien sûr. Décrivez-moi votre projet pour votre propriété en quelques mots.";
    void sayClara(cursor?.text ?? intro, cursor?.options);
  };

  const addFlowUserMessage = useCallback((text: string) => {
    const id = uid();
    setQuickReplies(null);
    setMessages((previous) => [...previous, { id, role: "user", text, audience: "contractor" }]);
    void appendClaraMessage({ role: "user", text, clientMessageId: id, audience: "contractor" }).catch(() => undefined);
    scrollToLatest("smooth");
  }, [scrollToLatest]);

  continuePricingRef.current = async () => {
    if (continuingPricingRef.current) return;
    continuingPricingRef.current = true;
    setBusy(true);
    setNextStepRetry(false);
    try {
      if (contractorFlowRef.current) {
        await contractorFlowRef.current.continueToProposal();
        return;
      }
      const result = await openClaraPricingNextStep(navigate);
      if (!result.ok) throw new Error("navigation");
      onDestinationOpened?.();
    } catch {
      setError("Impossible d’ouvrir votre proposition pour le moment. Vos réponses sont conservées.");
      setNextStepRetry(true);
    } finally {
      continuingPricingRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  };

  /**
   * Qualification entrepreneur : Clara pose une seule question utile par tour,
   * jamais une déjà répondue. L'audit ne s'ouvre qu'ensuite.
   * Retourne `true` quand une question a été posée (donc pas de navigation).
   */
  const askNextQualification = useCallback(
    async (options: { opening?: boolean } = {}) => {
      // Le parcours entrepreneur avance maintenant dans le chat :
      // aucune redirection automatique vers l'audit.
      if (options.opening) await sayClara(CLARA_CONTRACTOR_OPENING);
      rememberActiveContractorFlow(true);
      setContractorFlow(true);
      qualificationStepRef.current = null;
      trackCopilotEvent("contractor_context_captured", { surface: "home_clara_box", kind: "in_chat_flow" });
      return true;
      // Entreprise déjà identifiée (audit précédent) : jamais redemandée.
      const known = getClaraQualification();
      if (!known.business_name) {
        try {
          const raw = window.sessionStorage.getItem("unpro_audit_ia_result");
          const name = raw ? (JSON.parse(raw) as { business_name?: string | null }).business_name : null;
          if (name) saveClaraQualification({ business_name: name });
        } catch {
          /* rien de connu */
        }
      }
      const step = nextQualificationStep(getClaraQualification());
      qualificationStepRef.current = step;
      if (!step) return false;
      if (options.opening) await sayClara(CLARA_CONTRACTOR_OPENING);
      await sayClara(step.question, step.quickReplies);
      trackCopilotEvent("contractor_context_captured", {
        surface: "home_clara_box",
        kind: step.field,
      });
      return true;
    },
    [sayClara],
  );


  const beginTextContractorTransition = useCallback(async (note: string, transitionText: string = CLARA_CONTRACTOR_TRANSITION_TEXT) => {
    const transitionCopy = localizeClaraScript(transitionText, lang);
    // Seule la garde d'unicité s'applique : un état « occupé » résiduel ne doit
    // jamais bloquer la transition entrepreneur.
    if (contractorTransitionRef.current) return;
    contractorTransitionRef.current = true;
    setBusy(true);
    setError(null);
    setQuickReplies(null);

    const assistantId = uid();
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    setMessages((previous) => [...previous, { id: assistantId, role: "assistant", text: reduceMotion ? transitionCopy : "" }]);

    if (!reduceMotion) {
      setClaraTyping(true);
      await playTyping(transitionCopy, (value) => {
        setMessages((previous) => previous.map((message) =>
          message.id === assistantId ? { ...message, text: value } : message,
        ));
      }, { isAlive: () => mountedRef.current });
      setClaraTyping(false);
      if (!mountedRef.current) return;
    }

    await appendClaraMessage({
      role: "assistant",
      text: transitionCopy,
      clientMessageId: assistantId,
    }).catch(() => undefined);
    await finishContractorTransition(note);
  }, [finishContractorTransition, lang]);

  askNextRef.current = () => askNextQualification();

  // Ouverture depuis un formulaire : salutation contextuelle unique par onglet, puis UNE question.
  useEffect(() => {
    if (!formIntake) return;
    const intake = getClaraFormIntake();
    const key = `unpro_clara_form_intake_greeted:${location.pathname}`;
    try { if (!intake || window.sessionStorage.getItem(key)) return; window.sessionStorage.setItem(key, "1"); } catch { if (!intake) return; }
    const greeting = buildIntakeGreeting(intake, lang === "fr" ? "fr" : "en");
    void sayClara(greeting.text, greeting.quickReplies);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formIntake]);
  transitionRef.current = (note: string) => beginTextContractorTransition(note, CLARA_CONTRACTOR_ANALYSIS_NOTE);

  useEffect(() => {
    const onVoiceFinished = (event: Event) => {
      const detail = (event as CustomEvent<{ note?: string }>).detail;
      if (contractorTransitionRef.current) return;
      contractorTransitionRef.current = true;
      setBusy(true);
      void finishContractorTransition(detail?.note);
    };
    window.addEventListener(CLARA_CONTRACTOR_VOICE_FINISHED_EVENT, onVoiceFinished);
    return () => window.removeEventListener(CLARA_CONTRACTOR_VOICE_FINISHED_EVENT, onVoiceFinished);
  }, [finishContractorTransition]);

  // « Je veux un projet semblable » : même conversation propriétaire, contexte du projet.
  useEffect(() => {
    const onInspiration = (event: Event) => {
      const detail = parseInspirationDetail((event as CustomEvent).detail);
      if (!detail || forcedContractor) return;
      inspirationRef.current = detail;
      rememberClaraReferences({
        current_intent: "PROJECT", detected_role: "HOMEOWNER",
        workflow: { ...(workflowRef.current ?? {}), inspiration_project_id: detail.projectId, inspiration_service: detail.serviceName },
      });
      trackCopilotEvent("clara_chat_opened", { intent: "project_inspiration", project_id: detail.projectId });
      // Parcours entrepreneur actif : on revient d'abord au propriétaire (même conversation),
      // puis Clara reprend le projet choisi sans que l'invite générique l'écrase.
      const wasContractor = audienceRef.current === "contractor";
      if (wasContractor) switchToHomeowner();
      else setAudience("homeowner");
      window.setTimeout(() => {
        if (inspirationRef.current?.projectId !== detail.projectId) return;
        if (detail.intent === "contact_author") {
          // Demande CET auteur : intérêt NOTÉ seulement; vérification avant toute recommandation.
          inspirationRef.current = null;
          let sid = "nosession";
          try { sid = sessionStorage.getItem("unpro_inspiration_sid") ?? sid; } catch { /* noop */ }
          void logFunnelEvent({
            event_type: "owner_interest", step: "home_inspiration",
            metadata: { project_id: detail.projectId, author_verified: detail.authorVerified, contact_made: false },
            dedupe_key: `owner_interest:${detail.projectId}:${sid}`,
          });
          void sayClara(authorInterestReply(detail));
          return;
        }
        void sayClara(inspirationGreeting(detail), inspirationChoices());
      }, wasContractor ? 1600 : 0);
    };
    window.addEventListener(CLARA_PROJECT_INSPIRATION_EVENT, onInspiration);
    return () => window.removeEventListener(CLARA_PROJECT_INSPIRATION_EVENT, onInspiration);
  }, [sayClara, forcedContractor, switchToHomeowner, setAudience]);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;

      const benefit = audienceRef.current === "contractor" && !formIntake && benefitIntent(text);
      if (benefit) {
        const answer = benefitAnswer(benefit, lang === "en");
        addFlowUserMessage(text);
        setBusy(true);
        try { await sayClara(answer.text, [answer.label]); }
        finally { if (mountedRef.current) setBusy(false); }
        return;
      }

      // Choix après une réalisation : intérêt NOTÉ seulement, aucun contact prétendu.
      const inspiration = inspirationRef.current;
      const inspirationChoice = inspiration && audienceRef.current !== "contractor" ? matchInspirationChoice(text) : null;
      if (inspiration && inspirationChoice) {
        inspirationRef.current = null;
        const userId = uid();
        setError(null);
        setQuickReplies(null);
        setMessages((previous) => [...previous, { id: userId, role: "user", text, audience: "homeowner" }]);
        void appendClaraMessage({ role: "user", text, clientMessageId: userId, audience: "homeowner" }).catch(() => undefined);
        if (inspirationChoice === "contact_author") {
          let sid = "nosession";
          try { sid = sessionStorage.getItem("unpro_inspiration_sid") ?? sid; } catch { /* noop */ }
          void logFunnelEvent({
            event_type: "owner_interest", step: "home_inspiration",
            metadata: { project_id: inspiration.projectId, author_verified: inspiration.authorVerified, contact_made: false },
            dedupe_key: `owner_interest:${inspiration.projectId}:${sid}`,
          });
        }
        await sayClara(inspirationChoice === "contact_author" ? authorInterestReply(inspiration) : findCompatibleReply(inspiration));
        focusComposer();
        return;
      }
      if (!messages.some((message) => message.role === "user")) {
        logQuestion(text, { source: "chat_composer", lang: lang === "fr" ? "fr-CA" : "en-CA" });
      }

      // Formulaire visible : la réponse remplit ses champs, une question à la fois.
      const intake = formIntake ? getClaraFormIntake() : null;
      if (intake && audienceRef.current === "contractor") {
        const userId = uid();
        setError(null);
        setQuickReplies(null);
        setMessages((previous) => [...previous, { id: userId, role: "user", text, audience: "contractor" }]);
        void appendClaraMessage({ role: "user", text, clientMessageId: userId, audience: "contractor" }).catch(() => undefined);
        setBusy(true);
        try {
          const reply = answerIntake(intake, text, lang === "fr" ? "fr" : "en");
          await sayClara(reply.text, reply.quickReplies);
        } finally {
          if (mountedRef.current) setBusy(false);
          focusComposer();
        }
        return;
      }

      // Parcours entrepreneur dans le chat : la réponse libre lui revient.
      if (audienceRef.current === "contractor" && contractorFlow && contractorFlowRef.current?.handleText(text)) {
        setError(null);
        focusComposer();
        return;
      }

      setError(null);
      setQuickReplies(null);
      offerCallback(null);
      const userMessageId = uid();
      const history = [...messages, { id: userMessageId, role: "user" as const, text, audience: audienceRef.current }];
      setMessages(history);
      // Envoi utilisateur : on descend toujours au dernier message, en douceur.
      scrollToLatest("smooth");

      // Qualification entrepreneur en cours : la réponse est enregistrée tout
      // de suite, puis Clara pose la question suivante — ou ouvre l'audit.
      const pendingStep = qualificationStepRef.current;
      if (pendingStep) {
        setBusy(true);
        void appendClaraMessage({ role: "user", text, clientMessageId: userMessageId, audience: "contractor" }).catch(() => {});
        if (pendingStep.field === "service_areas" && isAddressAnswer(text)) {
          try { await sayClara(CLARA_ADDRESS_CLARIFICATION); }
          finally { setBusy(false); }
          return;
        }
        applyAnswer(pendingStep, text);
        qualificationStepRef.current = null;
        try {
          const asked = await askNextQualification();
          if (!asked) {
            await beginTextContractorTransition(text, CLARA_CONTRACTOR_ANALYSIS_NOTE);
            return;
          }
        } finally {
          if (mountedRef.current && qualificationStepRef.current) setBusy(false);
          focusComposer();
        }
        return;
      }

      // Rôle de la conversation : « propriétaire » s'interprète selon la question
      // ACTIVE de Clara. Une réponse à une question sur l'entreprise reste
      // dans le parcours entrepreneur — jamais de Dossier maison.
      const lastAssistantText = [...messages].reverse().find((m) => m.role === "assistant")?.text ?? "";
      const contractorTurn = audienceRef.current === "contractor"
        || (!activeCampaign && !hasExplicitHomeownerFlow() && isContractorConversationTurn(text, lastAssistantText));

      // Situation RBQ : mêmes 6 statuts que « Mon profil », jamais une 2e validation.
      if (contractorTurn && (mentionsRbq(lastAssistantText) || mentionsRbq(text))) {
        const declaration = mapRbqAnswer(text);
        if (declaration || isAmbiguousRbqAnswer(text)) {
          setAudience("contractor");
          setBusy(true);
          void appendClaraMessage({ role: "user", text, clientMessageId: userMessageId, audience: "contractor" }).catch(() => {});
          try {
            if (declaration) {
              saveClaraQualification({ rbq_declaration: declaration });
              trackCopilotEvent("contractor_context_captured", { surface: "home_clara_box", kind: `rbq_${declaration}` });
              await sayClara("Merci, c'est noté comme déclaré. UNPRO le vérifiera; on continue votre inscription.");
              await askNextQualification();
            } else {
              await sayClara(CLARA_RBQ_QUESTION, CLARA_RBQ_QUICK_REPLIES);
            }
          } finally {
            if (mountedRef.current) setBusy(false);
          }
          return;
        }
      }

      const detectedMode = detectSurfaceMode(text);
      const nextMode = contractorTurn ? "CONTRACTOR" : activeCampaign && detectedMode === "IDLE" ? "PROJECT" : detectedMode;
      setMode(nextMode === "IDLE" ? "ANALYZING" : nextMode);
      rememberClaraReferences({ current_intent: nextMode, detected_role: nextMode === "CONTRACTOR" ? "CONTRACTOR" : undefined });

      // Dossier maison : ce que le propriétaire vient de déclarer est conservé
      // tel quel, avec sa provenance. Aucune interprétation n'est enregistrée.
      // Le dossier maison appartient au parcours propriétaire uniquement.
      if (nextMode === "PROJECT" && audienceRef.current === "homeowner") {
        rememberInDossier({
          category: "project",
          label: text.slice(0, 160),
          detail: "Décrit par le propriétaire pendant la conversation.",
          provenance: "declared",
        });
      }


      // Routeur unique : l'intention ouvre, suspend ou reprend un parcours réel,
      // sans jamais être montrée à l'utilisateur ni perdre l'étape en cours.
      const classified = detectClaraWorkflowIntent(text);
      const detected = classified.intent;
      const destination = resolveClaraDestination(detected, classified.confidence);
      if (destination) lastIntentRef.current = detected;
      logClaraWorkflowEvent("intent_detected", { intent: detected });
      const transition = nextWorkflowState(workflowRef.current, detected);
      if (transition.state !== workflowRef.current) {
        workflowRef.current = activeCampaign && audienceRef.current === "homeowner"
          ? { ...transition.state, sub_workflow: activeCampaign.intent } : transition.state;
        rememberWorkflow(workflowRef.current);
      }
      for (const event of transition.events) {
        logClaraWorkflowEvent(event, {
          intent: transition.state.intent,
          step: transition.state.step ?? null,
        });
      }

      setBusy(true);
      trackCopilotEvent("message_sent", { surface: "home_clara_box" });

      // Entrepreneur : Clara qualifie directement dans le chat, sans longue réponse.
      if ((destination && detected === "contractor_onboarding") || (contractorTurn && !contractorFlow)) {
        void appendClaraMessage({ role: "user", text, clientMessageId: userMessageId, audience: "contractor" }).catch(() => {});
        setAudience("contractor");
        trackCopilotEvent("contractor_intent_detected", { surface: "home_clara_box" });
        try {
          const asked = await askNextQualification();
          if (!asked) {
            await beginTextContractorTransition(text, CLARA_CONTRACTOR_ANALYSIS_NOTE);
            return;
          }
        } finally {
          if (mountedRef.current && !contractorTransitionRef.current) setBusy(false);
          focusComposer();
        }
        return;
      }
      void appendClaraMessage({ role: "user", text, clientMessageId: userMessageId, audience: audienceRef.current }).catch(() => {});

      const assistantId = uid();
      const reveal = createStreamingTyping((shown) => {
        setMessages((prev) => prev.map((m) => m.id === assistantId
          ? { ...m, text: shown, status: "streaming" } : m));
      }, {
        reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
        isAlive: () => mountedRef.current,
      });
      // Délai borné : un flux muet 30 s est interrompu, et son retour tardif est ignoré.
      const stalled = new AbortController();
      let watchdog = window.setTimeout(() => stalled.abort(), 30000);
      const keepAlive = () => { window.clearTimeout(watchdog); watchdog = window.setTimeout(() => stalled.abort(), 30000); };
      try {
        const requestAudience = audienceRef.current;
        const requestEpoch = audienceEpochRef.current;
        const scopedHistory = buildClaraHistory(history, requestAudience);
        const { supabase } = await import("@/integrations/supabase/client");
        const { data: authSession } = await supabase.auth.getSession();
        const res = await fetch(`${SUPABASE_URL}/functions/v1/alex-chat`, {
          method: "POST",
          signal: stalled.signal,
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${authSession.session?.access_token ?? SUPABASE_KEY}`,
          },
          body: JSON.stringify({
            messages: scopedHistory.messages,
            session_token: peekClaraSessionToken(),
            context: {
              surface: "home_clara_box",
              responseLanguage: lang === "en" ? "en-CA" : "fr-CA",
              currentPage: homeCampaignContext(audienceRef.current === "homeowner" ? activeCampaign : null, formatClaraPageContext(getClaraPageContext())),
              mode: nextMode,
              userRole: audienceRef.current,
              conversationSummary: scopedHistory.summary,
              contractorQualification: audienceRef.current === "contractor" ? getClaraQualification() : undefined,
              addressScope: "homeownerPropertyAddress is separate from contractorBusinessAddress and contractorServiceArea; pending addresses are unverified",
              homeownerProject: audienceRef.current === "homeowner" ? grantHandoff?.projectContext : undefined,
              workflow: workflowRef.current,
            },
          }),
        });

        if (audienceRef.current !== requestAudience || audienceEpochRef.current !== requestEpoch) return;

        if (!res.ok || !res.body) throw new Error(`alex-chat ${res.status}`);

        setMessages((prev) => [
          ...prev,
          { id: assistantId, role: "assistant", text: "", status: "streaming", audience: requestAudience },
        ]);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let full = "";

        for (;;) {
          const { done, value } = await reader.read();
          if (audienceRef.current !== requestAudience || audienceEpochRef.current !== requestEpoch) { await reader.cancel(); return; }
          if (done) break;
          keepAlive();
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const json = JSON.parse(payload);
              const delta = json?.choices?.[0]?.delta?.content;
              if (typeof delta === "string") {
                full += delta;
                const shown = cleanAlexText(extractQuickReplies(full).text);
                reveal.update(shown);
              }
            } catch {
              /* partial frame — ignore */
            }
          }
        }

        window.clearTimeout(watchdog);
        const parsed = extractQuickReplies(full);
        const finalText = cleanAlexText(parsed.text);
        const noContractor = requestAudience === "homeowner" && !contractorTurn && signalsNoContractor(finalText);
        if (audienceRef.current === "contractor" && promisesDeferredFollowup(finalText)) {
          setMessages(previous => previous.map(message => message.id === assistantId ? { ...message, text: CLARA_NEXT_STEP_TEXT, status: "complete" } : message));
          void appendClaraMessage({ role: "assistant", text: CLARA_NEXT_STEP_TEXT, clientMessageId: assistantId }).catch(() => {});
          await continuePricingRef.current();
          return;
        }
        // Clara ne renvoie jamais l'utilisateur chercher : elle prend en charge.
        const guidedText = stripOpenAnnouncement(rewriteGuidance(finalText, destination));
        const shownText = noContractor ? claraCallbackText("none", lang)
          : guidedText || "Je continue ici avec vous. Décrivez-moi la situation en quelques mots.";
        // Curseur maison : dernière question propriétaire, restaurée au retour.
        if (audienceRef.current === "homeowner") {
          rememberHomeCursor({ text: shownText, options: parsed.options.length >= 2 ? parsed.options : [] });
        }
        void appendClaraMessage({
          role: "assistant",
          text: shownText,
          clientMessageId: assistantId,
          audience: requestAudience,
        }).catch(() => {});

        // « Je l'ajoute à votre dossier maison » : le dossier s'ouvre vraiment,
        // par-dessus la conversation — jamais dans un parcours entrepreneur.
        if (
          audienceRef.current === "homeowner"
          && !contractorTurn
          && mentionsDossier(shownText)
          && !dossierAutoOpened.current
        ) {
          dossierAutoOpened.current = true;
          setDossierOpen(true);
        }
        // Clara a promis d'agir sur le dossier : les confirmations génériques
        // (« C'est fait », « Un instant ») sont remplacées par l'action réelle.
        if (audienceRef.current === "homeowner" && !contractorTurn && mentionsDossier(shownText) && !dossierAddressSavedRef.current) {
          dossierPendingRef.current = true;
          setQuickReplies({ messageId: assistantId, options: [CHOOSE_ADDRESS, "Continuer sans adresse"] });
        }


        // Navigation assistée : Clara ouvre elle-même l'écran réel, dans le même
        // onglet, et ne confirme qu'après le changement de route réussi.
        if (destination && detected === "contractor_onboarding") {
          setQuickReplies(null);
          setAudience("contractor");
          trackCopilotEvent("contractor_intent_detected", { surface: "home_clara_box" });
          // Clara qualifie d'abord : l'audit n'est ouvert qu'une fois l'essentiel connu.
          const asked = await askNextQualification();
          if (!asked) await beginTextContractorTransition(text, CLARA_CONTRACTOR_ANALYSIS_NOTE);
        } else if (audienceRef.current === "contractor" && ANNOUNCES_CONTRACTOR_FORM.test(shownText)) {
          // Clara vient d'annoncer l'inscription : l'écran s'ouvre réellement.
          setQuickReplies(null);
          await runOpen("contractor_onboarding", text);
        } else if (destination) {
          setQuickReplies(null);
          await runOpen(detected, text);
        }
        await reveal.finish();
        if (mountedRef.current) {
          setMessages((prev) => prev.map((m) => m.id === assistantId ? { ...m, text: shownText, status: "complete" } : m));
          const rbqChoices = audienceRef.current === "contractor" && mentionsRbq(shownText);
          if (noContractor) { setQuickReplies(null); offerCallback("none"); }
          else if (!destination) setQuickReplies(rbqChoices
            ? { messageId: assistantId, options: CLARA_RBQ_QUICK_REPLIES }
            : parsed.options.length >= 2 ? { messageId: assistantId, options: parsed.options } : null);
        }
      } catch {
        reveal.cancel();
        if (audienceRef.current === "homeowner" && !contractorTurn) {
          // Flux interrompu, délai ou erreur : texte honnête, puis la même demande de rappel.
          const techText = claraCallbackText("tech", lang);
          setMessages((prev) => prev.some((m) => m.id === assistantId)
            ? prev.map((m) => m.id === assistantId ? { ...m, text: techText, status: "complete" } : m)
            : [...prev, { id: assistantId, role: "assistant", text: techText, status: "complete", audience: "homeowner" }]);
          void appendClaraMessage({ role: "assistant", text: techText, clientMessageId: assistantId, audience: "homeowner" }).catch(() => {});
          setQuickReplies(null);
          offerCallback("tech");
        } else {
          setMessages((prev) => prev.map((m) => m.id === assistantId
            ? { ...m, text: m.text || copy.fallback, status: "failed" }
            : m));
          setError(copy.fallback);
        }
      } finally {
        window.clearTimeout(watchdog);
        reveal.cancel();
        setBusy(false);
        setMode((current) => current === "ANALYZING" ? nextMode : current);
        focusComposer();
      }
    },
    [addFlowUserMessage, askNextQualification, contractorFlow, formIntake, beginTextContractorTransition, busy, copy.fallback, focusComposer, activeCampaign, lang, messages, runOpen, sayClara, scrollToLatest, setAudience, grantHandoff, offerCallback],
  );

  // Handoff depuis un calculateur : le clic de l'utilisateur autorise un envoi
  // dans le fil CANONIQUE, et non un brouillon silencieux. Un identifiant unique
  // évite les répétitions au remount React / réouverture du panneau.
  useEffect(() => {
    if (!grantHandoff || !hydrationComplete || busy ||
        lastGrantHandoffRef.current === grantHandoff.id ||
        (typeof navigator !== "undefined" && navigator.onLine === false)) return;
    const dedupeKey = `unpro:clara:grant-handoff:${grantHandoff.id}`;
    try {
      if (sessionStorage.getItem(dedupeKey)) {
        lastGrantHandoffRef.current = grantHandoff.id;
        return;
      }
      sessionStorage.setItem(dedupeKey, "1");
    } catch {
      // Navigateur privé : ref React évite tout de même les doublons par montage.
    }
    lastGrantHandoffRef.current = grantHandoff.id;
    // Les mesures du calculateur représentent un projet de propriétaire,
    // jamais un profil d'entrepreneur ou un dossier déjà vérifié.
    pauseActiveContractorFlow();
    setAudience("homeowner");
    setContractorFlow(false);
    setMode("PROJECT");
    void send(grantHandoff.text);
  }, [grantHandoff, hydrationComplete, busy, send, setAudience]);

  const chooseQuickReply = useCallback(
    (option: string) => {
      if (busy) return;
      trackCopilotEvent("clara_quick_reply_selected", { surface: "home_clara_box", kind: /photo/i.test(option) ? "photo" : "text" });
      if (audienceRef.current === "contractor") {
        for (const kind of ["guarantee", "buyback"] as const) {
          if (option === benefitAnswer(kind, lang === "en").label) {
            navigate(benefitUrl(kind, lang === "en"));
            return;
          }
        }
      }
      // Le raccourci ouvre le même menu que Caméra+.
      // Conserver les choix si le sélecteur est annulé; acceptDirectFiles les retire après sélection.
      if (/ajouter une photo/i.test(option)) {
        setMediaMenuOpen(true);
        return;
      }
      setQuickReplies(null);
      if (option === CHOOSE_ADDRESS || (dossierPendingRef.current && FAKE_DONE.test(option))) {
        setDossierEditAddress(true);
        setDossierOpen(true);
        return;
      }
      if (option === "Continuer sans adresse") dossierPendingRef.current = false;
      // Un choix « Ouvrir … » n'est jamais un simple message : il ouvre vraiment.
      // En parcours entrepreneur, la destination est connue même sans intention détectée.
      if (OPEN_CHOICE.test(option)) {
        const intent: ClaraWorkflowIntent | null =
          audienceRef.current === "contractor" ? "contractor_onboarding" : lastIntentRef.current;
        if (intent) {
          void runOpen(intent);
          return;
        }
      }
      if (/^autre$/i.test(option)) {
        focusComposer();
        return;
      }
      void send(option);
    },
    [busy, focusComposer, runOpen, send, navigate, lang],
  );

  const chooseIntentSuggestion = useCallback(
    async (suggestion: IntentSuggestion) => {
      if (busy) return;
      trackCopilotEvent("clara_quick_reply_selected", {
        surface: "home_clara_box",
        kind: suggestion.source,
      });

      const destination = resolveClaraDestination(suggestion.intent);
      if (!destination) {
        await send(suggestion.label);
        return;
      }

      const userMessageId = uid();
      setError(null);
      setQuickReplies(null);
      const suggestionAudience = suggestion.intent === "contractor_onboarding" ? "contractor" : "homeowner";
      setMessages((previous) => [...previous, { id: userMessageId, role: "user", text: suggestion.label, audience: suggestionAudience }]);
      const nextMode = detectSurfaceMode(suggestion.label);
      setMode(nextMode === "IDLE" ? "ANALYZING" : nextMode);
      lastIntentRef.current = suggestion.intent;
      rememberClaraReferences({
        current_intent: suggestion.intent,
        detected_role: suggestion.intent === "contractor_onboarding" ? "CONTRACTOR" : undefined,
      });
      const transition = nextWorkflowState(workflowRef.current, suggestion.intent);
      workflowRef.current = transition.state;
      rememberWorkflow(transition.state);
      logClaraWorkflowEvent("intent_detected", { intent: suggestion.intent });
      void appendClaraMessage({
        role: "user",
        text: suggestion.label,
        clientMessageId: userMessageId,
        audience: suggestionAudience,
      }).catch(() => undefined);

      if (suggestion.intent === "contractor_onboarding") {
        trackCopilotEvent("contractor_intent_detected", { surface: "home_clara_box" });
        // Les choix deviennent immédiatement des choix entrepreneur.
        setAudience("contractor");
        setMode("CONTRACTOR");
        // Clara parle d'abord et pose UNE question à la fois, dans le chat.
        setBusy(true);
        try {
          const asked = await askNextQualification();
          if (!asked) {
            await beginTextContractorTransition(suggestion.label, CLARA_CONTRACTOR_ANALYSIS_NOTE);
            return;
          }
        } finally {
          if (mountedRef.current && !contractorTransitionRef.current) setBusy(false);
          focusComposer();
        }
        return;
      }
      setBusy(true);
      try {
        await runOpen(suggestion.intent, suggestion.label);
      } finally {
        setBusy(false);
      }
    },
    [askNextQualification, beginTextContractorTransition, busy, focusComposer, runOpen, send, setAudience],
  );

  /** Choix entrepreneur : l'audit ne s'ouvre qu'après texte complet + 3 pulsations. */
  const chooseContractorSuggestion = useCallback(
    async (label: string, choice: ContractorChoice) => {
      if (busy || contractorTransitionRef.current) return;
      trackCopilotEvent("clara_quick_reply_selected", { surface: "home_clara_box", kind: `contractor_${choice}` });
      const userMessageId = uid();
      setError(null);
      setQuickReplies(null);
      setMessages((previous) => [...previous, { id: userMessageId, role: "user", text: label, audience: "contractor" }]);
      void appendClaraMessage({ role: "user", text: label, clientMessageId: userMessageId, audience: "contractor" }).catch(() => undefined);
      scrollToLatest("smooth");
      if (choice === "score") {
        await beginTextContractorTransition(label, CLARA_CONTRACTOR_SCORE_TEXT);
        return;
      }
      if (choice === "contracts") saveClaraQualification({ goals: ["Plus de contrats"] });
      setBusy(true);
      try {
        const asked = await askNextQualification();
        if (!asked) {
          await beginTextContractorTransition(label, CLARA_CONTRACTOR_ANALYSIS_NOTE);
          return;
        }
      } finally {
        if (mountedRef.current && !contractorTransitionRef.current) setBusy(false);
        focusComposer();
      }
    },
    [askNextQualification, beginTextContractorTransition, busy, focusComposer, scrollToLatest],
  );

  const submit = useCallback(async (message: PromptInputMessage) => {
    if (busy) return;
    if (!message.text.trim() && message.files.length === 0) return;
    if (!navigator.onLine) {
      setError("Connexion interrompue. Votre message reste ici.");
      focusComposer();
      return;
    }
    setComposerText("");
    if (message.files.length > 0) {
      setError(null);
      setBusy(true);
      setMode("ANALYZING");
      trackCopilotEvent("clara_upload_started", { surface: "home_clara_box", count: message.files.length });
      try {
        const files: File[] = [];
        for (const attachment of message.files) {
          const response = await fetch(attachment.url);
          const blob = await response.blob();
          const file = new File([blob], attachment.filename || "document", {
            type: attachment.mediaType || blob.type,
          });
          const prepared = file.type.startsWith("image/") ? await prepareImageForUpload(file) : { file, compressed: false };
          if (prepared.compressed) trackCopilotEvent("clara_image_compressed", { surface: "home_clara_box", path: "prompt" });
          files.push(prepared.file);
        }
        const quoteMode = mode === "QUOTE" || files.length > 1 || files.some((file) => /pdf/i.test(file.type));
        let analysisContinuation: string | null = null;
        if (quoteMode) {
          setMode("QUOTE");
          setQuoteCount(files.length);
          const { runQuoteAnalysis } = await import("@/features/quoteAnalyzer/services/quoteAnalysisClient");
          const analysis = await runQuoteAnalysis(files.slice(0, 3));
          const recommendation = analysis.payload.recommendation || "Analyse terminée. Clara peut maintenant vous expliquer les écarts importants.";
          setContextStatus(recommendation);
          analysisContinuation = recommendation;
        } else {
          const first = files[0];
          if (first) {
            setMode(
              first.type.startsWith("video/")
                ? "VIDEO"
                : first.type.startsWith("image/")
                  ? "PHOTO"
                  : "DOCUMENT",
            );
          }
          // File d'attente unique : envoi asynchrone, progression réelle, reprise possible.
          enqueueMedia(files);
        }
        const uploadId = uid();
        const firstFile = files[0];
        const defaultLabel = firstFile?.type.startsWith("image/")
          ? (lang === "fr" ? "Photo ajoutée ✓" : "Photo added ✓")
          : firstFile?.type.startsWith("video/")
            ? (lang === "fr" ? "Vidéo envoyée" : "Video sent")
            : (lang === "fr" ? "Document ajouté ✓" : "Document added ✓");
        const uploadText = message.text || defaultLabel;
        const uploadAttachments: MsgAttachment[] = files.map((file) => ({
          url: createLocalPreview(file),
          kind: file.type.startsWith("video/") ? "video" : file.type.startsWith("image/") ? "image" : "document",
          name: file.name,
        }));
        setMessages((previous) => [
          ...previous,
          { id: uploadId, role: "user", text: uploadText, attachments: uploadAttachments },
        ]);
        await appendClaraMessage({
          role: "user",
          text: uploadText,
          messageType: "attachment",
          clientMessageId: uploadId,
        }).catch(() => undefined);
        if (analysisContinuation) {
          const analysisMessageId = uid();
          setMessages((previous) => [...previous, { id: analysisMessageId, role: "assistant", text: analysisContinuation as string }]);
          await appendClaraMessage({
            role: "assistant",
            text: analysisContinuation,
            clientMessageId: analysisMessageId,
          }).catch(() => undefined);
        }
        trackCopilotEvent("clara_upload_completed", { surface: "home_clara_box", count: files.length });
        trackCopilotEvent("clara_attachment_selected", { surface: "home_clara_box", count: files.length });
      } catch {
        trackCopilotEvent("clara_upload_failed", { surface: "home_clara_box" });
        setError("Impossible d’ajouter ce fichier. Réessayer.");
      } finally {
        setBusy(false);
        focusComposer();
        keepComposerVisible();
      }
      return;
    }
    await send(message.text);
    focusComposer();
    keepComposerVisible();
  }, [busy, createLocalPreview, enqueueMedia, focusComposer, keepComposerVisible, lang, mode, send]);

  // Suggestion contextuelle de la voix : halo discret, jamais une alerte.
  const uploadingMedia = mediaItems.some((item) => item.status === "queued" || item.status === "analyzing");
  const lastAssistantText = useMemo(
    () => [...messages].reverse().find((m) => m.role === "assistant")?.text ?? null,
    [messages],
  );
  const lastUserText = useMemo(
    () => [...messages].reverse().find((m) => m.role === "user")?.text ?? null,
    [messages],
  );
  const userMessageCount = useMemo(() => messages.filter((m) => m.role === "user").length, [messages]);

  useEffect(() => {
    const recommended = (contractorFlow && userMessageCount > 0) || shouldSuggestVoice({
      lastAssistantText,
      lastUserText,
      userMessageCount,
      uploading: uploadingMedia || busy,
      voiceActive,
    });
    if (forcedContractor || !recommended || busy || voiceActive || uploadingMedia) {
      setVoiceGlow(false);
      setVoiceTip(null);
      return;
    }
    if (voiceTipShown.current || Date.now() < voiceCooldownUntil.current) { setVoiceGlow(false); setVoiceTip(null); return; }
    setVoiceGlow(true);
    trackCopilotEvent("clara_voice_suggested", { surface: "home_clara_box" });
    if (!voiceTipShown.current) {
      voiceTipShown.current = true;
      setVoiceTip(lang === "fr" ? "Vous pouvez aussi utiliser le micro. Je complète votre dossier pendant que vous parlez." : "You can also use the microphone. I’ll complete your profile as you speak.");
    }
    const timer = window.setTimeout(() => {
      setVoiceGlow(false);
      setVoiceTip(null);
      voiceCooldownUntil.current = Date.now() + 60_000;
      trackCopilotEvent("clara_voice_suggestion_dismissed", { surface: "home_clara_box" });
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, [lastAssistantText, lastUserText, userMessageCount, uploadingMedia, busy, voiceActive, lang, contractorFlow, forcedContractor]);


  useEffect(() => {
    if (busy || voiceActive || voiceTip || contractorFlow || audienceRef.current !== "homeowner" || !lastUserText) {
      setInputSuggestion(null); setMediaGlow(false); return;
    }
    const text = lastUserText.toLowerCase();
    const kind = /fissure|fuite|moisiss|infiltration|difficile.*expli|comment.*expli/.test(text) && !mediaItems.length ? "media"
      : /rénov|renov|cuisine|salle de bain|décor|decor|agrandir/.test(text) ? "design" : null;
    if (!kind || inputSuggestionsShown.current.has(kind)) return;
    inputSuggestionsShown.current.add(kind);
    setInputSuggestion(kind); setMediaGlow(kind === "media");
    const timer = window.setTimeout(() => setMediaGlow(false), 6000);
    return () => window.clearTimeout(timer);
  }, [lastUserText, busy, voiceActive, voiceTip, contractorFlow, mediaItems.length]);

  const startVoice = async () => {
    // Un changement de canal fige la révélation en cours au lieu de la rejouer.
    activeTypingIdRef.current = null;
    setClaraTyping(false);
    useAlexStore.getState().markUserEngaged();
    try {
      await startOrResumeClaraSession({ language: lang, entrypoint: "home_clara_box" });
    } catch {
      setError("Clara reste disponible ici. Réessayer le micro dans un instant.");
      return;
    }
    // MODE, pas session : la conversation canonique reste exactement la même.
    setMode("LISTENING");
    setVoiceActive(true);
    setVoiceGlow(false);
    setVoiceTip(null);
    voiceCooldownUntil.current = Date.now() + 60_000;
    trackCopilotEvent("clara_input_mode_changed", { surface: "home_clara_box", mode: "voice" });
    trackCopilotEvent("clara_voice_started", { surface: "home_clara_box" });
    const voiceStore = useAlexVoiceLockedStore.getState();
    if (voiceStore.isOverlayOpen && (voiceStore.machineState === "paused" || voiceStore.machineState === "completed")) {
      voiceStore.resumeVoiceSession("user_resume_from_composer");
      return;
    }
    openAlex("home_hero", "user_tapped_orb", "floating");
  };

  const handleComposerChange = useCallback((value: string) => {
    setComposerText(value);
    if (voiceActive) {
      activeTypingIdRef.current = null;
      setClaraTyping(false);
      window.dispatchEvent(new CustomEvent(CLARA_VOICE_TEXT_INPUT_EVENT));
      setVoiceActive(false);
      setMode((current) => current === "LISTENING" ? "IDLE" : current);
      trackCopilotEvent("clara_input_mode_changed", { surface: "home_clara_box", mode: "text" });
    }
    keepComposerVisible();
  }, [keepComposerVisible, voiceActive]);

  const handleComposerFocus = useCallback(() => {
    composerEngagedRef.current = true;
    setComposerFocused(true);
    setComposerEverFocused(true);
    if (voiceActive) {
      activeTypingIdRef.current = null;
      setClaraTyping(false);
      window.dispatchEvent(new CustomEvent(CLARA_VOICE_TEXT_INPUT_EVENT));
      setVoiceActive(false);
      setMode((current) => current === "LISTENING" ? "IDLE" : current);
      trackCopilotEvent("clara_input_mode_changed", { surface: "home_clara_box", mode: "text" });
    }
    window.setTimeout(keepComposerVisible, 180);
  }, [keepComposerVisible, voiceActive]);

  const showIntentSuggestions = audience === "homeowner"
    && !isConversationActive
    && !composerFocused
    && composerText.trim().length === 0;
  // No premature property/signup upsell: the existing CTA only follows a real
  // homeowner request or Clara invitation in this exact conversation.
  const showPropertyRegistration = audience === "homeowner"
    && !busy
    && !showIntentSuggestions
    && shouldOfferHomeownerRegistration(messages);

  // Capture directe (appareil photo, caméra, galerie) : le fichier entre
  // immédiatement dans la file d'attente, sans passer par un aperçu factice.
  const acceptDirectFiles = useCallback(
    (list: FileList | null) => {
      const files = list ? Array.from(list) : [];
      if (files.length === 0) return;
      const first = files[0];
      setError(null);
      setQuickReplies(null);
      trackCopilotEvent("clara_attachment_selected", { surface: "home_clara_box", count: files.length });
      trackCopilotEvent("clara_input_mode_changed", { surface: "home_clara_box", mode: first.type.startsWith("video/") ? "video" : first.type.startsWith("image/") ? "photo" : "document" });
      trackCopilotEvent("clara_upload_started", { surface: "home_clara_box", count: files.length });
      setMode(first.type.startsWith("video/") ? "VIDEO" : first.type.startsWith("image/") ? "PHOTO" : "DOCUMENT");
      enqueueMedia(files);

      const messageId = uid();
      const label = first.type.startsWith("video/") ? "Vidéo ajoutée ✓" : first.type.startsWith("image/") ? "Photo ajoutée ✓" : "Document ajouté ✓";
      const attachments: MsgAttachment[] = files.map((file) => ({
        url: createLocalPreview(file),
        kind: file.type.startsWith("video/") ? "video" : file.type.startsWith("image/") ? "image" : "document",
        name: file.name,
      }));
      setMessages((previous) => [...previous, { id: messageId, role: "user", text: label, attachments }]);
      void appendClaraMessage({
        role: "user",
        text: label,
        messageType: "attachment",
        clientMessageId: messageId,
      }).catch(() => {});

      // Une pièce réellement transmise entre au Dossier maison, sans analyse
      // présumée : ce qui est confirmé, c'est la réception du fichier.
      for (const file of files) {
        rememberInDossier({
          category: "document",
          label: file.name || label,
          entryKey: `${file.name || label}-${file.size}`,
          detail: file.type.startsWith("video/")
            ? "Vidéo transmise par le propriétaire."
            : file.type.startsWith("image/")
              ? "Photo transmise par le propriétaire."
              : "Document transmis par le propriétaire.",
          provenance: "declared",
        });
      }
    },
    [createLocalPreview, enqueueMedia],
  );

  const composerPlaceholder = voiceActive
    ? copy.listening
    : audience === "contractor"
      ? (lang === "fr" ? "Parlez-moi de votre entreprise…" : "Tell me about your business…")
      : conversationStarted ? copy.placeholderActive : copy.placeholder;

  const lastMessage = messages[messages.length - 1];
  const restoredOptions = lastMessage?.role === "assistant" ? extractQuickReplies(lastMessage.text).options : [];
  const visibleQuickReplies = quickReplies ?? (activeCampaign && audience === "homeowner" && messages.length === 0
    ? { messageId: "campaign-opening", options: [...activeCampaign.choices] } : lastMessage && restoredOptions.length >= 2
    ? { messageId: lastMessage.id, options: restoredOptions } : null);

  return (
    <section
      ref={rootRef}
      className={`home-clara-shell mx-auto w-full text-left${openingPage ? " is-opening-page" : ""}${contextVisible ? " has-context" : ""}${isConversationActive ? " is-conversation-active" : ""}`}
      aria-label="Conversation avec Clara"
    >
      <div className={`home-clara-main home-clara-glass relative overflow-hidden border border-border${showIntentSuggestions ? " has-intent-suggestions" : ""}`}>
        <div className="home-clara-command-row" data-chat-row="commands">
          <div className={`home-clara-presence${busy ? " is-active" : ""}`} data-state={busy ? "working" : "idle"}>
            <span aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
            <strong>{heading ?? (surface === "home" ? (lang === "fr" ? "Discutez avec Clara" : "Chat with Clara") : "Clara")}</strong>
            <small>{busy ? copy.working : voiceActive ? (lang === "fr" ? "Mode vocal" : "Voice mode") : (lang === "fr" ? "Disponible" : "Available")}</small>
          </div>
          <div className="home-clara-command-actions" aria-label="Commandes de conversation">
            {audience === "contractor" && (
              <Button type="button" variant="ghost" size="icon" aria-label="Trouver mon professionnel" title="Trouver mon professionnel"
                onClick={switchToHomeowner}>
                <Home aria-hidden="true" />
              </Button>
            )}
            <DropdownMenu open={historyOpen} onOpenChange={(next) => { setHistoryOpen(next); if (next) void openHistory(); }}>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" className="home-clara-history-open" title="Conversations" aria-label="Voir mes conversations">
                  <History aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} collisionPadding={12} className="home-clara-history">
                <DropdownMenuLabel>Mes conversations</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {historyLoading && <p className="home-clara-history-empty">Chargement…</p>}
                {historyError && <p className="home-clara-history-empty" role="alert">{historyError}</p>}
                {!historyLoading && !historyError && historyItems.length === 0 && <p className="home-clara-history-empty">Aucune conversation précédente.</p>}
                {historyItems.map((entry) => (
                  <DropdownMenuItem key={entry.session_id} onSelect={() => void resumeConversation(entry)} data-current={entry.current ? "true" : undefined}>
                    <span>{entry.title || "Conversation sans message"}</span>
                    {entry.current && <em>En cours</em>}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" className="home-clara-more" title="Plus d’actions" aria-label="Plus d’actions">
                  <EllipsisVertical aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} collisionPadding={12} className="home-clara-actions-menu">
                {audience === "homeowner" ? (
                  <DropdownMenuItem onSelect={() => setDossierOpen(true)} className="home-clara-dossier-open min-h-11 gap-2">
                    <Home aria-hidden="true" /> Ma propriété
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => setSwitchConfirm(true)} className="home-clara-switch-path min-h-11 gap-2" data-testid="clara-switch-path">
                    <Home aria-hidden="true" /> Changer de parcours
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={handleResetClick} className="home-clara-reset min-h-11 gap-2" aria-label={copy.reset}>
                  <SquarePen aria-hidden="true" /> {copy.reset}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div id="home-clara-voice-slot" className="home-clara-voice-slot" aria-live="polite" />
        </div>
        <DossierMaisonSheet
          open={dossierOpen && canRunClaraAction(audience, "open_dossier_maison")}
          onOpenChange={(next) => { setDossierOpen(next); if (!next) setDossierEditAddress(false); }}
          editAddress={dossierEditAddress}
          onAddressSaved={(entry) => {
            dossierAddressSavedRef.current = true;
            dossierPendingRef.current = false;
            setDossierOpen(false);
            setDossierEditAddress(false);
            trackCopilotEvent("clara_property_address_saved", { surface: "home_clara_box", provenance: entry.provenance });
            // Une sauvegarde de dossier n'est jamais une réponse à la qualification entrepreneur.
            const note = `L'adresse de ma propriété est ${entry.label}${entry.provenance === "pending" ? " (à confirmer)" : ""}.`;
            if (audienceRef.current === "contractor") {
              addFlowUserMessage(note);
              void sayClara("L'adresse reste dans votre dossier maison, séparée des territoires de votre entreprise. Dans quelles villes souhaitez-vous travailler?");
            } else void send(note);
          }}
        />
        <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
          <AlertDialogContent className="home-clara-reset-confirm">
            <AlertDialogHeader>
              <AlertDialogTitle>{copy.reset}</AlertDialogTitle>
              <AlertDialogDescription>{copy.resetConfirm}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{copy.resetNo}</AlertDialogCancel>
              <AlertDialogAction onClick={() => void startFreshConversation()}>{copy.resetYes}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Conversation className="home-clara-conversation min-h-0" initial={messages.length > 0 ? "instant" : false} resize="instant">
          {messages.length > 0 && <ConversationViewportFollow />}
          {/* Les messages commencent en haut, juste sous la barre d'outils :
              aucune zone vide artificielle avant le premier échange. */}
          <ConversationContent className="flex flex-col justify-start gap-3 px-5 py-3 sm:px-6">
            {messages.length === 0 && !formIntake && (
              <Message from="assistant">
                <MessageContent className="home-clara-message leading-relaxed">
                  <MessageResponse>{activeCampaign && audience === "homeowner" ? activeCampaign.greeting : audience === "contractor"
                    ? (contractorOpening ?? (lang === "fr" ? "Bonjour ! Quels types de contrats souhaitez-vous obtenir ?" : "Hello! What kind of projects would you like to take on?"))
                    : (lang === "fr" ? "Bonjour ! Que voulez-vous améliorer, rénover ou réparer ?" : "Hello! What would you like to improve, renovate or repair?")}</MessageResponse>
                </MessageContent>
              </Message>
            )}
            {messages.map((message) => (
              <Message from={message.role} key={message.id}>
                <MessageContent
                  data-role={message.role}
                  data-streaming={message.status === "streaming" ? "true" : "false"}
                  data-message-status={message.status ?? "complete"}
                  className="home-clara-message home-clara-message leading-relaxed group-[.is-user]:bg-primary-strong group-[.is-user]:text-primary-foreground"
                >
                  {message.attachments && message.attachments.length > 0 && (
                    <ul className="home-clara-attachments" aria-label="Pièces jointes">
                      {message.attachments.map((attachment) => (
                        <li key={attachment.url} data-kind={attachment.kind}>
                          {attachment.kind === "image" ? (
                           <img src={attachment.url} alt="Photo ajoutée" />
                          ) : attachment.kind === "video" ? (
                            <video src={attachment.url} muted playsInline preload="metadata" aria-label={attachment.name} />
                          ) : (
                             <span><FileText className="h-4 w-4" aria-hidden="true" /> {attachment.name || "Document ajouté"}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <MessageResponse>{message.role === "assistant" ? extractQuickReplies(message.text).text : message.text}</MessageResponse>
                  {message.action && (
                    <div className="home-clara-quick" role="group" aria-label="Action proposée">
                      <button type="button" onClick={() => void runOpen(message.action!.intent as ClaraWorkflowIntent)}>
                        {message.action.label}
                      </button>
                    </div>
                  )}
                </MessageContent>
              </Message>
            ))}
            {visibleQuickReplies && !busy && (
              <div className="home-clara-quick" role="group" aria-label="Réponses rapides">
                {filterSuggestionsForRole(audience, visibleQuickReplies.options).map((option, index) => (
                  <button
                    key={`${visibleQuickReplies.messageId}:${option}`}
                    type="button"
                    disabled={busy}
                    data-stagger="true"
                    style={{ "--chip-index": index } as CSSProperties}
                    // Garde le clavier ouvert si l'utilisateur écrivait : aucun blur.
                    onPointerDown={(event) => { if (composerEngagedRef.current) event.preventDefault(); }}
                    onClick={() => chooseQuickReply(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
            {callback && audience === "homeowner" && !busy && !claraTyping && (
              <ClaraCallbackCard
                lang={lang}
                describe={() => buildCallbackDescription(callback, messagesRef.current.filter((m) => m.role === "user" && m.audience !== "contractor").map((m) => m.text))}
                onSaved={() => { offerCallback(null); void sayClara(claraCallbackSavedText(lang)); }}
              />
            )}
            {nextStepRetry && <button type="button" className="home-clara-card-primary" onClick={() => void continuePricingRef.current()}>Reprendre ma proposition</button>}
            {contractorFlow && audience === "contractor" && !formIntake && (
              <ClaraContractorFlow
                ref={contractorFlowRef}
                say={(text) => sayClara(text)}
                addUser={addFlowUserMessage}
                onBusy={setBusy}
                opening={contractorOpening}
              />
            )}
            {!contractorFlow && !formIntake && audience === "contractor" && !quickReplies && !busy && !transitionPause && !qualificationStepRef.current && (
              <div className="home-clara-quick" role="group" aria-label="Choix entrepreneur" data-audience="contractor">
                {contractorSuggestionsWithScore(
                  resolveContractorJourneyState({ hasProfile: !!ownContractor, publicStatus: (ownContractor as { public_status?: string | null } | null)?.public_status ?? null, flowStarted: hasActiveContractorFlow() }),
                  (() => { try { return !!window.sessionStorage.getItem("unpro_audit_ia_result"); } catch { return false; } })(),
                ).map((option) => (
                  <button key={option.label} type="button" onClick={() => { if ("route" in option) navigate(option.route); else void chooseContractorSuggestion(option.label, option.choice); }}>
                    {option.label}
                  </button>
                ))}
              </div>
            )}
            {audience === "contractor" && switchConfirm && !busy && !transitionPause && (
              <div className="home-clara-quick" role="group" aria-label="Confirmer le changement de parcours">
                <button
                  type="button"
                  data-testid="clara-confirm-switch-homeowner"
                  onClick={() => {
                    // Changement volontaire et confirmé : le parcours entrepreneur est suspendu (jamais effacé).
                    switchToHomeowner();
                    trackCopilotEvent("clara_input_mode_changed", { surface: "home_clara_box", mode: "text", intent: "homeowner" });
                  }}
                >
                  Oui, passer au parcours propriétaire
                </button>
                <button type="button" onClick={() => setSwitchConfirm(false)}>Rester entrepreneur</button>
              </div>
            )}
            {transitionPause ? (
              <div className="home-clara-transition-pause" data-pulses={TRANSITION_PULSES} role="status" aria-label="Clara prépare la prochaine étape">
                <span>Clara</span><i /><i /><i />
              </div>
            ) : claraBreathing ? (
              <p className="home-clara-working" role="status">Clara écrit…</p>
            ) : busy && !claraTyping ? <p className="home-clara-working" role="status">{copy.working}</p> : null}

            {error && <p role="alert" className="home-clara-error">{error}</p>}
            {!online && <p role="status" className="home-clara-offline">Connexion interrompue. Votre message reste ici.</p>}
        {showIntentSuggestions && (
         <div className="home-clara-examples" aria-label="Intentions suggérées" data-suggestion-source={intentSuggestions[0]?.source ?? "default"}>
           {intentSuggestions.map((suggestion, index) => (
             <button
               key={`${suggestion.source}-${suggestion.label}`}
               type="button"
               disabled={busy}
               onClick={() => void chooseIntentSuggestion(suggestion)}
             >
               <span className="home-clara-example-number" aria-hidden="true">0{index + 1}</span>
               <span className="home-clara-example-label" style={{ animationDelay: `${index * 120}ms` }}>{suggestion.label}</span>
               <span className="home-clara-example-arrow" aria-hidden="true">↗</span>
             </button>
           ))}
        </div>
      )}
            <div ref={bottomAnchorRef} className="home-clara-bottom-anchor" aria-hidden="true" />
          </ConversationContent>
          <ConversationScrollButton title="Revenir au dernier message" className="home-clara-scroll-latest" />
        </Conversation>

      {showPropertyRegistration && <RegisterPropertyCTA lang={lang} />}
      <div className={`home-clara-input-row${showIntentSuggestions && mediaItems.length === 0 && !voiceActive ? " is-initial-empty" : ""}`} data-chat-row="composer">
      {mediaItems.length > 0 && (
        <ul className="home-clara-media" aria-label="Fichiers en cours">
          {mediaItems.map((item) => (
            <li key={item.id} className="home-clara-media-item" data-status={item.status}>
              {item.previewUrl && item.kind !== "document" ? (
                item.kind === "video"
                  ? <video src={item.previewUrl} muted playsInline preload="metadata" aria-hidden="true" />
                  : <img src={item.previewUrl} alt="" />
              ) : (
                <span className="home-clara-media-icon" aria-hidden="true"><FileText className="h-4 w-4" /></span>
              )}
              <div className="home-clara-media-body">
                 <p>{item.kind === "photo" ? "Photo ajoutée" : item.kind === "video" ? "Vidéo ajoutée" : (item.name || "Document ajouté")}</p>
                <span aria-live="polite">
                  {item.status === "uploading" && `Envoi ${Math.round(item.progress * 100)} %`}
                  {item.status === "analyzing" && "Analyse en cours…"}
                  {item.status === "queued" && "En attente"}
                   {item.status === "done" && "Ajouté ✓"}
                   {item.status === "failed" && (item.error || "Impossible d’ajouter ce fichier.")}
                </span>
                {(item.status === "uploading" || item.status === "analyzing") && (
                  <progress max={100} value={Math.round(item.progress * 100)} />
                )}
              </div>
              {item.status === "failed" && (
                <button type="button" onClick={() => retryMedia(item.id)} aria-label="Réessayer ce fichier">
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button type="button" onClick={() => removeMedia(item.id)} aria-label="Retirer ce fichier">
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div ref={composerRef} className="home-clara-composer">
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" aria-label={copy.camera} onChange={(event) => { acceptDirectFiles(event.currentTarget.files); event.currentTarget.value = ""; }} />
        <input ref={videoCameraRef} type="file" accept="video/*" capture="environment" className="hidden" aria-label="Prendre une vidéo" onChange={(event) => { acceptDirectFiles(event.currentTarget.files); event.currentTarget.value = ""; }} />
        <input ref={photoLibraryRef} type="file" accept="image/*" multiple className="hidden" aria-label="Choisir une photo" onChange={(event) => { acceptDirectFiles(event.currentTarget.files); event.currentTarget.value = ""; }} />
        <input ref={videoLibraryRef} type="file" accept="video/*" className="hidden" aria-label="Choisir une vidéo" onChange={(event) => { acceptDirectFiles(event.currentTarget.files); event.currentTarget.value = ""; }} />
        <input ref={docLibraryRef} type="file" accept=".pdf,.doc,.docx,image/*" multiple className="hidden" aria-label="Joindre un document" onChange={(event) => { acceptDirectFiles(event.currentTarget.files); event.currentTarget.value = ""; }} />
        {voiceTip && <div className="home-clara-input-tip" role="note"><span>{voiceTip}</span><button type="button" aria-label="Fermer la suggestion de microphone" onClick={() => { setVoiceTip(null); setVoiceGlow(false); }}><X className="h-4 w-4" /></button></div>}
        {inputSuggestion && !voiceTip && <div className="home-clara-input-tip" role="note">
          <div>
            {inputSuggestion === "media" ? <><p>Une photo ou une courte vidéo m’aiderait à mieux comprendre.</p><div className="flex gap-2 mt-2"><button type="button" onClick={() => { setInputSuggestion(null); photoLibraryRef.current?.click(); }}>Ajouter une photo</button><button type="button" onClick={() => { setInputSuggestion(null); videoLibraryRef.current?.click(); }}>Ajouter une vidéo</button></div></>
              : <><p>Aimeriez-vous voir de quoi ces rénovations auraient l’air chez vous?</p><button type="button" className="mt-2" onClick={() => { setInputSuggestion(null); void runOpen("design_generation", "Visualiser mes rénovations"); }}>Voir avec ma photo</button><p className="text-muted-foreground mt-1">Illustration du résultat possible.</p></>}
          </div>
          <button type="button" aria-label="Fermer la suggestion" onClick={() => { setInputSuggestion(null); setMediaGlow(false); }}><X className="h-4 w-4" /></button>
        </div>}
        <PromptInput
          accept="image/*,video/*,.pdf,.doc,.docx"
          multiple
          maxFiles={5}
          maxFileSize={50 * 1024 * 1024}
          onSubmit={submit}
          onError={() => setError("Impossible d’ajouter ce fichier. Choisir un autre fichier.")}
          className="home-clara-prompt"
          data-voice-listening={voiceActive ? "true" : undefined}
        >
          <PromptInputTextarea
            ref={textareaRef}
            aria-label={composerPlaceholder}
            placeholder={composerPlaceholder}
             rows={1}
             value={composerText}
             onChange={(event) => handleComposerChange(event.currentTarget.value)}
             onInput={(event) => {
               const field = event.currentTarget;
               field.style.height = "auto";
              field.style.height = `${Math.min(field.scrollHeight, 140)}px`;
              // Mobile CSS can cap the field below 140px. Compare with its
              // actual height so long drafts remain scrollable above the keyboard.
              field.style.overflowY = field.scrollHeight > field.clientHeight ? "auto" : "hidden";
               keepComposerVisible();
             }}
             onFocus={handleComposerFocus}
             onBlur={() => { composerEngagedRef.current = false; setComposerFocused(false); }}
            className="home-clara-textarea text-foreground placeholder:text-muted-foreground"
          />
          <PromptInputFooter className="home-clara-controls">
            <PromptInputTools>
              <MediaMenu
                open={mediaMenuOpen}
                setOpen={setMediaMenuOpen}
                suggested={mediaGlow}
                label={lang === "fr" ? "Caméra+ : ajouter une photo ou un document" : "Camera+: add a photo or document"}
                onTakePhoto={() => cameraRef.current?.click()}
                onChoosePhoto={() => photoLibraryRef.current?.click()}
                onTakeVideo={() => videoCameraRef.current?.click()}
                onChooseVideo={() => videoLibraryRef.current?.click()}
                onChooseDocument={() => docLibraryRef.current?.click()}
              />

              <PromptInputButton
                type="button"
                onClick={() => void startVoice()}
                title={copy.voice}
                aria-label={copy.voice}
                data-voice-suggested={voiceGlow ? "true" : undefined}
                data-voice-listening={voiceActive ? "true" : undefined}
                className="home-clara-tool home-clara-mic rounded-full text-muted-foreground hover:text-foreground"
              >
                <Mic className="h-5 w-5" />
              </PromptInputButton>

            </PromptInputTools>
            <ClaraSubmitButton busy={busy} hasText={composerText.trim().length > 0} label={copy.send} />
          </PromptInputFooter>
        </PromptInput>
      </div>
      </div>

      </div>
      {contextVisible && (
        <motion.div className="home-context-slot" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }}>
          <Suspense fallback={<div className="home-clara-context"><Shimmer>Préparation…</Shimmer></div>}>
            <ClaraContextPanel mode={mode} quoteCount={quoteCount} statusText={contextStatus} />
          </Suspense>
        </motion.div>
      )}
    </section>
  );
}

function ClaraSubmitButton({ busy, hasText, label }: { busy: boolean; hasText: boolean; label: string }) {
  const attachments = usePromptInputAttachments();
  const canSubmit = hasText || attachments.files.length > 0;
  return (
    <PromptInputSubmit
      status={busy ? "submitted" : "ready"}
      disabled={busy || !canSubmit}
      aria-label={label}
      data-cta-canonical="home_alex"
      className="home-clara-submit rounded-full bg-primary text-primary-foreground shadow-glow hover:bg-primary-strong"
    >
      <ArrowUp className="h-5 w-5" />
    </PromptInputSubmit>
  );
}

interface MediaMenuProps {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  suggested?: boolean;
  label: string;
  onTakePhoto: () => void;
  onChoosePhoto: () => void;
  onTakeVideo: () => void;
  onChooseVideo: () => void;
  onChooseDocument: () => void;
}

/**
 * Menu média tactile : panneau interne au composer (pas de portal ni de
 * positionnement automatique). Le menu Radix précédent s'ouvrait hors de
 * l'écran sur Android (mesure d'ancre faussée par le viewport clavier), ce
 * qui rendait le bouton « + » apparemment mort. Ici le panneau est ancré
 * directement au-dessus du bouton et chaque choix ouvre son sélecteur natif
 * dans le même geste utilisateur.
 */
function MediaMenu({ open, setOpen, suggested, label, onTakePhoto, onChoosePhoto, onTakeVideo, onChooseVideo, onChooseDocument }: MediaMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen]);

  const items: Array<{ key: string; icon: typeof Camera; text: string; run: () => void }> = [
    { key: "cp", icon: ImageIcon, text: "Ajouter une photo", run: onChoosePhoto },
    { key: "tp", icon: Camera, text: "Prendre une photo", run: onTakePhoto },
    { key: "doc", icon: FileText, text: "Joindre un document", run: onChooseDocument },
    { key: "cv", icon: Video, text: "Ajouter une vidéo", run: onChooseVideo },
    { key: "tv", icon: Video, text: "Prendre une vidéo", run: onTakeVideo },
    { key: "quote", icon: FileText, text: "Téléverser les soumissions", run: onChooseDocument },
    { key: "plan", icon: FileText, text: "Importer un plan", run: onChooseDocument },
  ];

  return (
    <div ref={rootRef} className="relative">
      <PromptInputButton
        type="button"
        data-media-suggested={suggested ? "true" : undefined}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        // Keep textarea focus: a blur here closes the Android keyboard,
        // resizes visualViewport and makes the composer/menu jump.
        onPointerDown={(event) => event.preventDefault()}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((value) => !value)}
        className="home-clara-tool rounded-full text-muted-foreground hover:text-foreground"
      >
        <CameraPlusIcon className="h-5 w-5" />
      </PromptInputButton>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className="home-clara-media-menu absolute bottom-[calc(100%+8px)] left-0 z-[60] w-56 rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {items.map(({ key, icon: Icon, text, run }) => (
            <button
              key={key}
              type="button"
              role="menuitem"
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              className="flex min-h-11 w-full touch-manipulation items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus:outline-none"
              onClick={() => {
                setOpen(false);
                run();
              }}
            >
              <Icon className="h-4 w-4" aria-hidden="true" /> {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
