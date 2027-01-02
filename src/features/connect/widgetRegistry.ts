/**
 * UNPRO Connect — single registry of the public calculators that can be added to another website.
 * No React and no asset import here: the prerender and sitemap scripts read this file too.
 * A widget never carries its own formula: the embed renders the existing calculator.
 */
export type WidgetLang = "fr" | "en";
export type WidgetAudience = "homeowner" | "contractor";
export const WIDGET_IDS = ["tax-qc", "grants", "attic-grant", "renovation", "roas", "ad-cost", "heat-pump-revenue"] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];

export const PUBLIC_ORIGIN = "https://unpro.ca";
export const CONNECT_CATALOG_PATHS: Record<WidgetLang, string> = { fr: "/widgets", en: "/en/widgets" };

/** Ad-cost calculator variants: channel → the guide that hosts it. Checked against the guide data in tests. */
export const AD_COST_CHANNELS = {
  "google-ads": { fr: "/alternatives/google-ads", en: "/en/alternatives/google-ads" },
  "meta-ads": { fr: "/alternatives/meta-ads", en: "/en/alternatives/meta-ads" },
  agency: { fr: "/alternatives/agence-marketing", en: "/en/alternatives/marketing-agency" },
  "lead-buying": { fr: "/alternatives/achat-de-leads", en: "/en/alternatives/buying-leads" },
  "sales-rep": { fr: "/alternatives/representant-commercial", en: "/en/alternatives/sales-rep" },
} as const;
export type AdCostChannel = keyof typeof AD_COST_CHANNELS;
export const isAdCostChannel = (value: string | null | undefined): value is AdCostChannel =>
  !!value && Object.prototype.hasOwnProperty.call(AD_COST_CHANNELS, value);

export interface WidgetDef {
  id: WidgetId;
  audience: WidgetAudience;
  /** Languages the existing calculator really offers. */
  langs: readonly WidgetLang[];
  /** Original calculator page: stays the canonical address. */
  source: Record<WidgetLang, string>;
  /** Suggested frame height (px) when the host page cannot resize it. */
  height: number;
  maxWidth: number;
  copy: Record<WidgetLang, { name: string; summary: string }>;
}

