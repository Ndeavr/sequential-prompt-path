/** Per-call resource bounds only. These are not a daily or distributed spend budget. */
export const CLARA_MAX_REQUEST_BYTES = 256 * 1024;
export const CLARA_MAX_CONTEXT_CHARS = 32_000;
export const CLARA_MAX_PROMPT_CHARS = 128_000;
export const CLARA_MAX_OUTPUT_TOKENS = 2048;
export const CLARA_SUMMARY_MAX_OUTPUT_TOKENS = 1024;

export class ClaraRequestBoundsError extends Error {
  constructor(
    public readonly status: 400 | 413 | 503,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ClaraRequestBoundsError";
  }
}

function tooLarge(): ClaraRequestBoundsError {
  return new ClaraRequestBoundsError(
    413,
    "request_too_large",
    "Ce message contient trop de données. Envoyez une demande plus courte; votre conversation est conservée.",
  );
}

/** Count actual streamed UTF-8 bytes; Content-Length is only an early refusal hint. */
export async function readClaraRequest(req: Request): Promise<{
  body: Record<string, unknown>;
  textLength: number;
}> {
  const declaredLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > CLARA_MAX_REQUEST_BYTES) {
    throw tooLarge();
  }
  if (!req.body) {
    throw new ClaraRequestBoundsError(400, "invalid_request", "Une demande JSON est requise.");
  }
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > CLARA_MAX_REQUEST_BYTES) {
        // Do not wait on the producer: refusal must not be held open by a stream.
        void reader.cancel().catch(() => {});
        throw tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  let body: unknown;
  try { body = JSON.parse(text); } catch {
    throw new ClaraRequestBoundsError(400, "invalid_request", "La demande JSON est invalide.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ClaraRequestBoundsError(400, "invalid_request", "La demande JSON est invalide.");
  }
  const record = body as Record<string, unknown>;
  if (record.context != null) {
    if (typeof record.context !== "object" || Array.isArray(record.context)) {
      throw new ClaraRequestBoundsError(400, "invalid_context", "Le contexte de la demande est invalide.");
    }
    if (JSON.stringify(record.context).length > CLARA_MAX_CONTEXT_CHARS) {
      throw new ClaraRequestBoundsError(
        413,
        "context_too_large",
        "Cette demande contient trop de contexte. Vos renseignements sont conservés; précisez une demande à la fois.",
      );
    }
  }
  return { body: record, textLength: text.length };
}

/** Bound the assembled prompt, including server-side history/RAG, without silently dropping facts. */
export function assertClaraPromptBounded(messages: ReadonlyArray<{ content: string }>): void {
  let chars = 0;
  for (const message of messages) {
    chars += message.content.length;
    if (chars > CLARA_MAX_PROMPT_CHARS) {
      throw new ClaraRequestBoundsError(
        503,
        "conversation_context_too_large",
        "Clara ne peut pas traiter ce contexte pour le moment. Votre conversation est conservée.",
      );
    }
  }
}