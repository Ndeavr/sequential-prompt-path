/** Calculator definitions for the single-metric guides. Everything runs in the browser; nothing is sent or recorded. */
import { calculateCac, calculateConversion, calculateCpa, calculateMarketingRoi, type CpaAction } from "@/lib/contractorMarketingMetrics";
import type { GuideId, GuideLang } from "./contractorMarketingGuides";

type L = Record<GuideLang, string>;
export type Unit = "money" | "percent" | "count" | "decimal";
export interface CalcField {
  key: string; label: L; hint: L; defaultValue: string;
  kind: "money" | "count" | "percent" | "hours" | "select";
  options?: { value: string; label: L }[];
  scenario?: boolean;
}
export interface CalcRow { label: L; value: number | null; unit: Unit; signed?: boolean }
export interface CalcResult { primary: CalcRow & { note: L; negative?: boolean }; rows: CalcRow[]; scenario: { rows: CalcRow[]; note: L } }
export interface GuideCalculator { fields: CalcField[]; invalid: L; compute: (values: Record<string, string>) => CalcResult | null }

const n = (values: Record<string, string>, key: string) => (values[key] ?? "").trim() === "" ? NaN : Number(values[key]);
const actionLabels: Record<CpaAction, L> = {
  lead: { fr: "demande", en: "inquiry" },
  appointment: { fr: "rendez-vous réalisé", en: "attended appointment" },
  customer: { fr: "nouveau client", en: "new customer" },
};

