import { supabase } from "@/integrations/supabase/client";
import { uploadAlexFile, type UploadedFile } from "@/services/alexUploadService";
import { pauseActiveContractorFlow } from "@/services/clara/claraContractorResume";
import { appendClaraMessage, saveClaraContext, startOrResumeClaraSession } from "@/services/clara/claraSession";

export const HYDRO_BILL_ARTICLE_SLUG = "tarif-d-hydro-quebec";
export const HYDRO_BILL_PANEL_ID = "analyse-factures-hydro";
export const HYDRO_BILL_MAX_FILES = 3;
export const HYDRO_BILL_MAX_BYTES = 10 * 1024 * 1024;

export interface HydroBillAnalysis {
  provider: string | null;
  rate_label: string | null;
  period_start: string | null;
  period_end: string | null;
  days: number | null;
  consumption_kwh: number | null;
  current_consumption_before_tax: number | null;
  current_consumption_after_tax: number | null;
  amount_due: number | null;
  equalized_payment: number | null;
  unreadable_fields: string[];
  observations: string[];
}

export interface HydroBillCalculation {
  eligible: boolean;
  reason: string | null;
  first_tier_limit_kwh: number | null;
  first_tier_kwh: number | null;
  second_tier_kwh: number | null;
  access: number | null;
  subtotal: number | null;
  gst: number | null;
  qst: number | null;
  total: number | null;
  difference_before_tax: number | null;
}

export interface HydroBillResult {
  success: true;
  analysis: HydroBillAnalysis;
  calculation: HydroBillCalculation;
  summary: string;
}

export interface HydroBillSavedResult {
  id: string;
  result: HydroBillResult;
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const nullableNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const nullableText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, 250) : null;
const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").slice(0, 12).map((item) => item.slice(0, 500)) : [];

/** Never turn an unreadable value into zero, or an incomplete response into success. */
export function parseHydroBillResult(value: unknown): HydroBillResult {
  if (!record(value) || value.success !== true || !record(value.analysis) || !record(value.calculation)
      || typeof value.calculation.eligible !== "boolean" || typeof value.summary !== "string" || !value.summary.trim()) {
    throw new Error("La lecture de cette facture n’a pas abouti. Réessayez avec un PDF lisible ou une photo nette.");
  }
  const a = value.analysis;
  const c = value.calculation;
  const analysis: HydroBillAnalysis = {
    provider: nullableText(a.provider),
    rate_label: nullableText(a.rate_label),
    period_start: nullableText(a.period_start),
    period_end: nullableText(a.period_end),
    days: nullableNumber(a.days),
    consumption_kwh: nullableNumber(a.consumption_kwh),
    current_consumption_before_tax: nullableNumber(a.current_consumption_before_tax),
    current_consumption_after_tax: nullableNumber(a.current_consumption_after_tax),
    amount_due: nullableNumber(a.amount_due),
    equalized_payment: nullableNumber(a.equalized_payment),
    unreadable_fields: stringList(a.unreadable_fields),
    observations: stringList(a.observations),
  };
  const calculation: HydroBillCalculation = {
    eligible: c.eligible === true,
    reason: nullableText(c.reason),
    first_tier_limit_kwh: nullableNumber(c.first_tier_limit_kwh),
    first_tier_kwh: nullableNumber(c.first_tier_kwh),
    second_tier_kwh: nullableNumber(c.second_tier_kwh),
    access: nullableNumber(c.access),
    subtotal: nullableNumber(c.subtotal),
    gst: nullableNumber(c.gst),
    qst: nullableNumber(c.qst),
    total: nullableNumber(c.total),
    difference_before_tax: nullableNumber(c.difference_before_tax),
  };
  if (calculation.eligible && [
    calculation.first_tier_limit_kwh, calculation.first_tier_kwh, calculation.second_tier_kwh,
    calculation.access, calculation.subtotal, calculation.gst, calculation.qst, calculation.total,
  ].some((n) => n === null || n < 0)) {
    throw new Error("Le contrôle des montants est incomplet. Réessayez cette facture.");
  }
  return { success: true, analysis, calculation, summary: value.summary.trim().slice(0, 5000) };
}

