/** ONE CLARA — minimal, conversation-first homepage. */
import { useState } from "react";

import UnproLogo from "@/components/brand/UnproLogo";
import ClaraConversationBox from "@/components/home-light/ClaraConversationBox";
import TradesLineArtPremium from "@/components/home-light/TradesLineArtPremium";
import { useLanguage } from "@/components/ui/LanguageToggle";

export default function HeroHomeownerLight() {
  const { lang } = useLanguage();
  const [isConversationActive, setIsConversationActive] = useState(false);
  // Hauteur visible publiée globalement par useKeyboardAwareViewport (App).
  const copy = lang === "fr"
    ? {
        eyebrow: "IMMOBILIER\u00A0· CONSTRUCTION\u00A0· RÉNOVATION\u00A0· ENTRETIEN\u00A0· SERVICES",
        lead: "Trouvez le bon PRO,",
        accent: "sans détour.",
        tail: "",
        title: "Trouvez le bon PRO, sans détour.",
      }
    : {
        eyebrow: "REAL ESTATE\u00A0· CONSTRUCTION\u00A0· RENOVATION\u00A0· MAINTENANCE\u00A0· SERVICES",
        lead: "Find the right PRO,",
        accent: "without the runaround.",
        tail: "",
        title: "Find the right PRO, without the runaround.",
      };

  return (
    <section className={`home-glossy-hero relative isolate${isConversationActive ? " is-conversation-active" : ""}`}>
      <div aria-hidden="true" className="home-clara-ambient" />
      <div className="home-hero-content relative z-10 mx-auto flex w-full max-w-7xl flex-col items-center px-5 text-center sm:px-8">
        {!isConversationActive && (
          <div className="home-hero-intro" lang={lang}>
            <div className="home-hero-badge">
              <span aria-hidden="true" className="home-hero-badge-mark">
                <UnproLogo
                  animated={false}
                  markShape="bare"
                  showWordmark={false}
                  size={52}
                  tone="dark"
                  unsized
                />
              </span>
              <span className="home-hero-badge-copy">
                <span className="home-hero-badge-kicker">
                  {copy.eyebrow}
                </span>
                <h1 aria-label={copy.title} className="home-hero-title marketing-display text-foreground">
                  <span>{copy.lead} </span>
                  <strong className="home-hero-title-accent">{copy.accent}</strong>
                  <span> {copy.tail}</span>
                </h1>
              </span>
            </div>
          </div>
        )}

        <ClaraConversationBox surface="home" onConversationActiveChange={setIsConversationActive} />
        {!isConversationActive && <TradesLineArtPremium />}
      </div>
    </section>
  );
}
