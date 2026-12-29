import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import MainLayout from "@/layouts/MainLayout";
import SeoHead from "@/seo/components/SeoHead";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { calculateMarketingMetrics, DEFAULT_MARKETING_INPUTS, type MarketingInputs } from "@/lib/contractorMarketingMetrics";

const FR_PATH = "/entrepreneurs/marketing/roas";
const EN_PATH = "/en/contractors/marketing/roas";
const origin = "https://unpro.ca";

type Field = { key: keyof MarketingInputs; label: string; hint: string; step: number; max?: number };
const fields = (fr: boolean): Field[] => [
  { key: "adSpend", label: fr ? "Dépenses publicitaires ($)" : "Ad spend ($)", hint: fr ? "Google, Meta, autres médias" : "Google, Meta and other media", step: 1 },
  { key: "otherAcquisitionCosts", label: fr ? "Autres coûts d’acquisition ($)" : "Other acquisition costs ($)", hint: fr ? "Agence, outils, qualification, ventes et déplacements avant contrat" : "Agency, tools, qualification, sales time and pre-contract travel", step: 1 },
  { key: "leads", label: fr ? "Demandes reçues" : "Inquiries received", hint: fr ? "Contacts uniques attribués à cette campagne" : "Unique contacts attributed to this campaign", step: 1 },
  { key: "appointments", label: fr ? "Rendez-vous réalisés" : "Appointments attended", hint: fr ? "Rencontres réelles, non les appels manqués" : "Actual meetings, not missed calls", step: 1 },
  { key: "customers", label: fr ? "Nouveaux clients convertis" : "New customers won", hint: fr ? "Clients issus des mêmes rendez-vous, revenus réalisés" : "Customers from those same meetings, with realized revenue", step: 1 },
  { key: "averageRevenue", label: fr ? "Revenu moyen par client ($)" : "Average revenue per customer ($)", hint: fr ? "Montant réellement réalisé, hors taxes" : "Actual revenue earned, excluding sales tax", step: 1 },
  { key: "contributionMarginPercent", label: fr ? "Marge sur coûts directs (%)" : "Contribution margin (%)", hint: fr ? "Après matériaux, main-d’œuvre directe et autres coûts variables de réalisation; avant acquisition" : "After materials, direct labour and other variable job costs; before acquisition", step: 0.1, max: 100 },
];