export const WIDGETS: Record<WidgetId, WidgetDef> = {
  "tax-qc": {
    id: "tax-qc", audience: "homeowner", langs: ["fr", "en"], height: 820, maxWidth: 720,
    source: { fr: "/calculateur-taxes-quebec", en: "/calculateur-taxes-quebec" },
    copy: {
      fr: { name: "Calculateur de taxes Québec (TPS/TVQ)", summary: "Montant avant taxes ou taxes incluses : TPS, TVQ et total." },
      en: { name: "Quebec sales tax calculator (GST/QST)", summary: "Before-tax or tax-included amount: GST, QST and total." },
    },
  },
  grants: {
    id: "grants", audience: "homeowner", langs: ["fr"], height: 1500, maxWidth: 1040,
    source: { fr: "/calculateur-subventions", en: "/calculateur-subventions" },
    copy: {
      fr: { name: "Calculateur d’aides à la rénovation", summary: "Estimation indicative des aides Rénoclimat et LogisVert selon vos travaux." },
      en: { name: "Renovation grant calculator (French only)", summary: "Indicative Rénoclimat and LogisVert estimate for planned work. Offered in French." },
    },
  },
  "attic-grant": {
    id: "attic-grant", audience: "homeowner", langs: ["fr", "en"], height: 1250, maxWidth: 860,
    source: { fr: "/subventions/renoclimat", en: "/en/renoclimat" },
    copy: {
      fr: { name: "Calculateur d’isolation d’entretoit", summary: "Superficie, valeur R actuelle et cible : aide Rénoclimat indicative." },
      en: { name: "Attic insulation calculator", summary: "Area, current and target R-value: indicative Rénoclimat assistance." },
    },
  },
  renovation: {
    id: "renovation", audience: "homeowner", langs: ["fr"], height: 1300, maxWidth: 820,
    source: { fr: "/calculateur-renovation", en: "/calculateur-renovation" },
    copy: {
      fr: { name: "Estimateur de coûts de rénovation", summary: "Trois étapes : projet, dimensions, fourchette de coûts indicative." },
      en: { name: "Renovation cost estimator (French only)", summary: "Three steps: project, dimensions, indicative cost range. Offered in French." },
    },
  },
  roas: {
    id: "roas", audience: "contractor", langs: ["fr", "en"], height: 1500, maxWidth: 860,
    source: { fr: "/entrepreneurs/marketing/roas", en: "/en/contractors/marketing/roas" },
    copy: {
      fr: { name: "Calculateur de rentabilité marketing (ROAS)", summary: "ROAS, coût par rendez-vous, coût par client et contribution." },
      en: { name: "Marketing profitability calculator (ROAS)", summary: "ROAS, cost per appointment, cost per customer and contribution." },
    },
  },
  "ad-cost": {
    id: "ad-cost", audience: "contractor", langs: ["fr", "en"], height: 1350, maxWidth: 860,
    source: AD_COST_CHANNELS["google-ads"],
    copy: {
      fr: { name: "Coût réel par rendez-vous et par client", summary: "Publicité, honoraires et temps commercial ramenés à un coût par client." },
      en: { name: "Real cost per appointment and per client", summary: "Ads, fees and sales time turned into a cost per client." },
    },
  },
  "heat-pump-revenue": {
    id: "heat-pump-revenue", audience: "contractor", langs: ["fr", "en"], height: 1500, maxWidth: 1100,
    source: { fr: "/entrepreneurs/thermopompes", en: "/entrepreneurs/thermopompes" },
    copy: {
      fr: { name: "Simulateur de revenus — thermopompes", summary: "Objectif, panier moyen et taux de conversion : rendez-vous nécessaires." },
      en: { name: "Heat pump revenue simulator", summary: "Target, average ticket and conversion rate: appointments needed." },
    },
  },
};

export const isWidgetId = (value: string | undefined): value is WidgetId =>
  !!value && (WIDGET_IDS as readonly string[]).includes(value);

/** Language actually served for a widget: the requested one, or French when there is no English version. */
export const widgetLang = (id: WidgetId, lang: WidgetLang): WidgetLang => (WIDGETS[id].langs.includes(lang) ? lang : "fr");

export function widgetSourcePath(id: WidgetId, lang: WidgetLang, variant?: string | null): string {
  const served = widgetLang(id, lang);
  if (id === "ad-cost" && isAdCostChannel(variant)) return AD_COST_CHANNELS[variant][served];
  return WIDGETS[id].source[served];
}

export function embedPath(id: WidgetId, lang: WidgetLang, variant?: string | null): string {
  const served = widgetLang(id, lang);
  const query = id === "ad-cost" && isAdCostChannel(variant) && variant !== "google-ads" ? `?canal=${variant}` : "";
  return `${served === "en" ? "/en" : ""}/embed/${id}${query}`;
}

export type ReferralContent = "attribution" | "clara" | "link" | "continue";
/** Adds non-personal referral tags. Only same-site paths are accepted. */
export function withReferral(path: string, id: WidgetId, content: ReferralContent): string {
  // A single leading slash only: "//host" and "/\\host" would leave the site.
  const parsed = new URL(/^\/(?![/\\])/.test(path) ? path : "/", PUBLIC_ORIGIN);
  const url = parsed.origin === PUBLIC_ORIGIN ? parsed : new URL("/", PUBLIC_ORIGIN);
  url.searchParams.set("utm_source", "unpro_connect");
  url.searchParams.set("utm_medium", "widget");
  url.searchParams.set("utm_campaign", id);
  url.searchParams.set("utm_content", content);
  return url.toString();
}