/** Magic bytes identify the supported file; a renamed Word file never becomes a PDF. */
export async function prepareHydroBillFile(file: File): Promise<File> {
  if (file.size === 0) throw new Error("Ce fichier est vide.");
  if (file.size > HYDRO_BILL_MAX_BYTES) throw new Error("Choisissez un fichier de 10 Mo ou moins.");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.slice(start, start + length));
  const mime = ascii(0, 5) === "%PDF-" ? "application/pdf"
    : bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? "image/jpeg"
      : bytes[0] === 0x89 && ascii(1, 3) === "PNG" && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a ? "image/png"
        : ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP" ? "image/webp" : null;
  if (!mime) throw new Error("Utilisez un PDF ou une photo JPG, PNG ou WebP.");
  return file.type === mime ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified });
}

async function requireUser(expectedUserId: string): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token || data.session.user.id !== expectedUserId) {
    throw new Error("Connectez-vous pour analyser vos factures dans votre espace privé.");
  }
  return data.session.access_token;
}

const readBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error("Impossible de lire ce fichier."));
  reader.onload = () => {
    const value = typeof reader.result === "string" ? reader.result.split(",")[1] : "";
    if (!value) reject(new Error("Impossible de lire ce fichier."));
    else resolve(value);
  };
  reader.readAsDataURL(file);
});

export async function analyzeHydroBillFile(
  file: File,
  options: {
    userId: string;
    uploadedFile?: UploadedFile;
    signal?: AbortSignal;
    onProgress?: (ratio: number) => void;
    onUploaded?: (file: UploadedFile) => void;
    onAnalyzing?: () => void;
  },
): Promise<{ result: HydroBillResult; uploadedFile: UploadedFile }> {
  await requireUser(options.userId);
  const prepared = await prepareHydroBillFile(file);
  let uploadedFile = options.uploadedFile;
  if (!uploadedFile) {
    const uploaded = await uploadAlexFile(prepared, { onProgress: options.onProgress, signal: options.signal, requireRecord: true, expectedUserId: options.userId });
    if (!uploaded.ok || !uploaded.file) throw new Error(uploaded.error || "Le fichier n’a pas été enregistré. Réessayez.");
    uploadedFile = uploaded.file;
  }
  if (uploadedFile.isGuest || !uploadedFile.storagePath?.startsWith(`${options.userId}/`)) {
    throw new Error("Le fichier n’est pas associé à votre compte. Connectez-vous puis réessayez.");
  }
  options.onUploaded?.(uploadedFile);
  if (options.signal?.aborted) throw new Error("Analyse interrompue.");
  const token = await requireUser(options.userId);
  const base64 = await readBase64(prepared);
  if (options.signal?.aborted) throw new Error("Analyse interrompue.");
  options.onAnalyzing?.();
  const { data, error } = await supabase.functions.invoke("alex-analyze-image", {
    headers: { Authorization: `Bearer ${token}` },
    body: {
      mode: "energy_bill",
      image_base64: base64,
      mime_type: prepared.type,
      user_message: "Analyser les données réellement lisibles de cette facture Hydro-Québec et vérifier le coût de la consommation au tarif applicable.",
    },
  });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 401 || status === 403) throw new Error("Votre session a expiré. Reconnectez-vous puis réessayez.");
    if (status === 429) throw new Error("La limite d’analyse est atteinte pour le moment. Réessayez plus tard.");
    throw new Error("Clara n’a pas pu terminer la lecture de ce fichier. Vous pouvez réessayer.");
  }
  await requireUser(options.userId);
  return { result: parseHydroBillResult(data), uploadedFile };
}

/** The existing homeowner conversation keeps the real results; no parallel chat. */
export async function saveHydroBillsToClara(results: HydroBillSavedResult[], batchId: string, userId: string): Promise<void> {
  if (results.length === 0) return;
  await requireUser(userId);
  await startOrResumeClaraSession({ language: "fr", entrypoint: "blog_tarif_d" });
  await requireUser(userId);
  pauseActiveContractorFlow();
  await saveClaraContext({ current_intent: "homeowner_problem", detected_role: "homeowner", current_route: `/blog/${HYDRO_BILL_ARTICLE_SLUG}` });
  await appendClaraMessage({
    role: "user",
    text: "J’ai transmis mes factures Hydro-Québec pour comprendre ma consommation et mes coûts.",
    clientMessageId: `hydro-${batchId}-request`,
    audience: "homeowner",
  });
  // Each selected file keeps its own id across upload, analysis and save retries.
  // A later successful invoice is appended without duplicating earlier results.
  for (const entry of results) {
    await requireUser(userId);
    await appendClaraMessage({
      role: "assistant",
      text: entry.result.summary,
      clientMessageId: `hydro-${entry.id}-results`,
      audience: "homeowner",
    });
  }
}
