import { useLocation } from "react-router-dom";
import PublicRecoveryConversion, { type RecoveryKind } from "@/components/fallback-pages/PublicRecoveryConversion";

export default function FallbackRoutePage() {
  const { pathname } = useLocation();
  const clean = pathname.replace(/^\/en(?=\/)/, "").replace(/\/+$/, "");
  const kind: RecoveryKind = clean === "/reno-bulles" || clean === "/coming-soon" ? "coming-soon"
    : clean === "/maintenance" ? "maintenance"
    : clean === "/indisponible" || clean === "/unavailable" ? "unavailable" : "not-found";
  return <PublicRecoveryConversion kind={kind} title={clean === "/reno-bulles" ? "Réno-Bulles" : undefined} />;
}
