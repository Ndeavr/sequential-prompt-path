/** Website-first entry into the existing progressive matching profile. */
import { contractorLoginPath } from "@/lib/routing/contractorAuthHandoff";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useNavigate, useLocation } from "react-router-dom";
import LanguageToggle, { useLanguage } from "@/components/ui/LanguageToggle";
import UnproLogo from "@/components/brand/UnproLogo";
import { contractorProfileEntryPath } from "@/lib/contractorProfileEntry";
import { detectContractorEntry } from "@/lib/claraContractorWorkspace";

interface Props { children?: React.ReactNode; onTrackCta: (key: string, section: string) => void; }

export default function HeroV2({ children, onTrackCta }: Props) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const { lang, setLang } = useLanguage();
  const fr = lang === "fr";
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  return (
    <section className="relative px-5 pb-12 pt-6">
      <div className="mx-auto mb-6 flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <UnproLogo size={92} variant="primary" tone="dark" animated={false} />
        <LanguageToggle lang={lang} onChange={setLang} />
        <Button variant="ghost" onClick={() => navigate(contractorLoginPath(contractorProfileEntryPath(search, lang)))}>
          {fr ? "Connexion" : "Sign in"}
        </Button>
      </div>
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="font-display text-3xl font-bold leading-tight text-foreground sm:text-5xl">
          {fr ? "Faites connaître votre entreprise aux propriétaires de votre région" : "Reach homeowners in your service area"}
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {fr
            ? "Clara compare les besoins des propriétaires à vos services et à votre territoire. Quand le projet vous convient, elle peut organiser un rendez-vous selon vos disponibilités."
            : "Clara matches homeowners’ projects to your services and service area. When a project fits, she can book an appointment around your schedule."}
        </p>
        {children}
        <form id="contractor-profile-start" className="mx-auto mt-8 max-w-lg text-left" onSubmit={(event) => {
          event.preventDefault();
          const entry = detectContractorEntry(value);
          if (value.trim() && !entry) {
            setError(true);
            event.currentTarget.querySelector("input")?.focus();
            return;
          }
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          if (submitter?.getAttribute("value") === "top") onTrackCta("activation_daily_top", "top");
          else onTrackCta("hero_prepare_profile", "hero");
          navigate(contractorProfileEntryPath(search, lang, entry ?? undefined));
        }}>
          <p id="contractor-entry-start" className="mb-1 text-sm font-semibold text-accent">{fr ? "Gagnez du temps avec Clara" : "Save time with Clara"}</p>
          <label htmlFor="contractor-entry" className="mb-2 block text-sm font-medium">{fr ? "Nom de l’entreprise ou site Web (facultatif)" : "Business name or website (optional)"}</label>
          <Input id="contractor-entry" value={value} onChange={(event) => { setValue(event.target.value); setError(false); }} autoComplete="organization" placeholder={fr ? "votre-entreprise.ca ou Nom de l’entreprise" : "your-business.ca or Business name"} data-empty={value.trim() === "" ? "true" : "false"} className="contractor-entry-field h-12 text-base" maxLength={500} aria-invalid={error} aria-describedby={`contractor-entry-start ${error ? "contractor-entry-error" : "contractor-entry-hint"}`} />
          {error
            ? <p id="contractor-entry-error" role="alert" className="mt-2 text-sm text-destructive">{fr ? "Entrez le nom de votre entreprise ou l’adresse de son site Web public." : "Enter your business name or its public website address."}</p>
            : <p id="contractor-entry-hint" className="mt-2 text-sm text-muted-foreground">{fr ? "Pas de site Web? Commencez avec le nom de votre entreprise." : "No website? Start with your business name."}</p>}
          <Button type="submit" size="lg" className="mt-3 h-auto min-h-14 w-full gap-2 whitespace-normal px-3 text-base font-semibold">
            {fr ? "Continuer avec Clara" : "Continue with Clara"}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
          </Button>
        </form>
        <p className="mx-auto mt-8 max-w-xl text-base font-medium leading-relaxed text-foreground">{fr ? "Vous êtes entrepreneur. Votre métier, c’est de réaliser des projets. Le nôtre, c’est de vous aider à les trouver." : "You bring projects to life. We help you find them."}</p>
        <p className="mt-4 text-sm text-muted-foreground">{fr ? "Rénovation, construction, entretien, services" : "Renovation, construction, maintenance, services"}</p>
      </div>
    </section>
  );
}
