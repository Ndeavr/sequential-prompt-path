import { installSiteMoney } from "./lib/siteMoney";
import { installSiteTypography } from "./lib/siteTypography";
import { watchDirectReceipts } from "./lib/directPaintingReceipt";
import { captureSignatureLinkToken } from "./lib/signatureLink";
import React from "react";
import { createRoot } from "react-dom/client";
import RenoBulles from "./pages/RenoBulles";
import App from "./app/App";
import "./index.css";
import "./clara-composer.css";
import "./styles/alex-overlays.css";
// Scoped light-mode repair; load after legacy overlays for reliable cascade.
import "./styles/home-light-mode.css";
import { installLegacyPlanGuard } from "./dev/legacyPlanGuard";
import { logBoot } from "./lib/bootDebug";
import { initObservability } from "./lib/observability";
import { tryRecoverFromChunkError } from "./components/errors/AppErrorBoundary";
import { installConsoleErrorCapture } from "./lib/visualStabilityLogger";
import { startStaticHeadDedupe } from "./seo/dedupeStaticHead";
import { initTheme } from "./lib/theme/themeStore";

// Private appointment links: take the token out of the address before anything can record it.
captureSignatureLinkToken();
logBoot("APP_MOUNT");
initTheme();
watchDirectReceipts();
void initObservability();
installConsoleErrorCapture();
startStaticHeadDedupe();


// DEV-only: scream in console if legacy plan names (Essentiel/Starter/Basic) leak into UI.
installLegacyPlanGuard();

// Catch Vite preload failures and dynamic-import rejections that bypass React error boundaries.
window.addEventListener("vite:preloadError", (e: Event) => {
  tryRecoverFromChunkError((e as any).payload ?? e);
});
window.addEventListener("unhandledrejection", (e) => {
  tryRecoverFromChunkError(e.reason);
});

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {/^\/reno-bulles\/?$/.test(window.location.pathname) ? <RenoBulles /> : <App />}
  </React.StrictMode>
);

const stopSiteMoney = installSiteMoney();
if (import.meta.hot) import.meta.hot.dispose(stopSiteMoney);
// Punctuation, units and quotation marks never start or end a line alone.
const stopSiteTypography = installSiteTypography();
if (import.meta.hot) import.meta.hot.dispose(stopSiteTypography);