// ─── Platforms ───────────────────────────────────────────────────────────────
export const PLATFORM_IDS = ["wordpress", "wix", "shopify", "squarespace", "webflow", "godaddy", "html"] as const;
export type PlatformId = (typeof PLATFORM_IDS)[number];
export const isPlatformId = (value: string | undefined): value is PlatformId =>
  !!value && (PLATFORM_IDS as readonly string[]).includes(value);

export interface PlatformDef {
  id: PlatformId;
  label: string;
  /** False where the platform shows pasted code in its own fixed-size box: the height is then set by hand. */
  autoResize: boolean;
  copy: Record<WidgetLang, { where: string; steps: string[]; limits: string }>;
}

export const PLATFORMS: Record<PlatformId, PlatformDef> = {
  wordpress: {
    id: "wordpress", label: "WordPress", autoResize: true,
    copy: {
      fr: {
        where: "Bloc « HTML personnalisé »",
        steps: ["Ouvrez la page ou l’article dans l’éditeur.", "Ajoutez un bloc et choisissez « HTML personnalisé ».", "Collez le code, puis cliquez sur « Aperçu » pour vérifier.", "Mettez la page à jour."],
        limits: "Sur WordPress.com, les forfaits sans extensions retirent les cadres et les scripts : le calculateur ne s’affichera pas. Sur un site auto-hébergé, il faut un compte autorisé à publier du HTML non filtré (administrateur ou éditeur).",
      },
      en: {
        where: "“Custom HTML” block",
        steps: ["Open the page or post in the editor.", "Add a block and choose “Custom HTML”.", "Paste the code, then click “Preview” to check it.", "Update the page."],
        limits: "On WordPress.com, plans without plugins strip frames and scripts, so the calculator will not appear. On a self-hosted site, the account must be allowed to publish unfiltered HTML (administrator or editor).",
      },
    },
  },
  wix: {
    id: "wix", label: "Wix", autoResize: false,
    copy: {
      fr: {
        where: "Élément « Intégrer du HTML »",
        steps: ["Dans l’éditeur, cliquez sur « Ajouter des éléments », puis « Intégrer du code » et « Intégrer du HTML ».", "Choisissez « Code », collez le code et cliquez sur « Mettre à jour ».", "Étirez la boîte à la largeur de la page et à la hauteur indiquée ci-dessous.", "Publiez le site."],
        limits: "Wix affiche le code dans sa propre boîte de taille fixe : la hauteur ne s’ajuste pas seule. Réglez-la aussi dans l’éditeur mobile. Ce code ne modifie pas le référencement de votre site.",
      },
      en: {
        where: "“Embed HTML” element",
        steps: ["In the editor, click “Add Elements”, then “Embed Code” and “Embed HTML”.", "Choose “Code”, paste the code and click “Update”.", "Stretch the box to the page width and to the height shown below.", "Publish the site."],
        limits: "Wix shows the code in its own fixed-size box, so the height does not adjust by itself. Set it in the mobile editor too. This code does not change your site’s search ranking.",
      },
    },
  },
  shopify: {
    id: "shopify", label: "Shopify", autoResize: true,
    copy: {
      fr: {
        where: "Section ou bloc « Liquid personnalisé »",
        steps: ["Ouvrez Boutique en ligne › Thèmes › Personnaliser.", "Choisissez la page, puis « Ajouter une section » (ou un bloc) et « Liquid personnalisé ».", "Collez le code dans le champ « Code Liquid ».", "Enregistrez."],
        limits: "« Liquid personnalisé » existe dans les thèmes Online Store 2.0. Sur un thème plus ancien, il faut modifier un modèle de page. Le calculateur ne s’affiche pas sur les pages de paiement.",
      },
      en: {
        where: "“Custom Liquid” section or block",
        steps: ["Open Online Store › Themes › Customize.", "Choose the page, then “Add section” (or block) and “Custom Liquid”.", "Paste the code in the “Liquid code” field.", "Save."],
        limits: "“Custom Liquid” exists in Online Store 2.0 themes. On an older theme, a page template must be edited. The calculator does not appear on checkout pages.",
      },
    },
  },
  squarespace: {
    id: "squarespace", label: "Squarespace", autoResize: true,
    copy: {
      fr: {
        where: "Bloc « Code »",
        steps: ["Modifiez la page et cliquez sur un point d’insertion.", "Ajoutez un bloc « Code » et gardez le mode HTML.", "Collez le code et désactivez « Afficher la source ».", "Enregistrez, puis vérifiez la page publiée."],
        limits: "Le bloc Code avec cadres et scripts n’est offert que sur certains forfaits Squarespace; il est absent du forfait d’entrée de gamme. Dans l’éditeur, Squarespace peut masquer le contenu : vérifiez la page en ligne.",
      },
      en: {
        where: "“Code” block",
        steps: ["Edit the page and click an insert point.", "Add a “Code” block and keep HTML mode.", "Paste the code and turn off “Display Source”.", "Save, then check the published page."],
        limits: "The Code block with frames and scripts is only offered on some Squarespace plans; the entry-level plan does not include it. Squarespace may hide the content in the editor: check the live page.",
      },
    },
  },
  webflow: {
    id: "webflow", label: "Webflow", autoResize: true,
    copy: {
      fr: {
        where: "Élément « Embed » (code intégré)",
        steps: ["Dans le Designer, ouvrez le panneau « Ajouter ».", "Glissez l’élément « Embed » à l’endroit voulu.", "Collez le code et cliquez sur « Enregistrer et fermer ».", "Publiez le site."],
        limits: "L’élément Embed demande un forfait Webflow payant qui permet le code personnalisé. Le calculateur n’apparaît pas dans le Designer : vérifiez le site publié.",
      },
      en: {
        where: "“Embed” (code embed) element",
        steps: ["In the Designer, open the “Add” panel.", "Drag the “Embed” element where you want it.", "Paste the code and click “Save & Close”.", "Publish the site."],
        limits: "The Embed element requires a paid Webflow plan that allows custom code. The calculator does not show in the Designer: check the published site.",
      },
    },
  },
  godaddy: {
    id: "godaddy", label: "GoDaddy", autoResize: false,
    copy: {
      fr: {
        where: "Section « HTML »",
        steps: ["Dans Websites + Marketing, cliquez sur « Modifier le site Web ».", "Ajoutez une section et cherchez « HTML ».", "Collez le code dans « Code personnalisé » et inscrivez la hauteur indiquée ci-dessous dans « Hauteur forcée ».", "Publiez."],
        limits: "La section HTML n’est pas offerte dans tous les thèmes ni tous les forfaits. GoDaddy affiche le code dans une boîte de taille fixe : la hauteur se règle à la main.",
      },
      en: {
        where: "“HTML” section",
        steps: ["In Websites + Marketing, click “Edit Website”.", "Add a section and search for “HTML”.", "Paste the code in “Custom Code” and enter the height shown below in “Forced Height”.", "Publish."],
        limits: "The HTML section is not offered in every theme or plan. GoDaddy shows the code in a fixed-size box, so the height is set by hand.",
      },
    },
  },
  html: {
    id: "html", label: "HTML", autoResize: true,
    copy: {
      fr: {
        where: "Code HTML de la page",
        steps: ["Ouvrez le fichier HTML de la page.", "Collez le code à l’endroit où le calculateur doit apparaître, à l’intérieur de la balise body.", "Enregistrez et mettez le fichier en ligne."],
        limits: "Si votre site applique une politique de sécurité du contenu (CSP), autorisez unpro.ca dans frame-src. La page doit être servie en HTTPS.",
      },
      en: {
        where: "Page HTML code",
        steps: ["Open the page’s HTML file.", "Paste the code where the calculator should appear, inside the body tag.", "Save and upload the file."],
        limits: "If your site applies a Content Security Policy (CSP), allow unpro.ca in frame-src. The page must be served over HTTPS.",
      },
    },
  },
};

