import { createClient } from "@supabase/supabase-js";

type RuntimeGlobals = typeof globalThis & {
  Deno?: { env?: { get?: (name: string) => string | undefined } };
  process?: { env?: Record<string, string | undefined> };
};
const env = (name: string) => {
  const runtime = globalThis as RuntimeGlobals;
  return (runtime.Deno?.env?.get?.(name) ?? runtime.process?.env?.[name])?.trim();
};

/** Public catalogue reads deliberately use anonymous RLS, never service-role. */
export function publicReadClient() {
  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_ANON_KEY") ?? env("VITE_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) throw Error("public_read_unavailable");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
