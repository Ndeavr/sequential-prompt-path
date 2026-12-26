import LeadBatch from "./LeadBatch";
import { FileUp } from "lucide-react";
import ReferralVoice, { matchChoice, spokenContact } from "./ReferralVoice";
import { useSearchParams } from "react-router-dom";
import { useBenefits, benefitCall } from "@/lib/referralBenefits";
import {
  BenefitCase,
  nameFor,
  sources,
} from "@/components/entrepreneur/BenefitCase";
import { ShareConsent, Progress } from "./ReferralProgress";
import { historyRows, type RecordView } from "@/lib/reciprocal";
import { suggest } from "@/lib/expectedChoices";
import { Sparkles } from "lucide-react";
import "./leadGuide.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import ContractorLayout from "@/layouts/ContractorLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/ui/LanguageToggle";
import {
  EMPTY_LEAD_REFERRAL,
  TRANSFER_REASONS,
  submitLeadReferral,
  validateLeadReferral,
  type LeadReferralForm,
} from "@/lib/leadReferral";

const DRAFT_KEY = "unpro_lead_referral_draft";
type Row = {
  reference: string;
  service_requested: string;
  city_or_postal: string;
  status: string;
  credit_status: string;
  created_at: string;
};

const T = {
  fr: {
    title: "Transmettre un lead",
    intro:
      "Vous ne pouvez pas prendre ce projet? Clara cherche un autre entrepreneur avec l’accord du propriétaire.",
    credit:
      "Un contrat signé et vérifié peut donner droit à un crédit UNPRO sans valeur en argent.",
    name: "Nom du client",
    phone: "Téléphone",
    email: "Courriel",
    contactHint: "Téléphone ou courriel au choix.",
    city: "Ville ou code postal",
    address: "Adresse exacte (facultatif)",
    service: "Service recherché",
    desc: "Description du projet",
    timeline: "Échéancier (facultatif)",
    reason: "Raison du transfert",
    other: "Précisez la raison",
    reasons: {
      out_of_territory: "Hors territoire",
      out_of_specialty: "Hors spécialité",
      no_availability: "Pas de disponibilité",
      other: "Autre",
    },
    attest:
      "Le propriétaire m’autorise à transmettre ses coordonnées et son projet à UNPRO.",
    attestNote:
      "Partagez le lien pour que le propriétaire confirme son accord et crée son profil gratuit sur UNPRO.",
    agreeDate: "Date de l’accord (facultatif)",
    agreeMode: "Mode de l’accord (facultatif)",
    modes: {
      "": "—",
      verbal: "En personne",
      phone: "Téléphone",
      written: "Écrit",
      email: "Courriel",
      other: "Autre",
    },
    submit: "Transmettre à UNPRO",
    sending: "Envoi…",
    fix: "Vérifiez les champs indiqués.",
    ok: "Demande reçue",
    dup: "Cette demande avait déjà été transmise",
    ref: "Référence",
    again: "Transmettre un autre lead",
    fail: "La demande n’a pas été enregistrée. Vos réponses sont conservées; réessayez.",
    noProfile: "Aucune fiche entrepreneur n’est liée à ce compte.",
    history: "Mes leads transmis",
    empty: "Aucun lead transmis pour le moment.",
    loading: "Chargement…",
    loadErr: "Historique indisponible.",
    retry: "Réessayer",
    status: {
      received: "Reçue",
      in_review: "En évaluation",
      accepted: "Acceptée",
      refused: "Refusée",
    },
    creditS: {
      to_evaluate: "Crédit : à évaluer",
      granted: "Crédit : accordé",
      not_granted: "Crédit : non accordé",
    },
    back: "Retour à mon espace",
  },
  en: {
    title: "Refer a lead",
    intro:
      "Can’t take this job? With the homeowner’s consent, Clara looks for another contractor.",
    credit:
      "A verified signed contract may earn you a UNPRO credit with no cash value.",
    name: "Client name",
    phone: "Phone",
    email: "Email",
    contactHint: "Enter a phone number or an email address.",
    city: "City or postal code",
    address: "Exact address (optional)",
    service: "Service needed",
    desc: "Project description",
    timeline: "Timeline (optional)",
    reason: "Reason for transfer",
    other: "Specify the reason",
    reasons: {
      out_of_territory: "Outside territory",
      out_of_specialty: "Outside specialty",
      no_availability: "No availability",
      other: "Other",
    },
    attest:
      "The homeowner authorized me to share their contact details and project with UNPRO.",
    attestNote:
      "Share the link so the homeowner can confirm consent and create a free UNPRO profile.",
    agreeDate: "Date of agreement (optional)",
    agreeMode: "How agreement was given (optional)",
    modes: {
      "": "—",
      verbal: "In person",
      phone: "Phone",
      written: "Written",
      email: "Email",
      other: "Other",
    },
    submit: "Send to UNPRO",
    sending: "Sending…",
    fix: "Check the highlighted fields.",
    ok: "Request received",
    dup: "This request was already sent",
    ref: "Reference",
    again: "Send another lead",
    fail: "The request was not saved. Your answers are kept; try again.",
    noProfile: "No contractor profile is linked to this account.",
    history: "My sent leads",
    empty: "No leads sent yet.",
    loading: "Loading…",
    loadErr: "History unavailable.",
    retry: "Retry",
    status: {
      received: "Received",
      in_review: "In review",
      accepted: "Accepted",
      refused: "Refused",
    },
    creditS: {
      to_evaluate: "Credit: to be assessed",
      granted: "Credit: granted",
      not_granted: "Credit: not granted",
    },
    back: "Back to my dashboard",
  },
} as const;