const escapeAttr = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export interface EmbedCodeOptions { variant?: string | null; origin?: string }
/**
 * Embed code for one allowlisted widget, platform and language. Nothing typed by a visitor enters it.
 * The optional script only accepts a height sent by the UNPRO frame it sits next to.
 */
export function buildEmbedCode(id: WidgetId, lang: WidgetLang, platform: PlatformId, options: EmbedCodeOptions = {}): string {
  const widget = WIDGETS[id];
  const served = widgetLang(id, lang);
  const origin = options.origin ?? PUBLIC_ORIGIN;
  const src = origin + embedPath(id, served, options.variant);
  const title = `${widget.copy[served].name} — UNPRO`;
  const frameId = `unpro-widget-${id}`;
  const iframe = `<iframe id="${frameId}" src="${escapeAttr(src)}" title="${escapeAttr(title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" style="display:block;width:100%;max-width:${widget.maxWidth}px;height:${widget.height}px;margin:0 auto;border:0;"></iframe>`;
  if (!PLATFORMS[platform].autoResize) return iframe;
  const script = `<script>(function(){var f=document.getElementById(${JSON.stringify(frameId)});if(!f)return;window.addEventListener("message",function(e){if(e.origin!==${JSON.stringify(origin)}||e.source!==f.contentWindow)return;var d=e.data;if(!d||d.source!=="unpro-connect"||d.type!=="resize"||d.widget!==${JSON.stringify(id)})return;var h=Number(d.height);if(h>=200&&h<=6000)f.style.height=Math.ceil(h)+"px";});})();</script>`;
  return `${iframe}\n${script}`;
}

