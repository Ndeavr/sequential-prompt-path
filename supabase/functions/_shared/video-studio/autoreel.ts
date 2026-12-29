/**
 * Server-only adapter. Not an Edge Function or public endpoint.
 * Do not wire to a live queue until AutoReel confirms a complimentary,
 * capped pilot with no billable overage. No secret or default live mode.
 */
export type Motion = "push-in" | "push-out" | "orbit-left" | "orbit-right" | "auto";
export type VideoStatus = "queued" | "in_progress" | "complete" | "error";
export interface AuthorizedPhoto {
  /** Generated server-side after ownership, consent, and image validation. */
  signedUrl: string;
  motion?: Motion;
}
export interface StudioRequest {
  /** Durable internal job ID; same ID across retries. */
  jobId: string;
  photos: AuthorizedPhoto[];
  orientation: "landscape" | "portrait";
}
export interface VideoJob {
  providerId: string;
  status: VideoStatus;
  /** Provider URL is untrusted; never publish directly. */
  outputUrl?: string;
}
export interface PilotConfig {
  enabled: boolean;
  complimentaryPilotConfirmed: boolean;
  providerNoOverageConfirmed: boolean;
  apiKey: string;
  /** create/get docs show bare key; confirm the actual scheme with partner. */
  authScheme: "raw" | "bearer";
  /** Trusted server configuration, never from a browser request. */
  signedPhotoOrigin: string;
  signedPhotoPathPrefix: string;
  maxPhotosPerJob: number;
}
export interface PilotLedger {
  /** Atomically claim an unused job ID and reserve free clips from confirmed allotment.
   * Must return false for existing, uncertain, exhausted, or ineligible jobs. */
  reserveOnce(jobId: string, clips: number): Promise<boolean>;
}
const API = "https://api.autoreelapp.com/api/v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const states: VideoStatus[] = ["queued", "in_progress", "complete", "error"];
const motions: Motion[] = ["push-in", "push-out", "orbit-left", "orbit-right", "auto"];

export class VideoStudioError extends Error {
  readonly code: string;
  readonly uncertain: boolean;
  constructor(code: string, uncertain = false) {
    super(code);
    this.code = code;
    this.uncertain = uncertain;
    this.name = "VideoStudioError";
  }
}
function ensurePilot(c: PilotConfig) {
  if (!c.enabled || !c.complimentaryPilotConfirmed || !c.providerNoOverageConfirmed || !c.apiKey.trim()) {
    throw new VideoStudioError("PILOT_DISABLED");
  }
  if (!Number.isInteger(c.maxPhotosPerJob) || c.maxPhotosPerJob < 1 || c.maxPhotosPerJob > 25 ||
    !c.signedPhotoPathPrefix.startsWith("/storage/v1/object/sign/") ||
    !c.signedPhotoPathPrefix.endsWith("/") ||
    !["raw", "bearer"].includes(c.authScheme)) {
    throw new VideoStudioError("PILOT_CONFIG_INVALID");
  }
  const origin = new URL(c.signedPhotoOrigin);
  if (origin.protocol !== "https:" || origin.origin !== c.signedPhotoOrigin || origin.username || origin.password) {
    throw new VideoStudioError("PILOT_CONFIG_INVALID");
  }
}
function photoInput(p: AuthorizedPhoto, c: PilotConfig) {
  let u: URL;
  try { u = new URL(p.signedUrl); } catch { throw new VideoStudioError("PHOTO_URL_REJECTED"); }
  if (u.protocol !== "https:" || u.origin !== c.signedPhotoOrigin || u.username || u.password ||
      !u.pathname.startsWith(c.signedPhotoPathPrefix) || !u.searchParams.get("token") || u.hash) {
    throw new VideoStudioError("PHOTO_URL_REJECTED");
  }
  if (p.motion && !motions.includes(p.motion)) throw new VideoStudioError("MOTION_INVALID");
  return { image_url: u.href, camera_motion: p.motion || "auto" };
}
function parsedJob(value: unknown): VideoJob {
  if (!value || typeof value !== "object") throw new VideoStudioError("PROVIDER_RESPONSE_INVALID");
  const v = value as Record<string, unknown>;
  if (typeof v.uuid !== "string" || !UUID.test(v.uuid) || !states.includes(v.status as VideoStatus)) {
    throw new VideoStudioError("PROVIDER_RESPONSE_INVALID");
  }
  const job: VideoJob = { providerId: v.uuid, status: v.status as VideoStatus };
  if (job.status === "complete") {
    if (typeof v.video_url !== "string") throw new VideoStudioError("PROVIDER_OUTPUT_MISSING");
    let u: URL;
    try { u = new URL(v.video_url); } catch { throw new VideoStudioError("PROVIDER_OUTPUT_INVALID"); }
    if (u.protocol !== "https:" || u.username || u.password) throw new VideoStudioError("PROVIDER_OUTPUT_INVALID");
    job.outputUrl = u.href;
  }
  return job;
}
export function makeAutoReelAdapter(config: PilotConfig, ledger: PilotLedger, fetcher: typeof fetch = fetch) {
  const c = { ...config };
  const headers = () => ({ Authorization: c.authScheme === "bearer" ? "Bearer " + c.apiKey : c.apiKey,
    "Content-Type": "application/json", Accept: "application/json" });
  async function request(path: string, method: "POST" | "GET", body?: object) {
    const isCreate = method === "POST";
    try {
      const res = await fetcher(API + path, {
        method, headers: headers(), redirect: "error", signal: AbortSignal.timeout(20_000),
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!res.ok) throw new VideoStudioError("PROVIDER_HTTP_" + res.status, isCreate);
      return parsedJob(await res.json());
    } catch (e) {
      // Do not include raw provider response, URL, signed token, or API key in logs/errors.
      if (e instanceof VideoStudioError) throw new VideoStudioError(e.code, isCreate);
      throw new VideoStudioError("PROVIDER_REQUEST_FAILED", isCreate);
    }
  }
  return {
    async create(input: StudioRequest): Promise<VideoJob> {
      ensurePilot(c);
      if (!UUID.test(input.jobId) || !["landscape", "portrait"].includes(input.orientation) ||
          !Array.isArray(input.photos) || input.photos.length < 1 || input.photos.length > c.maxPhotosPerJob) {
        throw new VideoStudioError("REQUEST_INVALID");
      }
      const images = input.photos.map(p => photoInput(p, c));
      if (new Set(images.map(i => new URL(i.image_url).pathname)).size !== images.length) {
        throw new VideoStudioError("DUPLICATE_PHOTOS");
      }
      // No vendor idempotency guarantee is assumed for POST. Reserve once BEFORE network.
      // Never automatically resubmit after a timeout or any error; reconcile manually.
      if (!await ledger.reserveOnce(input.jobId, images.length)) {
        throw new VideoStudioError("FREE_CLIP_RESERVATION_REFUSED");
      }
      return request("/create_video", "POST", {image_inputs: images, orientation: input.orientation, resolution: "720p"});
    },
    /** Caller must resolve providerId from an owned internal job; do not accept arbitrary user-supplied IDs. */
    async status(providerId: string): Promise<VideoJob> {
      ensurePilot(c);
      if (!UUID.test(providerId)) throw new VideoStudioError("PROVIDER_ID_INVALID");
      return request("/get_video/" + providerId, "GET");
    },
  };
}
