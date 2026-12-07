import PublicRecoveryConversion from "@/components/fallback-pages/PublicRecoveryConversion";

/** Missing public pages stay on their original URL; authentication errors use their own flow. */
export default function PageSafeFallbackRedirect() {
  return <PublicRecoveryConversion kind="not-found" />;
}