const content = {
  fr: {
    title: "ROAS, CPA et ROI : calculer la rentabilité marketing de votre entreprise | UNPRO",
    description: "Calculez le ROAS, le coût d’acquisition client, le coût par rendez-vous et le seuil de rentabilité de vos campagnes de rénovation. Guide et calculateur pour entrepreneurs.",
    heading: "Calcul du ROAS : votre publicité est-elle vraiment rentable?",
    intro: "Un bon retour publicitaire ne veut pas nécessairement dire que vous faites de l’argent. Pour une entreprise de rénovation, le vrai résultat se mesure du premier contact jusqu’au contrat réalisé, après les coûts du chantier et de l’acquisition.",
    nav: ["Comprendre le ROAS", "Calculateur", "ROAS, CPA, CAC et ROI", "Réduire ses coûts", "Questions fréquentes"],
    sections: ["comprendre", "calculateur", "indicateurs", "optimiser", "faq"],
    faq: [
      ["Qu’est-ce qu’un bon ROAS pour un entrepreneur?", "Il n’existe pas de seuil universel. Le seuil minimal dépend de votre marge sur coûts directs et des autres coûts d’acquisition. Une marge de 25 % exige un ROAS de 4× juste pour couvrir les dépenses publicitaires si aucun autre coût d’acquisition n’existe; le seuil augmente lorsqu’il en existe."],
      ["Quelle différence entre le ROAS et le ROI?", "Le ROAS divise les revenus attribués aux publicités par la dépense publicitaire. Le ROI marketing présenté ici soustrait les coûts directs de réalisation et tous les coûts d’acquisition, puis divise le résultat par les coûts d’acquisition. Il ne représente pas le bénéfice net global de l’entreprise."],
      ["Comment calculer mon coût d’acquisition client (CAC)?", "Additionnez les coûts d’acquisition attribués à une campagne, puis divisez par le nombre de nouveaux clients gagnés dans cette même cohorte. Si aucun client ne se convertit, le CAC par client n’est pas calculable; la dépense demeure réelle."],
      ["Les rendez-vous exclusifs sont-ils des contrats garantis?", "Non. Clara peut qualifier les besoins d’un propriétaire, analyser la compatibilité avec vos services et réserver un rendez-vous exclusif selon vos disponibilités. Le client choisit son entrepreneur; aucun contrat ni rendement n’est garanti."],
      ["Que comprend l’activation UNPRO?", "Le paiement unique de 350 $ CA plus taxes comprend votre profil et 12 mois de présence IA sur UNPRO. Aucun nombre de rendez-vous n’est garanti avec l’activation de base. Les plans de rendez-vous sont distincts et leurs prix, droits et conditions sont présentés avant tout engagement."],
    ],
  },
  en: {
    title: "ROAS, CPA and ROI: calculate contractor marketing profitability | UNPRO",
    description: "Calculate advertising ROAS, customer acquisition cost, appointment cost and marketing break-even for your home services business. Guide and interactive calculator.",
    heading: "ROAS calculation: is your advertising actually profitable?",
    intro: "A strong return on ad spend does not necessarily mean you make money. For a contracting business, the real result runs from the first inquiry to earned job revenue, after job delivery and acquisition costs.",
    nav: ["Understand ROAS", "Calculator", "ROAS, CPA, CAC and ROI", "Reduce acquisition costs", "Frequently asked questions"],
    sections: ["understand", "calculator", "metrics", "optimize", "faq"],
    faq: [
      ["What is a good ROAS for a contractor?", "There is no universal target. Your minimum depends on contribution margin and other acquisition costs. A 25% margin requires 4× ROAS just to cover advertising spend when there are no other acquisition costs; the threshold rises when there are."],
      ["What is the difference between ROAS and ROI?", "ROAS divides attributed advertising revenue by ad spend. The marketing ROI shown here deducts direct job costs and all acquisition costs, then divides the remaining contribution by acquisition costs. It is not the company's overall net profit."],
      ["How do I calculate customer acquisition cost (CAC)?", "Add the acquisition costs attributed to a campaign and divide by the new customers won from that same cohort. If no customers convert, cost per acquired customer cannot be calculated; the spending is still real."],
      ["Are exclusive appointments guaranteed contracts?", "No. Clara can qualify a homeowner's project, assess fit with your services and book an exclusive appointment based on your availability. Homeowners choose their contractor; no contract or return is guaranteed."],
      ["What does UNPRO activation include?", "A one-time CAD $350 payment plus taxes includes your business profile and 12 months of AI presence on UNPRO. The base activation guarantees no appointment volume. Separate appointment plans have their own pricing, entitlements and terms, disclosed before commitment."],
    ],
  },
};

const initialValues = () => Object.fromEntries(Object.entries(DEFAULT_MARKETING_INPUTS).map(([key, value]) => [key, String(value)])) as Record<keyof MarketingInputs, string>;