const newKey = () =>
  (
    crypto.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
  ).replace(/[^A-Za-z0-9-]/g, "");

export default function PageRecyclerUnLead() {
  const { lang, setLang } = useLanguage();
  const L = lang === "en" ? "en" : "fr";
  const t = T[L];
  const en = L === "en";
  const [params, setParams] = useSearchParams();
  const requested = params.get("programme");
  const requestedLanguage = params.get("lang");
  useEffect(() => {
    if (
      (requestedLanguage === "en" || requestedLanguage === "fr") &&
      lang !== requestedLanguage
    )
      setLang(requestedLanguage);
  }, [requestedLanguage, lang, setLang]);
  const program =
    requested === "guarantee" || requested === "buyback"
      ? requested
      : undefined;
  const benefits = useBenefits();
  const buy = program === "buyback";
  const [source, setSource] = useState("");
  const [claimFailed, setClaimFailed] = useState(false);
  const eligible = benefits.data?.eligible === true && !benefits.isError;
  const activeProgram = program && eligible;
  const hasClaim = (ref: string) =>
    benefits.data?.claims.some((c) => c.reference === ref);

  const [form, setForm] = useState<LeadReferralForm>(() => {
    try {
      return {
        ...EMPTY_LEAD_REFERRAL,
        ...JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "{}"),
        attestation: false,
      };
    } catch {
      return EMPTY_LEAD_REFERRAL;
    }
  });

  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<{
    reference: string;
    duplicate?: boolean;
  } | null>(null);
  const benefitPanel = (ref: string) =>
    benefits.data &&
    !benefits.isError && (
      <BenefitCase
        key={ref + program}
        reference={ref}
        en={en}
        overview={benefits.data}
        program={done?.reference === ref ? program : undefined}
        refresh={() => void benefits.refetch()}
      />
    );
  const keyRef = useRef(newKey());
  const [rows, setRows] = useState<Row[] | null>(null);
  const [network, setNetwork] = useState<RecordView[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);

  useEffect(() => {
    // Brouillon limité à cet onglet (sessionStorage) : reprise après connexion, jamais l’attestation.
    const { attestation: _a, ...draft } = form;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* indisponible */
    }
  }, [form]);

  const load = useCallback(async () => {
    setLoadErr(false);
    setRows(null);
    void historyRows()
      .then(setNetwork)
      .catch(() => setNetwork(null));
    const { data, error } = await supabase
      .from("contractor_lead_referrals")
      .select(
        "reference, service_requested, city_or_postal, status, credit_status, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) setLoadErr(true);
    else setRows((data ?? []) as Row[]);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const set = (patch: Partial<LeadReferralForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setFailure(null);
  };

  const submit = async () => {
    if (sending || (program && !eligible)) return;
    const entry: LeadReferralForm = {
      ...form,
      ...(email ? { client_phone: "" } : { client_email: "" }),
      ...(buy || !extras
        ? {
            address: "",
            timeline: "",
            declared_agreement_date: "",
            declared_agreement_mode: "",
          }
        : {}),
      ...(buy
        ? {
            transfer_reason: "other" as const,
            transfer_reason_other: en ? "External referral" : "Projet externe",
          }
        : form.transfer_reason !== "other"
          ? { transfer_reason_other: "" }
          : {}),
    };
    const errors = validateLeadReferral(entry);
    if (errors.length || (buy && !source)) {
      const first =
        errors[0]?.startsWith("client_") && errors[0] !== "client_name"
          ? "contact"
          : errors[0];
      go(Math.max(0, steps.indexOf(first)));
      mark(true);
      return;
    }
    setSending(true);
    setFailure(null);
    const r = await submitLeadReferral(entry, keyRef.current, L);
    if (r.ok === false) {
      setSending(false);
      setFailure(r.error === "no_contractor_profile" ? t.noProfile : t.fail);
      return;
    }
    setClaimFailed(false);
    if (buy && !hasClaim(r.reference)) {
      try {
        await benefitCall("request", r.reference, {
          kind: "buyback",
          platform: source,
        });
      } catch {
        setClaimFailed(true);
      }
      await benefits.refetch();
    }
    setSending(false);
    setSource("");
    setDone({ reference: r.reference, duplicate: r.duplicate });
    setForm(EMPTY_LEAD_REFERRAL);
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* */
    }
    keyRef.current = newKey();
    void load();
  };

  const [muted, mute] = useState(false);
  const [history, showHistory] = useState(false);
  const [position, move] = useState(0);
  const [email, setEmail] = useState(
    Boolean(form.client_email && !form.client_phone),
  );
  const [extras, showExtras] = useState(
    Boolean(
      form.address ||
      form.timeline ||
      form.declared_agreement_date ||
      form.declared_agreement_mode,
    ),
  );
  const [invalid, mark] = useState(false);
  const contact = email ? "client_email" : "client_phone";
  const steps = [
    ...(buy ? ["source"] : []),
    "client_name",
    "contact",
    "city_or_postal",
    "service_requested",
    "project_description",
    ...(!buy
      ? [
          "transfer_reason",
          ...(form.transfer_reason === "other"
            ? ["transfer_reason_other"]
            : []),
          "details",
          ...(extras
            ? [
                "address",
                "timeline",
                "declared_agreement_mode",
                "declared_agreement_date",
              ]
            : []),
        ]
      : []),
    "attestation",
  ];
  const step = steps[position] ?? steps[0];
  const final = step === "attestation";
  // Additional questions subdivide the current step so the bar never moves backwards.
  const units = buy ? 7 : 8;
  const progress = buy
    ? position + 1
    : step === "transfer_reason_other"
      ? 6.5
      : step === "details"
        ? 7
        : final
          ? 8
          : position > 6
            ? 7 + (position - steps.indexOf("details")) / 5
            : position + 1;
  const questions: Record<string, [string, string]> = {
    source: ["D’où vient ce lead?", "Where did this lead come from?"],
    client_name: [
      "Comment s’appelle le propriétaire?",
      "What’s the homeowner’s name?",
    ],
    contact: [
      "Comment puis-je joindre le propriétaire?",
      "How can I reach the homeowner?",
    ],
    city_or_postal: ["Où se trouve le projet?", "Where is the project?"],
    service_requested: ["Quel service faut-il?", "What service is needed?"],
    project_description: [
      "Quels travaux faut-il faire?",
      "What work needs to be done?",
    ],
    transfer_reason: [
      "Pourquoi souhaitez-vous passer le relais?",
      "Why are you referring this project?",
    ],
    transfer_reason_other: [
      "Pouvez-vous préciser la raison?",
      "Can you tell me why?",
    ],
    details: [
      "Voulez-vous ajouter des précisions?",
      "Would you like to add details?",
    ],
    address: ["Quelle est l’adresse du projet?", "What’s the project address?"],
    timeline: ["Quand faut-il faire les travaux?", "When should work begin?"],
    declared_agreement_mode: [
      "Comment avez-vous obtenu l’accord?",
      "How did the homeowner agree?",
    ],
    declared_agreement_date: [
      "Quand avez-vous reçu l’accord?",
      "When did the homeowner agree?",
    ],
    attestation: [
      "Puis-je transmettre ce projet à UNPRO?",
      "May I send this project to UNPRO?",
    ],
  };
  const [batch, setBatch] = useState(false);
  const wizard = !batch && !history && !done && (!program || activeProgram);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!wizard) return;
    const view = window.visualViewport;
    const layout = () => {
      const el = frame.current;
      if (!el) return;
      el.style.height = (view?.height || window.innerHeight) + "px";
      el.style.top = (view?.offsetTop || 0) + "px";
    };
    layout();
    view?.addEventListener("resize", layout);
    view?.addEventListener("scroll", layout);
    window.addEventListener("resize", layout);
    return () => {
      view?.removeEventListener("resize", layout);
      view?.removeEventListener("scroll", layout);
      window.removeEventListener("resize", layout);
    };
  }, [wizard]);
  function go(n: number) {
    mark(false);
    setFailure(null);
    move(n);
    (document.activeElement as HTMLElement | null)?.blur?.();
  }
  function patch(data: Partial<LeadReferralForm>) {
    mark(false);
    set({ ...data, ...(!final ? { attestation: false } : {}) });
  }
  function advance() {
    if (sending) return;
    const errors = validateLeadReferral({
      ...form,
      ...(email ? { client_phone: "" } : { client_email: "" }),
    });
    if (
      (step === "source" && !source) ||
      errors.includes(step) ||
      (step === "contact" && errors.includes(contact))
    ) {
      (document.activeElement as HTMLElement | null)?.blur?.();
      mark(true);
      return;
    }
    if (final) void submit();
    else go(position + 1);
  }
  const card =
    "rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3 shadow-sm";
  const field =
    "h-12 w-full min-w-0 rounded-xl border border-foreground/40 bg-background px-3 text-base text-foreground";
  const title = program ? nameFor(program, en) : t.title;
  const meta = (
    <Helmet>
      <title>{title} · UNPRO</title>
      <meta name="robots" content="noindex" />
    </Helmet>
  );
  const prompt = questions[step][en ? 1 : 0];
  const labels: Record<string, string> = {
    client_name: t.name,
    contact: email ? t.email : t.phone,
    city_or_postal: t.city,
    service_requested: t.service,
    transfer_reason_other: t.other,
    address: t.address,
    timeline: t.timeline,
    declared_agreement_date: t.agreeDate,
  };
  const key = step === "contact" ? contact : (step as keyof LeadReferralForm);
  const value = String(form[key] ?? "");
  function dictated(raw: string) {
    const text = raw.trim().replace(/[.!?]$/, "");
    if (!text || final) return false;
    if (step === "contact") {
      const result = spokenContact(text);
      if (!result) return false;
      setEmail("client_email" in result);
      patch(result);
    } else if (step === "source") {
      const id = matchChoice(
        text,
        Object.fromEntries(
          Object.entries(sources).map(([k, v]) => [k, v[en ? 1 : 0]]),
        ),
      );
      if (!id) return false;
      setSource(id);
    } else if (step === "details") {
      const id = matchChoice(text, {
        yes: "oui",
        add: "préciser",
        more: "add details",
        ok: "yes",
        no: "non",
        skip: "skip",
        pass: "passer",
        none: "no",
      });
      if (!id) return false;
      showExtras(["yes", "ok", "add", "more"].includes(id));
    } else if (
      step === "transfer_reason" ||
      step === "declared_agreement_mode"
    ) {
      const id = matchChoice(
        text,
        step === "transfer_reason" ? t.reasons : t.modes,
      );
      if (!id) return false;
      patch({ [key]: id });
    } else if (step === "declared_agreement_date") {
      const months =
        "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(
          " ",
        );
      const date = new Date(
        text.toLowerCase().replace(/[a-zéû]+/g, (word) => {
          const i = months.indexOf(word);
          return i < 0
            ? word
            : new Date(2020, i, 1).toLocaleString("en", { month: "long" });
        }) + (/^\d{4}-\d{2}-\d{2}$/.test(text) ? "" : " UTC"),
      );
      if (
        !/\b\d{4}\b/.test(text) ||
        isNaN(date.getTime()) ||
        text.includes("/")
      )
        return false;
      patch({ declared_agreement_date: date.toISOString().slice(0, 10) });
    } else patch({ [key]: step === "project_description" ? raw : text });
    mark(false);
    return true;
  }
  const suggestions =
    step === "city_or_postal" || step === "service_requested"
      ? suggest(step === "city_or_postal" ? "city" : "trade", value, en).slice(
          0,
          2,
        )
      : [];
  const choices = (
    items: Record<string, string>,
    selected: string,
    choose: (v: string) => void,
  ) => (
    <div className="lr-options" role="group" aria-label={prompt}>
      {Object.entries(items).map(([id, label]) => (
        <button
          type="button"
          key={id}
          aria-pressed={id === selected}
          onClick={() => {
            mark(false);
            choose(id);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
  if (batch)
    return (
      <LeadBatch
        en={en}
        close={() => setBatch(false)}
        open={(lead) => {
          if (
            Object.entries(form).some(
              ([key, value]) => key !== "attestation" && value,
            ) &&
            !confirm(
              en
                ? "Replace your current draft?"
                : "Remplacer le brouillon en cours?",
            )
          )
            return;
          const {
            client_name,
            client_phone,
            client_email,
            city_or_postal,
            service_requested,
            address,
            project_description,
          } = lead;
          setForm({
            ...EMPTY_LEAD_REFERRAL,
            client_name,
            client_phone,
            client_email,
            city_or_postal,
            service_requested,
            address,
            project_description,
          });
          setEmail(!client_phone && !!client_email);
          showExtras(!!address);
          setSource("");
          keyRef.current = newKey();
          go(0);
          setBatch(false);
        }}
      />
    );
  if (wizard)
    return (
      <div className="lr-guide" ref={frame} lang={L}>
        {meta}
        <form
          noValidate
          aria-label={title}
          onSubmit={(e) => {
            e.preventDefault();
            advance();
          }}
        >
          <header>
            <Link to="/pro" aria-label={t.back}>
              ← UNPRO
            </Link>
            <button
              type="button"
              className="lb-open"
              disabled={sending}
              onClick={() => setBatch(true)}
            >
              <FileUp size={16} />
              {en ? "Import" : "Importer"}
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => showHistory(true)}
            >
              {en ? "History" : "Historique"}
            </button>
            <button
              type="button"
              onClick={() => {
                const q = new URLSearchParams(params);
                q.set("lang", en ? "fr" : "en");
                setParams(q, { replace: true });
              }}
            >
              {en ? "FR" : "EN"}
            </button>
          </header>
          <div className="lr-meter">
            <div className="flex items-center justify-between gap-2">
              {eligible ? (
                <select
                  aria-label={en ? "Program" : "Programme"}
                  disabled={sending}
                  value={program ?? ""}
                  onChange={(e) => {
                    const q = new URLSearchParams(params);
                    if (e.target.value) q.set("programme", e.target.value);
                    else q.delete("programme");
                    go(0);
                    patch({ attestation: false });
                    setParams(q, { replace: true });
                  }}
                >
                  <option value="">{t.title}</option>
                  <option value="buyback">{nameFor("buyback", en)}</option>
                  <option value="guarantee">{nameFor("guarantee", en)}</option>
                </select>
              ) : (
                <span>{title}</span>
              )}
              <span className="whitespace-nowrap">
                {en ? "Step" : "Étape"} {position + 1}/{steps.length}
              </span>
            </div>
            <progress
              aria-label={en ? "Progress" : "Progression"}
              max={units}
              value={progress}
            />
          </div>
          <section key={step} className="lr-prompt">
            <div className="lr-brand">
              <Sparkles size={20} /> Clara
            </div>
            <h1 id="lr-question" aria-live="polite">
              {prompt}
            </h1>
            <ReferralVoice
              key={L + step}
              step={step}
              en={en}
              muted={muted}
              mute={mute}
              answer={dictated}
            />
            {step === "client_name" && (
              <p>
                {program === "guarantee"
                  ? en
                    ? "After submission, choose the original appointment."
                    : "Après l’envoi, choisissez le rendez-vous initial."
                  : en
                    ? "I’ll fill in the referral. Use Import for past leads, won or lost."
                    : "Je remplis la fiche. Pour vos anciens leads, vendus ou non, touchez « Importer »."}
              </p>
            )}
            {step === "source" ? (
              <>
                <p>
                  {en
                    ? "I’ll estimate its value in UNPRO credits. No receipt needed."
                    : "J’estime sa valeur en crédits UNPRO. Aucun justificatif requis."}
                </p>
                {choices(
                  Object.fromEntries(
                    Object.entries(sources).map(([id, pair]) => [
                      id,
                      pair[en ? 1 : 0],
                    ]),
                  ),
                  source,
                  setSource,
                )}
              </>
            ) : step === "transfer_reason" ? (
              choices(t.reasons, form.transfer_reason, (v) =>
                patch({
                  transfer_reason: v as LeadReferralForm["transfer_reason"],
                }),
              )
            ) : step === "details" ? (
              <>
                <p>
                  {en
                    ? "Address, timing and consent details are optional."
                    : "L’adresse, l’échéancier et les détails de l’accord sont facultatifs."}
                </p>
                {choices(
                  {
                    no: en ? "Skip" : "Passer",
                    yes: en ? "Add details" : "Préciser",
                  },
                  extras ? "yes" : "no",
                  (v) => showExtras(v === "yes"),
                )}
              </>
            ) : step === "project_description" ? (
              <>
                <Textarea
                  id="lr-desc"
                  aria-labelledby="lr-question"
                  rows={3}
                  placeholder={
                    en
                      ? "E.g. Insulate the attic before winter"
                      : "Ex. Isoler le grenier avant l’hiver"
                  }
                  value={form.project_description}
                  onChange={(e) =>
                    patch({ project_description: e.target.value })
                  }
                />
                <p>
                  {en ? "At least 10 characters" : "Au moins 10 caractères"}
                </p>
              </>
            ) : step === "declared_agreement_mode" ? (
              <select
                className={field}
                aria-labelledby="lr-question"
                value={form.declared_agreement_mode}
                onChange={(e) =>
                  patch({ declared_agreement_mode: e.target.value })
                }
              >
                {Object.entries(t.modes).map(([v, l]) => (
                  <option key={v} value={v}>
                    {v ? l : t.agreeMode}
                  </option>
                ))}
              </select>
            ) : final ? (
              <>
                <label className="lr-check">
                  <input
                    type="checkbox"
                    data-testid="lead-referral-attestation"
                    checked={form.attestation}
                    onChange={(e) => patch({ attestation: e.target.checked })}
                  />
                  {t.attest}
                </label>
                <p>{t.attestNote}</p>
                <p>
                  {program
                    ? en
                      ? "One credit after consent and review."
                      : "Un crédit après accord et validation."
                    : t.credit}
                </p>
              </>
            ) : (
              <>
                {step === "contact" &&
                  choices(
                    { phone: t.phone, email: t.email },
                    email ? "email" : "phone",
                    (v) => setEmail(v === "email"),
                  )}
                <label className="sr-only" htmlFor={"lr-" + key}>
                  {labels[step]}
                </label>
                <Input
                  key={key}
                  id={"lr-" + key}
                  aria-labelledby="lr-question"
                  aria-invalid={invalid}
                  type={
                    step === "contact"
                      ? email
                        ? "email"
                        : "tel"
                      : step === "declared_agreement_date"
                        ? "date"
                        : "text"
                  }
                  autoComplete="off"
                  enterKeyHint="next"
                  className={field}
                  placeholder={labels[step]}
                  value={value}
                  onChange={(e) => patch({ [key]: e.target.value })}
                />
                {suggestions.length > 0 && (
                  <div className="lr-suggestions">
                    {suggestions.map((v) => (
                      <button
                        type="button"
                        key={v}
                        onClick={() => patch({ [key]: v })}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            {invalid && (
              <p role="alert">
                {final
                  ? en
                    ? "Confirm authorization to continue."
                    : "Confirmez l’autorisation pour continuer."
                  : step === "contact"
                    ? en
                      ? "Enter a valid phone number or email."
                      : "Entrez un téléphone ou un courriel valide."
                    : step === "project_description"
                      ? en
                        ? "Please enter at least 10 characters."
                        : "Écrivez au moins 10 caractères."
                      : en
                        ? "Please complete this answer."
                        : "Veuillez compléter cette réponse."}
              </p>
            )}
            {failure && (
              <p role="alert" data-testid="lead-referral-failure">
                {failure}
              </p>
            )}
          </section>
          <footer>
            {position === 0 ? (
              <Link to="/pro">{en ? "Back" : "Retour"}</Link>
            ) : (
              <button
                type="button"
                disabled={sending}
                onClick={() => go(position - 1)}
              >
                {en ? "Back" : "Retour"}
              </button>
            )}
            <button type="submit" disabled={sending}>
              {sending
                ? t.sending
                : final
                  ? buy
                    ? en
                      ? "Ask Clara for an estimate"
                      : "Faire évaluer par Clara"
                    : t.submit
                  : en
                    ? "Next"
                    : "Suivant"}{" "}
              {!final && <span aria-hidden>→</span>}
            </button>
          </footer>
        </form>
      </div>
    );

  return (
    <ContractorLayout>
      {meta}
      <div className="max-w-xl mx-auto space-y-3 text-foreground pb-24 [overflow-wrap:anywhere] [&_button]:whitespace-normal [&_button]:h-auto [&_button]:min-h-11">
        <Link
          to="/pro"
          className="inline-flex items-center min-h-11 text-primary"
        >
          ← {t.back}
        </Link>
        {history && (
          <Button onClick={() => showHistory(false)}>
            {en ? "Resume with Clara" : "Reprendre avec Clara"}
          </Button>
        )}
        {!history &&
          !done &&
          program &&
          (benefits.isError ? (
            <p role="alert">
              {en
                ? "Unable to verify membership."
                : "Impossible de vérifier le profil."}{" "}
              <button onClick={() => void benefits.refetch()}>{t.retry}</button>
            </p>
          ) : !benefits.data ? (
            <p role="status">{t.loading}</p>
          ) : (
            <section className={card}>
              <p>
                {en
                  ? "This program requires an active paid $350 profile."
                  : "Ce programme exige un profil actif payé à 350 $."}
              </p>
              <Link
                className="block py-2 text-primary underline"
                to="/entrepreneurs#contractor-profile-start"
              >
                {en ? "View activation" : "Voir l’activation"}
              </Link>
              <Link className="block py-2 underline" to="/pro/recycler-un-lead">
                {en
                  ? "Refer without these benefits"
                  : "Transmettre sans ces avantages"}
              </Link>
            </section>
          ))}
        {done ? (
          <section
            role="status"
            data-testid="lead-referral-success"
            className={card}
          >
            <p className="font-semibold text-foreground">
              {done.duplicate ? t.dup : t.ok}
            </p>
            <p className="text-sm text-foreground">
              {t.ref} : <strong>{done.reference}</strong> · {t.status.received}
            </p>
            {claimFailed && !hasClaim(done.reference) && (
              <p role="alert">
                {en
                  ? "Referral saved. We couldn’t confirm the estimate. Retry below without submitting the lead again."
                  : "Projet enregistré. Estimation non confirmée. Réessayez ci-dessous sans soumettre le projet de nouveau."}
              </p>
            )}
            {benefitPanel(done.reference)}
            <ShareConsent reference={done.reference} en={L === "en"} />
            <Button
              variant="outline"
              onClick={() => {
                go(0);
                showExtras(false);
                setEmail(false);
                setDone(null);
              }}
            >
              {t.again}
            </Button>
          </section>
        ) : null}
        <section
          className={card}
          aria-label={t.history}
          data-testid="lead-referral-history"
        >
          <h2 className="font-semibold text-foreground">{t.history}</h2>
          {loadErr ? (
            <div role="alert" className="text-sm text-destructive space-y-2">
              <p>{t.loadErr}</p>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                {t.retry}
              </Button>
            </div>
          ) : rows === null ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t.loading}
            </p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.empty}</p>
          ) : (
            <ul className="space-y-2">
              {rows.map((r) => (
                <li
                  key={r.reference}
                  className="text-sm text-foreground border-b border-border/40 pb-2"
                >
                  <strong>{r.reference}</strong> · {r.service_requested} ·{" "}
                  {r.city_or_postal}
                  {done?.reference !== r.reference &&
                    (hasClaim(r.reference) ||
                      (r.status !== "refused" &&
                        r.credit_status !== "granted")) &&
                    benefitPanel(r.reference)}
                  <span className="block text-muted-foreground">
                    {t.status[r.status as keyof typeof t.status] ?? r.status}
                    {!hasClaim(r.reference) &&
                      " · " +
                        (t.creditS[r.credit_status as keyof typeof t.creditS] ??
                          r.credit_status)}{" "}
                    ·{" "}
                    {new Date(r.created_at).toLocaleDateString(
                      L === "fr" ? "fr-CA" : "en-CA",
                    )}
                  </span>
                  {network
                    ?.filter((n) => n.reference === r.reference)
                    .map((n) => (
                      <Progress key={n.reference} record={n} en={L === "en"} />
                    ))}
                  {r.status !== "refused" &&
                    done?.reference !== r.reference &&
                    network?.some(
                      (n) =>
                        n.reference === r.reference && n.stage === "pending",
                    ) && (
                      <ShareConsent reference={r.reference} en={L === "en"} />
                    )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ContractorLayout>
  );
}
