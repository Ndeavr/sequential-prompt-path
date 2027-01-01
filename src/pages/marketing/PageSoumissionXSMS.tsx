import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import MainLayout from "@/layouts/MainLayout";
import SeoHead from "@/seo/components/SeoHead";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { CAMPAIGN_PATHS, SERVICES, SMS_DISPLAY, SMS_PHONE, smsHref, spritePosition, type CampaignLang } from "@/features/soumissionxsms/campaign";
import "./soumissionxsms.css";

const ASSETS = "/campaigns/soumissionxsms";
const ORIGIN = "https://unpro.ca";
// Maintain publication hold until the actual FR/EN SMS pathway passes end-to-end QA.
const SMS_READY = import.meta.env.VITE_UNPRO_SMS_CAMPAIGN_READY === "true";

export default function PageSoumissionXSMS({ lang = "fr" }: { lang?: CampaignLang }) {
  const fr = lang === "fr";
  const { setLang } = useLanguage();
  const { search } = useLocation();
  const isIOS = typeof navigator !== "undefined" && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
  const alternate = fr ? "en" : "fr";
  const claraPath = "/conversation" + search;
  useEffect(() => { setLang(lang); }, [lang, setLang]);
  return (
    <MainLayout hideMemorySection>
      <SeoHead title={fr ? "Soumission X SMS | Travaux résidentiels par texto | UNPRO" : "Quotes by Text | Home improvement by SMS | UNPRO"} description={fr ? "Choisissez votre projet de rénovation. Clara vous aide à préciser vos besoins et à trouver un professionnel adapté, selon les disponibilités." : "Choose your home improvement project. Clara helps you clarify your needs and find a suitable professional, subject to availability."} canonical={ORIGIN + CAMPAIGN_PATHS[lang]} frenchCanonical={ORIGIN + CAMPAIGN_PATHS.fr} englishCanonical={ORIGIN + CAMPAIGN_PATHS.en} lang={fr ? "fr-CA" : "en-CA"} noindex={!SMS_READY} />
      <article className="xsms" lang={fr ? "fr-CA" : "en-CA"}>
        <div className="xsms-brandbar">
          <Link to="/" className="xsms-brand"><img src={ASSETS + "/unpro-logo.webp"} alt="" width="48" height="42" /> UNPRO</Link>
          <Link to={CAMPAIGN_PATHS[alternate] + search} className="xsms-lang" hrefLang={alternate + "-CA"}>{fr ? "English" : "Français"}</Link>
        </div>
        <header className="xsms-hero">
          <div>
            <p className="xsms-campaign">{fr ? "SOUMISSION" : "QUOTES"} <b>X</b> SMS</p>
            <h1>{fr ? <>Un projet ?<br/><strong>Un texto.</strong></> : <>One project.<br/><strong>One text.</strong></>}</h1>
            <p className="xsms-lead">{fr ? "Choisissez vos travaux. Clara vous pose les bonnes questions et vous aide à trouver le professionnel adapté." : "Choose your project. Clara asks the right questions and helps you find the right professional."}</p>
            {!SMS_READY && <p className="xsms-preview" role="status">{fr ? "Aperçu de la campagne — service SMS en validation. N’envoyez pas encore de texto; Clara est accessible en ligne." : "Campaign preview — SMS service is being tested. Please don't text yet; Clara is available online."}</p>}
            {SMS_READY ? <a className="xsms-primary" href={smsHref(fr ? "RÉNO" : "RENOVATION", isIOS)}>{fr ? "Textez RÉNO" : "Text RENOVATION"} · {SMS_DISPLAY}</a> : <Link className="xsms-primary" to={claraPath}>{fr ? "Parler à Clara en ligne" : "Talk to Clara online"}</Link>}
          </div>
          <div className="xsms-phone" aria-hidden="true">
            <div className="xsms-phone-top"><img src={ASSETS + "/unpro-logo.webp"} alt="" width="38" height="33" /><span>UNPRO</span></div>
            <div className="xsms-bubble xsms-user">{fr ? "ISO" : "INSULATION"}</div>
            <div className="xsms-bubble xsms-clara">{fr ? "Bonjour ! Je suis Clara. Quel est votre projet ?" : "Hi! I'm Clara. What project do you have in mind?"}</div>
            <span className="xsms-phone-number">{SMS_DISPLAY}</span>
          </div>
        </header>
        <section className="xsms-section" aria-labelledby="xsms-services">
          <h2 id="xsms-services">{fr ? "Quels travaux voulez-vous faire ?" : "What are you working on?"}</h2>
          <p>{fr ? "12 spécialités. Un seul numéro." : "12 specialties. One phone number."}</p>
          <div className="xsms-grid">
            {SERVICES.map((service, index) => {
              const [first, second, keyword] = service[lang];
              const label = fr ? `Texter ${keyword} au ${SMS_DISPLAY}` : `Text ${keyword} to ${SMS_DISPLAY}`;
              const ad = <>
                <h3><span>{first}</span><strong>{second}</strong></h3>
                <div className="xsms-art" aria-hidden="true" style={{ backgroundPosition: spritePosition(index) }} />
                <span className="xsms-keyword">{fr ? "TEXTEZ" : "TEXT"} {keyword}</span>
                <span className="xsms-number">{SMS_DISPLAY}</span>
                <span className="xsms-signature"><img src={ASSETS + "/unpro-logo.webp"} alt="" width="29" height="25"/>{fr ? "SOUMISSION" : "QUOTES"} <b>X</b> SMS <small>{fr ? "PAR UNPRO" : "BY UNPRO"}</small></span>
                {SMS_READY ? <span className="xsms-card-action">{fr ? "Ouvrir mon application SMS" : "Open my text messages"} ↗</span> : null}
              </>;
              return SMS_READY ? <a key={service.id} className="xsms-card" href={smsHref(keyword, isIOS)} aria-label={label} data-service={service.id}>{ad}</a> : <div key={service.id} className="xsms-card xsms-card-preview" data-service={service.id}>{ad}</div>;
            })}
          </div>
        </section>
        <section className="xsms-how">
          <h2>{fr ? "Du premier texto au rendez-vous." : "From first text to appointment."}</h2>
          <ol>
            <li>{fr ? "Choisissez vos travaux et textez le mot-clé." : "Choose your project and text its keyword."}</li>
            <li>{fr ? "Clara précise vos besoins, votre secteur et vos disponibilités." : "Clara clarifies your needs, location and availability."}</li>
            <li>{fr ? "Après validation de votre demande, réservez avec un professionnel disponible." : "Once your request is validated, book with an available professional."}</li>
          </ol>
          {SMS_READY && <a href={"sms:" + SMS_PHONE} className="xsms-primary">{fr ? "Textez-nous" : "Text us"} · {SMS_DISPLAY}</a>}
        </section>
      </article>
    </MainLayout>
  );
}
