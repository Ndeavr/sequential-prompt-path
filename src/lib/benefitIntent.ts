export type Program = "guarantee" | "buyback";
export function benefitUrl(kind: Program, en: boolean) {
  return (
    "/pro/recycler-un-lead?programme=" + kind + "&lang=" + (en ? "en" : "fr")
  );
}
export function benefitIntent(text: string): Program | null {
  const t = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (
    /(?:rachat|rachete|racheter|buy ?back|bought|achete).{0,38}(?:lead|prospect)|(?:lead|prospect|demande).{0,40}(?:site web|website|facebook|bouche.a.oreille|word of mouth|racheter|achete|externe|ailleurs|plateforme|plate-forme|bought|external|buy ?back|platform)/.test(
      t,
    )
  )
    return "buyback";
  if (
    /garantie unpro|unpro guarantee|(?:rendez.vous|rdv|appointment).{0,42}(?:incompat|remplac|mismatch|replac)|(?:incompat|remplac|mismatch|replac).{0,42}(?:proprietaire|homeowner|rendez.vous|rdv|appointment)/.test(
      t,
    )
  )
    return "guarantee";
  return null;
}
export function benefitAnswer(kind: Program, en: boolean) {
  const buy = kind === "buyback";
  return {
    text: en
      ? "Both programs require an active paid $350 profile and homeowner consent. " +
        (buy
          ? "Your lead can come from your website, Facebook, word of mouth or another platform. I estimate its equivalent value in UNPRO credits based on the service and local market. No purchase or receipt needed."
          : "Once UNPRO verifies the mismatch, you may receive a replacement appointment credit. No signed contract is required.") +
        " Use the secure form for personal details."
      : "Les deux programmes exigent un profil payé de 350 $ actif et l’accord du propriétaire. " +
        (buy
          ? "Site Web, Facebook, bouche-à-oreille ou autre plateforme, je peux évaluer la valeur équivalente de votre lead en crédits UNPRO selon le service et le marché. Aucun achat ni justificatif requis."
          : "Si UNPRO valide l’incompatibilité, vous pourriez recevoir un crédit de remplacement, même sans contrat signé.") +
        " Réservez les coordonnées au formulaire sécurisé.",
    label: buy
      ? en
        ? "Request a lead buyback"
        : "Demander un rachat"
      : en
        ? "Request a replacement"
        : "Demander un remplacement",
  };
}