export const CONNECT_COPY = {
  fr: {
    button: "Ajouter à votre site Web",
    dialogTitle: "Ajouter ce calculateur à votre site Web",
    dialogIntro: "Choisissez votre plateforme, copiez le code et collez-le dans votre page. C’est gratuit et sans inscription.",
    platform: "Votre plateforme", where: "Où coller le code", limitsTitle: "À savoir",
    code: "Code à copier", copy: "Copier le code", copied: "Code copié", copyFailed: "La copie automatique n’a pas fonctionné. Sélectionnez le code et copiez-le.",
    height: (px: number) => `Hauteur suggérée : ${px} px.`,
    frOnly: "Ce calculateur est offert en français seulement.",
    attribution: "Propulsé par UNPRO.CA",
    attributionNote: "Le calculateur affiche le logo UNPRO et la mention « Propulsé par UNPRO.CA ». Le lien ne transmet aucune valeur de référencement.",
    emailTitle: "Recevoir ces instructions par courriel",
    emailLabel: "Courriel du destinataire (facultatif)",
    emailHelp: "Votre application de courriel s’ouvre avec les instructions et le code. UNPRO n’envoie aucun courriel et ne conserve pas cette adresse.",
    emailButton: "Ouvrir dans mon application de courriel",
    emailInvalid: "Vérifiez l’adresse courriel, par exemple nom@exemple.ca.",
    emailSubject: (name: string) => `Ajouter « ${name} » à notre site Web`,
    preview: "Voir l’aperçu", close: "Fermer",
    clara: { homeowner: "Discuter de votre projet avec Clara", contractor: "UNPRO pour les entrepreneurs" },
    continueOnUnpro: "Poursuivre sur UNPRO",
    notFound: "Ce calculateur n’existe pas.",
    catalog: {
      title: "Calculateurs à ajouter à votre site Web | UNPRO Connect",
      description: "Ajoutez gratuitement un calculateur UNPRO à votre site WordPress, Wix, Shopify, Squarespace, Webflow, GoDaddy ou HTML. Code à copier, sans inscription.",
      eyebrow: "UNPRO Connect", h1: "Des calculateurs prêts à ajouter à votre site Web",
      lead: "Choisissez un calculateur, copiez le code et collez-le dans votre page. Les calculs sont ceux des calculateurs d’UNPRO.",
      search: "Chercher un calculateur", filters: { all: "Tous", homeowner: "Propriétaires", contractor: "Entrepreneurs" },
      filterLabel: "Filtrer par public", open: "Voir le calculateur", empty: "Aucun calculateur ne correspond à votre recherche.",
      count: (n: number) => `${n} calculateur${n > 1 ? "s" : ""}`,
      howTitle: "Comment ça fonctionne", how: ["Choisissez un calculateur et votre plateforme.", "Copiez le code proposé.", "Collez-le dans votre page, puis publiez."],
    },
  },
  en: {
    button: "Add to your website",
    dialogTitle: "Add this calculator to your website",
    dialogIntro: "Choose your platform, copy the code and paste it into your page. It is free and needs no sign-up.",
    platform: "Your platform", where: "Where to paste the code", limitsTitle: "Good to know",
    code: "Code to copy", copy: "Copy code", copied: "Code copied", copyFailed: "Automatic copy did not work. Select the code and copy it.",
    height: (px: number) => `Suggested height: ${px} px.`,
    frOnly: "This calculator is offered in French only.",
    attribution: "Powered by UNPRO.CA",
    attributionNote: "The calculator shows the UNPRO logo and a “Powered by UNPRO.CA” mention. The link passes no search-ranking value.",
    emailTitle: "Get these instructions by email",
    emailLabel: "Recipient email (optional)",
    emailHelp: "Your email app opens with the instructions and the code. UNPRO sends no email and does not keep this address.",
    emailButton: "Open in my email app",
    emailInvalid: "Check the email address, for example name@example.ca.",
    emailSubject: (name: string) => `Add “${name}” to our website`,
    preview: "See the preview", close: "Close",
    clara: { homeowner: "Talk to Clara about your project", contractor: "UNPRO for contractors" },
    continueOnUnpro: "Continue on UNPRO",
    notFound: "This calculator does not exist.",
    catalog: {
      title: "Calculators to add to your website | UNPRO Connect",
      description: "Add a UNPRO calculator to your WordPress, Wix, Shopify, Squarespace, Webflow, GoDaddy or HTML site for free. Copy the code, no sign-up.",
      eyebrow: "UNPRO Connect", h1: "Calculators ready to add to your website",
      lead: "Choose a calculator, copy the code and paste it into your page. The calculations are those of UNPRO’s own calculators.",
      search: "Search for a calculator", filters: { all: "All", homeowner: "Homeowners", contractor: "Contractors" },
      filterLabel: "Filter by audience", open: "See the calculator", empty: "No calculator matches your search.",
      count: (n: number) => `${n} calculator${n > 1 ? "s" : ""}`,
      howTitle: "How it works", how: ["Choose a calculator and your platform.", "Copy the suggested code.", "Paste it into your page, then publish."],
    },
  },
} as const;

