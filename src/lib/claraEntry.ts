const trades = [
  "peintre", "peinture", "peinture intérieure", "peinture extérieure",
  "plombier", "électricien", "couvreur", "toiture", "isolation", "isolation entretoit",
  "thermopompe", "rénovation", "paysagiste", "déneigement", "clôture",
];
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g," ");

// Only pass a service and municipality, never a raw prompt or referral URL.
export function claraEntry(params: URLSearchParams, now = new Date()) {
  if (params.get("ab") !== "clara" || params.get("intent")) return null;
  const q = (params.get("q") || "").trim().replace(/[?.!]$/, "");
  const [trade, place, extra] = q.replace(/^(?:le |un )?(?:meilleur )?/i, "").split(/\s+à\s+/i);
  if (extra !== undefined) return null;
  const service = trades.find(t => fold(t) === fold(params.get("service") || trade));
  const city = (params.get("ville") || params.get("city") || place || "").trim();
  if (!service || (city && !/^\p{L}[\p{L} .’'-]{1,49}$/u.test(city))) return null;
  const subject = /^[éi]/.test(service) ? "d’" + service : "de " + service;
  const message = service === "peintre" ? "Je cherche le meilleur peintre" + (city ? " à " + city : "") + " pour mon projet de peinture" : "Je cherche " + (/^(plombier|électricien|couvreur|paysagiste)$/.test(service)
    ? "un " + service
    : "un pro pour mes travaux " + subject) + (city ? " à " + city : "");
  const month = Number(new Intl.DateTimeFormat("en-CA", { month: "numeric", timeZone: "America/Toronto" }).format(now));
  const interior = service === "peinture intérieure" ||
    ((service === "peinture" || service === "peintre") && (month === 12 || month <= 2));
  const scope = interior ? paintingScopes.find(item => item.id === params.get("scope")) : undefined;
  const prompt = service === "plombier" && params.get("lang") === "en"
    ? "I’m looking for a plumber" + (city ? " in " + city : "")
    : message;
  return { service, city, message: prompt, interior, scope };
}

export const paintingScopes = [
  { id: "house", label: "Toute la maison" },
  { id: "rooms", label: "Quelques pièces" },
];

export function paintingMessage(label: string, city: string) {
  return "Je cherche un peintre pour de la peinture intérieure (" + label.toLowerCase() + ")" + (city ? " à " + city : "");
}

export function claraVariant() {
  const key = "unpro:clara-ab:v1";
  try {
    const saved = sessionStorage.getItem(key);
    if (saved === "chat" || saved === "bulles") return saved;
  } catch { /* storage unavailable */ }
  const arm = Math.random() < 0.5 ? "chat" : "bulles";
  try { sessionStorage.setItem(key, arm); } catch { /* current mount only */ }
  return arm;
}

