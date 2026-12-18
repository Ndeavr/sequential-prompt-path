// Type-only shims so tests in src can import pure helpers from supabase/functions.
// Edge functions run on Deno; these declarations never ship in the browser bundle.
declare module "https://esm.sh/@supabase/supabase-js@2.49.1" {
  export * from "@supabase/supabase-js";
}
declare const Deno: { env: { get(name: string): string | undefined } };
