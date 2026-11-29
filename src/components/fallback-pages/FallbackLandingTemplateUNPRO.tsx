import PublicRecoveryConversion from "./PublicRecoveryConversion";

interface FallbackPageData {
  title: string;
  subtitle?: string;
  primaryCtaLabel?: string;
  primaryCtaPath?: string;
  secondaryCtaLabel?: string;
  secondaryCtaPath?: string;
  benefits?: string[];
  faq?: { q: string; a: string }[];
}

/** Compatibility adapter for existing callers; conversion and consent have one owner. */
export default function FallbackLandingTemplateUNPRO({ data }: { data?: FallbackPageData; pageKey?: string }) {
  return <PublicRecoveryConversion kind="coming-soon" title={data?.title} />;
}