export const MARKETING_CALCULATORS: Record<Exclude<GuideId, "roas">, GuideCalculator> = {
  cpa: {
    fields: [
      { key: "action", kind: "select", defaultValue: "appointment", label: { fr: "Action mesurée", en: "Action measured" }, hint: { fr: "L’action dont vous voulez connaître le coût", en: "The action whose cost you want to know" },
        options: [
          { value: "lead", label: { fr: "Demande reçue", en: "Inquiry received" } },
          { value: "appointment", label: { fr: "Rendez-vous réalisé", en: "Attended appointment" } },
          { value: "customer", label: { fr: "Nouveau client", en: "New customer" } },
        ] },
      { key: "adSpend", kind: "money", defaultValue: "2000", label: { fr: "Dépenses publicitaires ($)", en: "Ad spend ($)" }, hint: { fr: "Annonces de la campagne, hors taxes", en: "Campaign ads, excluding sales tax" } },
      { key: "leads", kind: "count", defaultValue: "40", label: { fr: "Demandes reçues", en: "Inquiries received" }, hint: { fr: "Contacts uniques attribués à la campagne", en: "Unique contacts attributed to the campaign" } },
      { key: "appointments", kind: "count", defaultValue: "20", label: { fr: "Rendez-vous réalisés", en: "Appointments attended" }, hint: { fr: "Rencontres tenues, issues de ces demandes", en: "Meetings held, from those inquiries" } },
      { key: "customers", kind: "count", defaultValue: "5", label: { fr: "Nouveaux clients", en: "New customers" }, hint: { fr: "Contrats conclus, issus de ces rendez-vous", en: "Contracts concluded, from those appointments" } },
      { key: "scenarioActions", kind: "count", defaultValue: "25", scenario: true, label: { fr: "Hypothèse\u00a0: actions pour la même dépense", en: "Hypothesis: actions for the same spend" }, hint: { fr: "Nombre d’actions que vous voulez comparer", en: "The number of actions you want to compare" } },
    ],
    invalid: { fr: "Vérifiez les champs\u00a0: montants positifs ou nuls, nombres entiers, clients ≤ rendez-vous ≤ demandes.", en: "Check the inputs: nonnegative amounts, whole numbers, customers ≤ appointments ≤ inquiries." },
    compute(values) {
      const action = (values.action ?? "") as CpaAction;
      const r = calculateCpa({ adSpend: n(values, "adSpend"), leads: n(values, "leads"), appointments: n(values, "appointments"), customers: n(values, "customers"), scenarioActions: n(values, "scenarioActions"), action });
      if (!r) return null;
      const a = actionLabels[action];
      return {
        primary: { label: { fr: "CPA par " + a.fr, en: "CPA per " + a.en }, value: r.cpa, unit: "money", note: { fr: "Publicité seulement. Les autres coûts d’acquisition entrent dans le CAC.", en: "Advertising only. Other acquisition costs belong in CAC." } },
        rows: [
          { label: { fr: "Actions comptées", en: "Actions counted" }, value: r.actions, unit: "count" },
          { label: { fr: "Coût par demande (CPL)", en: "Cost per inquiry (CPL)" }, value: r.costPerLead, unit: "money" },
          { label: { fr: "Coût par rendez-vous réalisé", en: "Cost per attended appointment" }, value: r.costPerAppointment, unit: "money" },
          { label: { fr: "Coût publicitaire par client", en: "Ad cost per customer" }, value: r.costPerCustomer, unit: "money" },
        ],
        scenario: {
          rows: [
            { label: { fr: "CPA hypothétique", en: "Hypothetical CPA" }, value: r.scenarioCpa, unit: "money" },
            { label: { fr: "Écart avec le CPA actuel", en: "Difference from current CPA" }, value: r.scenarioChange, unit: "money", signed: true },
          ],
          note: { fr: "Hypothèse à dépense identique. Rien n’indique que ce nombre d’actions sera atteint.", en: "Hypothesis at identical spend. Nothing indicates this number of actions will be reached." },
        },
      };
    },
  },
  cac: {
    fields: [
      { key: "adSpend", kind: "money", defaultValue: "2000", label: { fr: "Publicité ($)", en: "Advertising ($)" }, hint: { fr: "Annonces, imprimés, affichage", en: "Ads, print, signage" } },
      { key: "toolCosts", kind: "money", defaultValue: "150", label: { fr: "Outils ($)", en: "Tools ($)" }, hint: { fr: "Logiciels, suivi d’appels, site Web", en: "Software, call tracking, website" } },
      { key: "agencyFees", kind: "money", defaultValue: "500", label: { fr: "Agence et sous-traitance ($)", en: "Agency and outsourcing ($)" }, hint: { fr: "Honoraires de gestion et de création", en: "Management and creative fees" } },
      { key: "qualificationCosts", kind: "money", defaultValue: "200", label: { fr: "Qualification des demandes ($)", en: "Inquiry qualification ($)" }, hint: { fr: "Réponse, rappels et tri", en: "Answering, call backs and sorting" } },
      { key: "salesHours", kind: "hours", defaultValue: "20", label: { fr: "Temps de vente (heures)", en: "Sales time (hours)" }, hint: { fr: "Visites, soumissions et relances", en: "Visits, quotes and follow-ups" } },
      { key: "hourlyCost", kind: "money", defaultValue: "45", label: { fr: "Coût horaire du temps de vente ($)", en: "Hourly cost of sales time ($)" }, hint: { fr: "Coût réel ou de remplacement", en: "Actual or replacement cost" } },
      { key: "travelCosts", kind: "money", defaultValue: "250", label: { fr: "Déplacements avant contrat ($)", en: "Pre-contract travel ($)" }, hint: { fr: "Kilométrage et frais de route", en: "Mileage and road expenses" } },
      { key: "customers", kind: "count", defaultValue: "5", label: { fr: "Nouveaux clients", en: "New customers" }, hint: { fr: "Clients issus de cette même période", en: "Customers from that same period" } },
      { key: "scenarioCustomers", kind: "count", defaultValue: "8", scenario: true, label: { fr: "Hypothèse\u00a0: clients pour les mêmes coûts", en: "Hypothesis: customers for the same costs" }, hint: { fr: "Nombre de clients que vous voulez comparer", en: "The number of customers you want to compare" } },
    ],
    invalid: { fr: "Vérifiez les champs\u00a0: montants et heures positifs ou nuls, nombres de clients entiers.", en: "Check the inputs: nonnegative amounts and hours, whole numbers of customers." },
    compute(values) {
      const r = calculateCac({ adSpend: n(values, "adSpend"), toolCosts: n(values, "toolCosts"), agencyFees: n(values, "agencyFees"), qualificationCosts: n(values, "qualificationCosts"), salesHours: n(values, "salesHours"), hourlyCost: n(values, "hourlyCost"), travelCosts: n(values, "travelCosts"), customers: n(values, "customers"), scenarioCustomers: n(values, "scenarioCustomers") });
      if (!r) return null;
      return {
        primary: { label: { fr: "CAC par nouveau client", en: "CAC per new customer" }, value: r.cac, unit: "money", note: { fr: "Tous les coûts saisis, hors taxes, avant coûts de réalisation du chantier.", en: "All costs entered, excluding sales tax, before job delivery costs." } },
        rows: [
          { label: { fr: "Coûts d’acquisition totaux", en: "Total acquisition costs" }, value: r.totalCost, unit: "money" },
          { label: { fr: "Dont temps de vente", en: "Of which sales time" }, value: r.salesCost, unit: "money" },
          { label: { fr: "Coût publicitaire seul par client", en: "Ad-only cost per customer" }, value: r.adOnlyCostPerCustomer, unit: "money" },
          { label: { fr: "Part du CAC hors publicité", en: "Share of CAC outside advertising" }, value: r.nonAdSharePercent, unit: "percent" },
        ],
        scenario: {
          rows: [
            { label: { fr: "CAC hypothétique", en: "Hypothetical CAC" }, value: r.scenarioCac, unit: "money" },
            { label: { fr: "Écart avec le CAC actuel", en: "Difference from current CAC" }, value: r.scenarioChange, unit: "money", signed: true },
          ],
          note: { fr: "Hypothèse à coûts identiques. Rien n’indique que ce nombre de clients sera atteint.", en: "Hypothesis at identical costs. Nothing indicates this number of customers will be reached." },
        },
      };
    },
  },
  roi: {
    fields: [
      { key: "realizedRevenue", kind: "money", defaultValue: "30000", label: { fr: "Revenus réellement réalisés ($)", en: "Revenue actually earned ($)" }, hint: { fr: "Contrats exécutés de la cohorte, hors taxes", en: "Completed jobs from the cohort, excluding sales tax" } },
      { key: "contributionMarginPercent", kind: "percent", defaultValue: "30", label: { fr: "Marge sur coûts directs (%)", en: "Contribution margin (%)" }, hint: { fr: "Après matériaux, main-d’œuvre directe et coûts variables", en: "After materials, direct labour and variable costs" } },
      { key: "acquisitionCosts", kind: "money", defaultValue: "4000", label: { fr: "Coûts d’acquisition totaux ($)", en: "Total acquisition costs ($)" }, hint: { fr: "Publicité, outils, agence, temps de vente, déplacements", en: "Advertising, tools, agency, sales time, travel" } },
      { key: "scenarioRevenue", kind: "money", defaultValue: "24000", scenario: true, label: { fr: "Hypothèse\u00a0: revenus réalisés ($)", en: "Hypothesis: earned revenue ($)" }, hint: { fr: "Autre niveau de revenus, aux mêmes coûts", en: "Another revenue level, at the same costs" } },
    ],
    invalid: { fr: "Vérifiez les champs\u00a0: montants positifs ou nuls et marge entre 0 et 100\u00a0%.", en: "Check the inputs: nonnegative amounts and a margin between 0 and 100%." },
    compute(values) {
      const r = calculateMarketingRoi({ realizedRevenue: n(values, "realizedRevenue"), contributionMarginPercent: n(values, "contributionMarginPercent"), acquisitionCosts: n(values, "acquisitionCosts"), scenarioRevenue: n(values, "scenarioRevenue") });
      if (!r) return null;
      return {
        primary: { label: { fr: "ROI marketing (contribution)", en: "Marketing ROI (contribution)" }, value: r.roiPercent, unit: "percent", negative: r.netContribution < 0, note: { fr: "Avant frais fixes et impôts. Ce n’est pas le bénéfice net de l’entreprise.", en: "Before overhead and taxes. This is not the company's net profit." } },
        rows: [
          { label: { fr: "Résultat net de contribution", en: "Net contribution" }, value: r.netContribution, unit: "money" },
          { label: { fr: "Contribution avant acquisition", en: "Contribution before acquisition" }, value: r.contribution, unit: "money" },
          { label: { fr: "Revenus pour couvrir l’acquisition (seuil)", en: "Revenue needed to cover acquisition (break-even)" }, value: r.breakEvenRevenue, unit: "money" },
          { label: { fr: "Revenus par dollar d’acquisition", en: "Revenue per acquisition dollar" }, value: r.revenuePerAcquisitionDollar, unit: "decimal" },
        ],
        scenario: {
          rows: [
            { label: { fr: "ROI hypothétique", en: "Hypothetical ROI" }, value: r.scenarioRoiPercent, unit: "percent" },
            { label: { fr: "Résultat net hypothétique", en: "Hypothetical net contribution" }, value: r.scenarioNetContribution, unit: "money" },
          ],
          note: { fr: "Hypothèse à marge et à coûts identiques. Ce n’est pas un résultat attendu.", en: "Hypothesis at identical margin and costs. It is not an expected result." },
        },
      };
    },
  },
  conversion: {
    fields: [
      { key: "contacts", kind: "count", defaultValue: "40", label: { fr: "Contacts reçus", en: "Contacts received" }, hint: { fr: "Personnes uniques, sans doublons", en: "Unique people, no duplicates" } },
      { key: "appointments", kind: "count", defaultValue: "20", label: { fr: "Rendez-vous réalisés", en: "Appointments attended" }, hint: { fr: "Rencontres tenues, issues de ces contacts", en: "Meetings held, from those contacts" } },
      { key: "customers", kind: "count", defaultValue: "5", label: { fr: "Nouveaux clients", en: "New customers" }, hint: { fr: "Contrats conclus, issus de ces rendez-vous", en: "Contracts concluded, from those appointments" } },
      { key: "targetAppointmentRate", kind: "percent", defaultValue: "60", scenario: true, label: { fr: "Hypothèse\u00a0: taux de rendez-vous (%)", en: "Hypothesis: appointment rate (%)" }, hint: { fr: "Part des contacts qui deviendrait un rendez-vous réalisé", en: "Share of contacts that would become an attended appointment" } },
      { key: "monthlyCapacity", kind: "count", defaultValue: "22", scenario: true, label: { fr: "Capacité en rendez-vous pour la période", en: "Appointment capacity for the period" }, hint: { fr: "Nombre maximal de rencontres que vous pouvez tenir", en: "The most meetings you can hold" } },
    ],
    invalid: { fr: "Vérifiez les champs\u00a0: nombres entiers positifs ou nuls, clients ≤ rendez-vous ≤ contacts, taux entre 0 et 100\u00a0%.", en: "Check the inputs: nonnegative whole numbers, customers ≤ appointments ≤ contacts, rate between 0 and 100%." },
    compute(values) {
      const r = calculateConversion({ contacts: n(values, "contacts"), appointments: n(values, "appointments"), customers: n(values, "customers"), targetAppointmentRate: n(values, "targetAppointmentRate"), monthlyCapacity: n(values, "monthlyCapacity") });
      if (!r) return null;
      return {
        primary: { label: { fr: "Conversion des contacts en nouveaux clients", en: "Contacts to new customers" }, value: r.overallRate, unit: "percent", note: { fr: "Taux de bout en bout, pour la même cohorte de contacts.", en: "End-to-end rate, for the same cohort of contacts." } },
        rows: [
          { label: { fr: "Contacts → rendez-vous réalisés", en: "Contacts → attended appointments" }, value: r.appointmentRate, unit: "percent" },
          { label: { fr: "Rendez-vous → nouveaux clients", en: "Appointments → new customers" }, value: r.closingRate, unit: "percent" },
          { label: { fr: "Contacts perdus avant le rendez-vous", en: "Contacts lost before the appointment" }, value: r.lostBeforeAppointment, unit: "count" },
          { label: { fr: "Rendez-vous sans contrat", en: "Appointments without a contract" }, value: r.lostAfterAppointment, unit: "count" },
        ],
        scenario: {
          rows: [
            { label: r.capacityLimited ? { fr: "Rendez-vous hypothétiques (plafonnés à votre capacité)", en: "Hypothetical appointments (capped at your capacity)" } : { fr: "Rendez-vous hypothétiques", en: "Hypothetical appointments" }, value: r.scenarioAppointments, unit: "count" },
            { label: { fr: "Écart en rendez-vous", en: "Difference in appointments" }, value: r.scenarioAppointmentChange, unit: "count", signed: true },
            { label: { fr: "Clients hypothétiques, au taux de signature actuel", en: "Hypothetical customers, at the current closing rate" }, value: r.scenarioCustomers, unit: "decimal" },
          ],
          note: { fr: "Hypothèse de travail, limitée à votre capacité. Elle suppose un taux de signature inchangé et ne constitue pas une prévision.", en: "Working hypothesis, limited to your capacity. It assumes an unchanged closing rate and is not a forecast." },
        },
      };
    },
  },
};
