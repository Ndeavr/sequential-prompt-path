import { useEffect } from "react";
import { CalendarDays, Phone, MessagesSquare, ArrowRight } from "lucide-react";
import { PUBLIC_PHONE } from "@/config/publicContact";
import { hasConsent, CONSENT_CHANGED_EVENT } from "@/lib/cookieConsent";
import { isPaintingAdLanding, paintingAttributionParams, syncPaintingPixelConsent } from "@/lib/paintingCampaign";

export function PaintingQuickStart({ params }: { params: URLSearchParams }) {
  const en = params.get("lang") === "en";
  const paid = isPaintingAdLanding(params);
  const t = (fr: string, eng: string) => en ? eng : fr;
  const query = new URLSearchParams(paintingAttributionParams(params));
  query.set("lang", en ? "en" : "fr");
  const booking = "/book/la-boite-a-outils/soumission-gratuite?" + query;
  query.set("ab", "clara");
  query.set("service", "peinture intérieure");
  query.set("start", "chat");
  useEffect(() => {
    if (!paid) return;
    const sync = () => { try { syncPaintingPixelConsent(hasConsent("marketing")); } catch { /* optional */ } };
    sync();
    window.addEventListener(CONSENT_CHANGED_EVENT, sync);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, sync);
  }, [paid]);
  function tap(step: string) {
    try {
      if (hasConsent("analytics")) window.__lovableEvents?.track?.("project.painting_step", { flow: "quick", step, paid, lang: en ? "en" : "fr" });
      if (paid && step === "phone_help_call" && hasConsent("marketing")) {
        syncPaintingPixelConsent(true);
        (window as Window & { oaiq?: (...args: unknown[]) => void }).oaiq?.("measure", "custom", {type:"custom"}, {custom_event_name:step});
      }
    } catch { /* A measurement failure cannot prevent navigation. */ }
  }
  const actions = [
    { Icon: CalendarDays, url: booking, label: t("Obtenir ma soumission gratuite", "Get my free estimate"), step: "booking_open" },
    { Icon: Phone, url: PUBLIC_PHONE.tel, label: t("Appeler maintenant", "Call now"), step: "phone_help_call" },
    { Icon: MessagesSquare, url: "/conversation?" + query, label: t("Parler à Clara", "Talk to Clara"), step: "clara_open" },
  ];
  return <main lang={en ? "en" : "fr"} className="grid min-h-[100svh] place-items-center bg-[#f3f6f5] px-4 py-6 text-[#102c38]">
    <section className="w-full max-w-md">
      <div className="mb-6 text-xl font-black tracking-tight">UNPRO<span className="text-teal-700">.CA</span></div>
      <p className="text-sm font-semibold text-teal-800">La Boîte à Outils</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">{t("Peinture intérieure", "Interior painting")}</h1>
      <p className="mt-3 leading-relaxed">{t("Choisissez une visite gratuite à domicile, sans engagement.", "Choose a free in-home estimate with no obligation.")}</p>
      <p className="mt-2 text-sm">{t("Montréal, Laval et Rive-Sud", "Montreal, Laval and the South Shore")}</p>
      <div className="mt-6 grid gap-3">
        {actions.map(({Icon,url,label,step},i) => <a key={step} href={url} onClick={() => tap(step)}
          className={"flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 font-semibold shadow-sm transition active:scale-[.98] focus-visible:outline-offset-4 " + (i === 0 ? "bg-teal-800 text-white hover:bg-teal-900" : "bg-white text-[#102c38] hover:bg-teal-50")}>
          <Icon aria-hidden size={21} className="shrink-0"/><span>{label}{i === 1 && <small className="block font-normal">{PUBLIC_PHONE.display}</small>}</span><ArrowRight aria-hidden className="ml-auto shrink-0" size={18}/>
        </a>)}
      </div>
    </section>
  </main>;
}
