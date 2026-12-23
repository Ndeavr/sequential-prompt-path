import { revealPublicDetails, type RevealFact } from "./profileRevealCampaignModel";

export type CopyInput = {
  name: string;
  matched: boolean;
  trade: string;
  city: string;
  facts?: RevealFact[];
};

// The copy contains only the same public, whitelisted details shown in the result.
export function buildProfileRevealCopy(input: CopyInput): string {
  const details = revealPublicDetails(input.matched ? input.facts : []);
  const rows = [
    ["Entreprise", input.name],
    ["Spécialité", input.trade],
    ["Marché", input.city],
    ...(input.matched ? [
      [details.reviewLabel, details.reviewCount === null ? "" : `${details.reviewCount} avis${details.rating === null ? "" : ` · ${details.rating.toLocaleString("fr-CA")}/5`}`],
      ["Site web associé", details.website],
      ["Territoires indiqués", details.areas],
      [details.rbqVerified ? "Licence RBQ vérifiée" : "Licence RBQ retrouvée", details.rbq],
      ["NEQ associé", details.neq],
      ["Présence Google", details.googleProfile ? "Fiche repérée" : ""],
      ["Nom légal", details.legalName],
    ] : []),
  ].filter(([, value]) => Boolean(value?.trim()));
  const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
  return `<!doctype html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Aperçu UNPRO</title><style>
  *{box-sizing:border-box}body{margin:0;padding:24px;background:#f5f6f8;color:#101827;font:16px/1.6 system-ui,sans-serif}main{max-width:640px;margin:auto;background:white;padding:28px;border-radius:20px;border:1px solid #dce0e5}header{font-weight:800;letter-spacing:.08em;color:#101827;border-bottom:3px solid #e6b94f;padding-bottom:12px}h1{line-height:1.2;overflow-wrap:anywhere}dt{font-size:13px;color:#475569}dd{margin:0 0 14px;font-weight:600;overflow-wrap:anywhere}a{color:#174a80}small{color:#475569}@media print{body{padding:0;background:white}main{border:none}}</style></head><body><main><header>UNPRO.CA</header><h1>Aperçu gratuit de votre entreprise</h1><p>${input.matched ? "Informations publiques retrouvées, à confirmer ou compléter." : "Aucune fiche correspondante retrouvée. Informations de recherche déclarées, non vérifiées."}</p><dl>${rows.map(([label, value]) => `<dt>${escape(label ?? "")}</dt><dd>${escape(value ?? "")}</dd>`).join("")}</dl><p><small>Cet aperçu ne constitue pas une activation, une vérification professionnelle ni une garantie de recommandation ou de rendez-vous.</small></p><p><a href="https://unpro.ca/entrepreneurs/decouvrir-mon-profil">Revenir sur UNPRO</a></p></main></body></html>`;
}

export function downloadProfileRevealCopy(input: CopyInput): void {
  const blob = new Blob([buildProfileRevealCopy(input)], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = "UNPRO-apercu-entreprise.html";
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