export default function PageContractorRoas() {
  const { pathname } = useLocation();
  const fr = !pathname.startsWith("/en/");
  const { setLang } = useLanguage();
  const c = fr ? content.fr : content.en;
  const [values, setValues] = useState(initialValues);
  const definitions = fields(fr);
  const parsed = Object.fromEntries(definitions.map(({ key }) => [key, values[key].trim() === "" ? NaN : Number(values[key])])) as unknown as MarketingInputs;
  const result = calculateMarketingMetrics(parsed);
  const locale = fr ? "fr-CA" : "en-CA";
  const money = (n: number | null) => n === null ? "—" : new Intl.NumberFormat(locale, { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(n);
  const num = (n: number | null, suffix: string) => n === null ? "—" : new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n) + suffix;
  const canonical = origin + (fr ? FR_PATH : EN_PATH);
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Article", headline: c.heading, description: c.description, inLanguage: locale, mainEntityOfPage: canonical, author: { "@type": "Organization", name: "UNPRO", url: origin }, publisher: { "@type": "Organization", name: "UNPRO", url: origin } },
      { "@type": "FAQPage", mainEntity: c.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ],
  };
  const growth = fr ? "/croissance" : "/en/croissance";
  const button = "inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 py-3 text-center font-semibold text-primary-foreground transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";
  const section = "scroll-mt-28 space-y-5";
  const h2 = "text-2xl font-bold tracking-tight sm:text-3xl";
  const body = "leading-relaxed text-muted-foreground";

  return (
    <MainLayout hideMemorySection>
      <SeoHead title={c.title} description={c.description} canonical={canonical} frenchCanonical={origin + FR_PATH} englishCanonical={origin + EN_PATH} lang={fr ? "fr-CA" : "en-CA"} ogType="article" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <div lang={locale} className="bg-background text-foreground">
        <header className="border-b border-border bg-gradient-to-br from-primary/5 via-background to-primary/10">
          <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-16">
            <nav aria-label={fr ? "Fil d’Ariane" : "Breadcrumb"} className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <Link to="/entrepreneurs" className="text-muted-foreground hover:text-primary">{fr ? "Entrepreneurs" : "Contractors"} / {fr ? "Marketing" : "Marketing"}</Link>
              <Link to={fr ? EN_PATH : FR_PATH} onClick={() => setLang(fr ? "en" : "fr")} className="rounded-full border border-border bg-background px-4 py-2 font-semibold" aria-label={fr ? "Read this guide in English" : "Lire ce guide en français"}>{fr ? "English" : "Français"}</Link>
            </nav>
            <div className="mt-8 grid items-center gap-8 lg:grid-cols-[1.2fr_0.8fr]">
              <div>
                <p className="font-semibold uppercase tracking-widest text-primary text-sm">{fr ? "Marketing technique · Entrepreneurs" : "Marketing metrics · Contractors"}</p>
                <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">{c.heading}</h1>
                <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">{c.intro}</p>
                <a href={"#" + c.sections[1]} className={button + " mt-7"}>{fr ? "Calculer ma rentabilité" : "Calculate my profitability"} <span aria-hidden="true" className="ml-2">↓</span></a>
              </div>
              <div className="rounded-3xl border border-primary/20 bg-card p-6 shadow-sm sm:p-8">
                <p className="text-sm font-medium text-muted-foreground">{fr ? "Exemple fictif · 5 nouveaux clients" : "Illustrative example · 5 new customers"}</p>
                <div className="mt-3 flex flex-wrap items-baseline gap-3">
                  <strong className="text-6xl font-bold tracking-tight text-primary">15×</strong>
                  <span>{fr ? "ROAS publicitaire" : "advertising ROAS"}</span>
                </div>
                <dl className="mt-7 space-y-4 text-sm">
                  {[[fr ? "Revenus réalisés" : "Earned revenue", money(30000)], [fr ? "Coûts directs de réalisation" : "Direct job costs", money(21000)], [fr ? "Coûts d’acquisition totaux" : "Total acquisition costs", money(2400)]].map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-3 border-b border-border pb-3"><dt>{label}</dt><dd className="whitespace-nowrap font-semibold tabular-nums">{value}</dd></div>)}
                  <div className="flex flex-wrap items-baseline justify-between gap-2"><dt className="font-semibold">{fr ? "Contribution restante*" : "Remaining contribution*"}</dt><dd className="whitespace-nowrap text-2xl font-bold text-primary">{money(6600)}</dd></div>
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">{fr ? "*Avant frais fixes et impôts. Exemple pédagogique, aucun résultat UNPRO réel." : "*Before overhead and taxes. Illustration only, not an actual UNPRO result."}</p>
              </div>
            </div>
          </div>
        </header>
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:px-8 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-12">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <nav aria-label={fr ? "Sur cette page" : "On this page"} className="rounded-2xl border border-border bg-card p-4">
              <p className="mb-2 text-sm font-semibold">{fr ? "Sur cette page" : "On this page"}</p>
              {c.nav.map((label, i) => <a key={label} href={"#" + c.sections[i]} className="block rounded-lg px-2 py-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">{label}</a>)}
            </nav>
          </aside>
          <article className="min-w-0 space-y-14">
            <section id={c.sections[0]} className={section}>
              <h2 className={h2}>{fr ? "Qu’est-ce que le ROAS?" : "What is ROAS?"}</h2>
              <p className={body}>{fr ? "Le Return on Ad Spend (ROAS), ou retour sur les dépenses publicitaires, mesure les revenus attribués à vos publicités pour chaque dollar investi dans celles-ci. Il s’agit d’un ratio de revenus, pas d’un bénéfice." : "Return on ad spend (ROAS) measures revenue attributed to your ads for every dollar spent on those ads. It is a revenue ratio, not a measure of profit."}</p>
              <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
                <p className="text-sm font-semibold text-primary">{fr ? "Formule" : "Formula"}</p>
                <p className="mt-2 text-xl font-bold">{fr ? "ROAS = revenus attribués ÷ dépenses publicitaires" : "ROAS = attributed revenue ÷ advertising spend"}</p>
                <p className="mt-2 text-sm text-muted-foreground">{fr ? "Exemple : 30 000 $ de revenus pour 2 000 $ de publicité = 15×. Cela ne signifie pas 15 dollars de profit." : "Example: $30,000 in revenue from $2,000 in ads = 15×. That does not mean $15 of profit."}</p>
              </div>
              <p className={body}>{fr ? "En rénovation, un formulaire rempli en janvier peut mener à un contrat exécuté en avril. Comparez les demandes, les rendez-vous, les nouveaux clients et les revenus de la même cohorte. N’attribuez pas deux fois un contrat à Google et à Meta. Utilisez les revenus hors taxes réellement réalisés, plutôt que le montant de toutes les soumissions." : "In home services, a January inquiry may become a completed job in April. Compare inquiries, appointments, customers and revenue from the same cohort. Do not credit the same customer to both Google and Meta. Use actual revenue excluding sales tax, not the total value of all open quotes."}</p>
            </section>
            <section id={c.sections[1]} className={section}>
              <h2 className={h2}>{fr ? "Calculateur de rentabilité marketing" : "Marketing profitability calculator"}</h2>
              <p className={body}>{fr ? "Remplacez l’exemple fictif par vos chiffres. Les calculs sont effectués dans votre navigateur et ne sont pas soumis à UNPRO." : "Replace the illustration with your numbers. Calculations run in your browser and are not submitted to UNPRO."}</p>
              <div className="rounded-3xl border border-border bg-card p-5 sm:p-7">
                <div className="grid gap-4 sm:grid-cols-2">
                  {definitions.map(({ key, label, hint, step, max }) => <div key={key} className="min-w-0">
                    <label htmlFor={"metric-" + key} className="block text-sm font-semibold">{label}</label>
                    <input id={"metric-" + key} aria-describedby={"hint-" + key} className="mt-2 h-12 w-full rounded-xl border border-border bg-background px-3 text-base tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" type="number" inputMode={step === 1 ? "numeric" : "decimal"} min={0} step={step} max={max} value={values[key]} onChange={e => setValues(v => ({ ...v, [key]: e.target.value }))} />
                    <p id={"hint-" + key} className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
                  </div>)}
                </div>
                <button type="button" onClick={() => setValues(initialValues())} className="mt-5 min-h-11 rounded-lg px-3 text-sm font-semibold text-primary underline underline-offset-4">{fr ? "Réinitialiser l’exemple" : "Reset example"}</button>
                {!result ? <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">{fr ? "Vérifiez les champs : valeurs positives ou nulles, marge entre 0 et 100 %, clients ≤ rendez-vous ≤ demandes, et nombres de contacts entiers." : "Check the inputs: nonnegative values, margin between 0 and 100%, customers ≤ appointments ≤ inquiries, and whole-number contact counts."}</p> :
                  <div className="mt-6 space-y-4" aria-live="polite">
                    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
                      <p className="text-sm font-semibold">{fr ? "Contribution après acquisition" : "Contribution after acquisition"}</p>
                      <strong className={"mt-2 block text-4xl font-bold tabular-nums whitespace-nowrap " + (result.netContribution < 0 ? "text-destructive" : "text-primary")}>{money(result.netContribution)}</strong>
                      <p className="mt-2 text-sm text-muted-foreground">{fr ? "Avant frais fixes, impôts et coûts non saisis." : "Before overhead, taxes and costs not entered."}</p>
                    </div>
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {[
                        [fr ? "Revenus réalisés" : "Earned revenue", money(result.revenue)],
                        [fr ? "Coûts d’acquisition totaux" : "Total acquisition costs", money(result.acquisitionCost)],
                        ["ROAS", num(result.roas, "×")],
                        [fr ? "Coût publicitaire / demande (CPL)" : "Ad cost per inquiry (CPL)", money(result.costPerLead)],
                        [fr ? "Coût complet / rendez-vous" : "Full cost per appointment", money(result.costPerAppointment)],
                        [fr ? "Coût complet / nouveau client (CAC)" : "Full cost per new customer (CAC)", money(result.cac)],
                        [fr ? "ROI marketing (contribution)" : "Marketing ROI (contribution)", num(result.marketingRoi, " %")],
                        [fr ? "Taux de rendez-vous réalisé" : "Appointment attendance conversion", num(result.appointmentRate, " %")],
                        [fr ? "Conversion en client par rendez-vous" : "Customer conversion per appointment", num(result.closingRate, " %")],
                        [fr ? "ROAS minimal estimé*" : "Estimated break-even ROAS*", num(result.breakEvenRoas, "×")],
                        [fr ? "CAC d’équilibre théorique*" : "Theoretical break-even CAC*", money(result.breakEvenCac)],
                      ].map(([label, value]) => <div key={label} className="min-w-0 rounded-xl border border-border p-4"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums whitespace-nowrap">{value}</dd></div>)}
                    </dl>
                    <p className="text-xs leading-relaxed text-muted-foreground">{fr ? "— : ratio non calculable. Montants arrondis au dollar. *Seuils avant frais fixes et impôts, avec la marge et les coûts d’acquisition saisis; ils ne sont pas des objectifs de profit." : "—: ratio not available. Amounts rounded to the dollar. *Break-even before overhead and taxes, using the entered margin and acquisition costs; not profit targets."}</p>
                  </div>
                }
              </div>
            </section>
            <section id={c.sections[2]} className={section}>
              <h2 className={h2}>{fr ? "ROAS, CPA, CAC et ROI : quelle différence?" : "ROAS, CPA, CAC and ROI: what is the difference?"}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ["ROAS", fr ? "Revenus attribués ÷ dépenses publicitaires. Mesure l’efficacité publicitaire, sans les coûts de chantier." : "Attributed revenue ÷ ad spend. Measures ad efficiency, excluding job costs."],
                  ["CPA / CPL", fr ? "Dépenses ÷ actions définies (p. ex. demande). Un CPA ne dit rien si l’action mesurée n’est pas précisée." : "Spend ÷ specified actions (e.g. inquiries). A CPA is meaningless without defining the action."],
                  ["CAC", fr ? "Tous les coûts d’acquisition ÷ nouveaux clients. Inclut les démarches de vente et les frais attribués à la cohorte." : "All acquisition costs ÷ new customers. Includes attributable sales effort and related costs."],
                  ["ROI marketing", fr ? "(Contribution avant marketing − coûts d’acquisition) ÷ coûts d’acquisition × 100. Tient compte de la marge directe, mais pas des frais fixes non saisis." : "(Contribution before marketing − acquisition costs) ÷ acquisition costs × 100. Accounts for direct margin, but not unentered overhead."],
                ].map(([label, text]) => <div key={label} className="rounded-2xl border border-border bg-card p-5"><h3 className="text-lg font-bold text-primary">{label}</h3><p className={"mt-2 " + body}>{text}</p></div>)}
              </div>
              <h3 className="text-xl font-semibold">{fr ? "Deux campagnes, deux résultats très différents" : "Two campaigns, very different results"}</h3>
              <p className={body}>{fr ? "Exemple fictif, à budget publicitaire identique de 2 000 $ et à panier moyen de 6 000 $. Le coût d’une demande est un mauvais arbitre lorsqu’on ignore sa conversion." : "Illustrative example, same $2,000 ad budget and $6,000 average revenue. Cost per inquiry alone is a poor decision metric when conversion is ignored."}</p>
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 text-sm">
                  <span></span><strong className="text-center">{fr ? "Campagne A" : "Campaign A"}</strong><strong className="text-center text-primary">{fr ? "Campagne B" : "Campaign B"}</strong>
                  {[[fr ? "Demandes" : "Inquiries", "40", "20"], [fr ? "Coût / demande" : "Cost / inquiry", money(50), money(100)], [fr ? "Rendez-vous" : "Appointments", "10", "15"], [fr ? "Nouveaux clients" : "New customers", "2", "5"], [fr ? "Coût publicitaire / nouveau client" : "Ad cost / new customer", money(1000), money(400)], ["ROAS", "6×", "15×"]].map(([label, a, b]) => <div key={label} className="contents"><span className="border-t border-border py-3 text-muted-foreground">{label}</span><span className="border-t border-border py-3 text-center font-semibold">{a}</span><span className="border-t border-border py-3 text-center font-semibold text-primary">{b}</span></div>)}
                </div>
                <p className="mt-4 text-sm font-medium">{fr ? "La demande de la campagne B coûte deux fois plus cher, mais son coût publicitaire par client est 60 % inférieur. Une demande bon marché n’est pas nécessairement une occasion rentable." : "Campaign B's inquiries cost twice as much, yet its ad-only cost per customer is 60% lower. A cheap inquiry is not necessarily a profitable opportunity."}</p>
              </div>
            </section>
            <section id={c.sections[3]} className={section}>
              <h2 className={h2}>{fr ? "Comment réduire le coût d’acquisition en rénovation?" : "How can contractors reduce acquisition costs?"}</h2>
              <div className="space-y-4">
                {[
                  [fr ? "Qualifiez avant de vous déplacer." : "Qualify before you travel.", fr ? "Vérifiez la spécialité, la zone de service, le besoin, le budget approximatif et l’échéancier. Une visite sans compatibilité ajoute du temps et des dépenses." : "Check trade, service area, project fit, approximate budget and timeline. An unsuitable site visit adds time and cost."],
                  [fr ? "Mesurez les rendez-vous réalisés, pas simplement les formulaires." : "Measure appointments attended, not just forms.", fr ? "Les formulaires dupliqués, les demandes injoignables et les rendez-vous manqués ne sont pas des contrats. Suivez le parcours jusqu’au client réel." : "Duplicate forms, unreachable inquiries and no-shows are not contracts. Track the journey to the actual customer."],
                  [fr ? "Optimisez votre capacité." : "Optimize capacity.", fr ? "Regroupez les rendez-vous par territoire et disponibilité, puis comparez les résultats par service et par source. Un petit entrepreneur n’a pas les mêmes besoins qu’une équipe de dix vendeurs." : "Group appointments by service area and availability, then compare by trade and source. A small operator has different needs from a ten-person sales team."],
                  [fr ? "Fixez votre seuil avant d’investir." : "Set your threshold before investing.", fr ? "Le ROAS minimal = coût d’acquisition total ÷ (dépenses publicitaires × marge en décimal). À 30 % de marge, 2 000 $ d’annonces et 400 $ d’autres coûts d’acquisition, le seuil est de 4×, avant frais fixes." : "Minimum ROAS equals total acquisition cost divided by (ad spend × decimal margin). With a 30% margin, $2,000 in ads and $400 in other acquisition costs, break-even is 4× before overhead."],
                ].map(([heading, text]) => <div key={heading} className="border-l-2 border-primary/40 pl-4"><h3 className="font-semibold">{heading}</h3><p className={"mt-1.5 " + body}>{text}</p></div>)}
              </div>
              <div className="rounded-3xl border border-primary/30 bg-primary/5 p-6 sm:p-8">
                <h3 className="text-2xl font-bold">{fr ? "Moins de prospection. Plus de rencontres pertinentes." : "Less prospecting. More relevant appointments."}</h3>
                <p className="mt-3 leading-relaxed">{fr ? "Avec UNPRO, Clara aide à trouver des propriétaires, qualifier leurs projets, analyser leurs besoins et la compatibilité avec votre entreprise, puis organiser des rendez-vous exclusifs selon vos disponibilités. Vous restez libre de conclure les contrats, et le client reste libre de choisir." : "With UNPRO, Clara helps find homeowners, qualify their projects, assess needs and compatibility with your business, and arrange exclusive appointments around your availability. You remain in control of sales, and the homeowner chooses the contractor."}</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link to={growth} className={button}>{fr ? "Évaluer mes besoins en rendez-vous" : "Assess my appointment needs"}</Link>
                  <Link to="/entrepreneurs" onClick={() => setLang(fr ? "fr" : "en")} className="inline-flex min-h-12 items-center justify-center rounded-full border border-primary/30 bg-background px-5 py-3 text-center font-semibold">{fr ? "Découvrir UNPRO" : "Explore UNPRO"}</Link>
                </div>
                <p className="mt-4 text-xs text-muted-foreground">{fr ? <><span className="whitespace-nowrap font-semibold">350&nbsp;$ CA</span> + taxes : profil et 12 mois de présence IA sur UNPRO. L’activation de base ne garantit aucun rendez-vous. Plans et droits distincts, conditions avant engagement. Aucun contrat ni rendement garanti.</> : <><span className="whitespace-nowrap font-semibold">CAD $350</span> + tax: profile and 12 months of AI presence on UNPRO. No appointments guaranteed by base activation. Separate plans, entitlements and terms before commitment. No contracts or returns guaranteed.</>}</p>
              </div>
            </section>
            <section id={c.sections[4]} className={section}>
              <h2 className={h2}>{fr ? "Questions fréquentes" : "Frequently asked questions"}</h2>
              <div className="divide-y divide-border rounded-2xl border border-border bg-card px-5">
                {c.faq.map(([q, a]) => <details key={q} className="py-4"><summary className="cursor-pointer font-semibold">{q}</summary><p className={"mt-3 " + body}>{a}</p></details>)}
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-primary">
                <Link to={fr ? "/alternatives/google-ads" : "/en/alternatives/google-ads"} className="underline underline-offset-4">{fr ? "Alternative à Google Ads" : "Google Ads alternative"}</Link>
                <Link to={fr ? "/alternatives/achat-de-leads" : "/en/alternatives/buying-leads"} className="underline underline-offset-4">{fr ? "Alternative aux leads partagés" : "Alternative to buying leads"}</Link>
              </div>
            </section>
          </article>
        </div>
      </div>
    </MainLayout>
  );
}
