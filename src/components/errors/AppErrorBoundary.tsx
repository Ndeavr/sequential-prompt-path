import React from "react";
import { Home, RotateCcw } from "lucide-react";
import PublicRecoveryConversion from "@/components/fallback-pages/PublicRecoveryConversion";

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

const CHUNK_RELOAD_FLAG = "unpro_chunk_reload";

export function isPublicRecoveryError(path: string, error: unknown): boolean {
  // Never turn a protected-route or authentication failure into a launch page.
  if (/^\/(?:en\/)?(?:admin|dashboard|auth|login|signup|role|pro|affiliate|affilies|activation|checkout)(?:\/|$)/.test(path)) return false;
  const status = (error as { status?: number; context?: { status?: number } } | null)?.status
    ?? (error as { context?: { status?: number } } | null)?.context?.status;
  if (status === 401 || status === 403) return false;
  return !/authentication_required|invalid_session|unauthorized|forbidden|\b401\b|\b403\b|auth_error/i.test(String((error as { message?: unknown })?.message ?? error ?? ""));
}

export function isChunkLoadError(error: unknown): boolean {
  const msg = String((error as any)?.message ?? error ?? "");
  const name = String((error as any)?.name ?? "");
  return (
    name === "ChunkLoadError" ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /Loading chunk [\w-]+ failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg)
  );
}

export function tryRecoverFromChunkError(error: unknown): boolean {
  if (!isChunkLoadError(error)) return false;
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_FLAG) === "1") return false;
    sessionStorage.setItem(CHUNK_RELOAD_FLAG, "1");
  } catch {
    /* sessionStorage unavailable — bail */
    return false;
  }
  console.warn("[AppErrorBoundary] stale chunk detected — reloading once", error);
  window.location.reload();
  return true;
}

export function clearChunkReloadFlag() {
  try { sessionStorage.removeItem(CHUNK_RELOAD_FLAG); } catch { /* noop */ }
}

export default class AppErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    if (tryRecoverFromChunkError(error)) {
      return { hasError: false };
    }
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (tryRecoverFromChunkError(error)) return;
    console.error("[AppErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      if (isPublicRecoveryError(window.location.pathname, this.state.error)) {
        let language: "fr" | "en" = "fr";
        try { if (localStorage.getItem("unpro-lang") === "en") language = "en"; } catch { /* storage unavailable */ }
        return <PublicRecoveryConversion kind="unavailable" language={language} retry={() => window.location.reload()} />;
      }
      return (
        <div className="flex min-h-screen items-center justify-center bg-background px-4">
          <div className="w-full max-w-md space-y-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10">
              <span className="text-3xl">⚠️</span>
            </div>
            <h1 className="text-xl font-bold text-foreground">
              Une erreur est survenue
            </h1>
            <p className="text-sm text-muted-foreground">
              L'application a rencontré un problème inattendu.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                <RotateCcw className="h-4 w-4" />
                Recharger
              </button>
              <button
                onClick={() => (window.location.href = "/")}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-accent"
              >
                <Home className="h-4 w-4" />
                Accueil
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