const EMAIL_PATTERN = /^[^\s@<>,;:"']+@[^\s@<>,;:"']+\.[a-z]{2,}$/i;
export const isValidEmail = (value: string) => value.length <= 254 && EMAIL_PATTERN.test(value);

/** Opens the visitor's own mail app: fixed template, allowlisted widget, platform and language. No server send. */
export function buildInstructionsMailto(id: WidgetId, lang: WidgetLang, platform: PlatformId, recipient = "", options: EmbedCodeOptions = {}): string {
  const c = CONNECT_COPY[lang], p = PLATFORMS[platform], name = WIDGETS[id].copy[widgetLang(id, lang)].name;
  const body = [
    `${name} — ${p.label}`, "", `${c.where} : ${p.copy[lang].where}`,
    ...p.copy[lang].steps.map((step, i) => `${i + 1}. ${step}`), "", `${c.limitsTitle} : ${p.copy[lang].limits}`, "",
    `${c.code} :`, buildEmbedCode(id, lang, platform, options), "", PUBLIC_ORIGIN + CONNECT_CATALOG_PATHS[lang],
  ].join("\n");
  const to = recipient && isValidEmail(recipient) ? encodeURIComponent(recipient) : "";
  return `mailto:${to}?subject=${encodeURIComponent(c.emailSubject(name))}&body=${encodeURIComponent(body)}`;
}
