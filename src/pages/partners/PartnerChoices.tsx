import { useState } from "react";

const floridaCities = [
  "Hallandale Beach",
  "Hollywood",
  "Fort Lauderdale",
  "Pompano Beach",
  "Miami",
  "Miami Beach",
  "Sunny Isles Beach",
  "Aventura",
  "Dania Beach",
  "Boca Raton",
  "Deerfield Beach",
  "Delray Beach",
  "Boynton Beach",
  "West Palm Beach",
  "Lake Worth Beach",
  "Lauderdale-by-the-Sea",
  "Lauderhill",
  "North Miami",
  "North Miami Beach",
  "Pembroke Pines",
  "Miramar",
  "Davie",
  "Plantation",
  "Coral Springs",
  "Margate",
  "Tamarac",
  "Coconut Creek",
  "Oakland Park",
  "Sunrise",
  "Weston",
  "Hialeah",
  "Doral",
  "Coral Gables",
  "Homestead",
  "Jupiter",
  "Port St. Lucie",
  "Fort Myers",
  "Naples",
  "Cape Coral",
  "Bonita Springs",
  "Orlando",
  "Kissimmee",
  "Tampa",
  "Clearwater",
  "St. Petersburg",
  "Sarasota",
  "Jacksonville",
  "Daytona Beach",
  "Melbourne",
  "Key West",
];
const norm = (s: string) =>
  s
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f.]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/^ft /, "fort ");

export function usePartnerChoices(
  step: number,
  florida: boolean,
  english: boolean,
  markets: string[],
  value: string,
  change: (v: string) => void,
) {
  const [input, setInput] = useState("");
  const [active, highlight] = useState(0);
  const [warning, warn] = useState(false);
  const t = (a: string, b: string) => (english ? b : a);
  const choices =
    step === 1
      ? florida
        ? floridaCities
        : markets
      : step === 4
        ? [
            t("Climatisation", "HVAC"),
            t("Plomberie", "Plumbing"),
            t("Électricité", "Electrical"),
            t("Toiture", "Roofing"),
            t("Peinture", "Painting"),
            t("Piscines", "Pool service"),
            t("Entretien de condos", "Condo maintenance"),
            t("Rénovation", "Renovation"),
            t("Isolation", "Insulation"),
            t("Paysagement", "Landscaping"),
            t("Menuiserie", "Carpentry"),
            t("Nettoyage", "Cleaning"),
            t("Gestion immobilière", "Property management"),
          ]
        : step === 5
          ? florida
            ? [
                t("Photos avant et après", "Before and after photos"),
                t("Appel vidéo", "Video call"),
                t("Courriel", "Email"),
                t("Texto", "Text message"),
                t("Téléphone", "Phone call"),
                t("Rapport écrit", "Written report"),
                t("Contact sur place", "Local contact"),
              ]
            : [
                t("Demander une rencontre", "Request a meeting"),
                t("Lancer un projet pilote", "Launch a pilot"),
                t("Proposer une intégration", "Propose an integration"),
                t("Développer mon réseau", "Grow my network"),
              ]
          : null;
  const selected = value ? value.split(" • ") : [];
  const keys = selected.map(norm);
  const q = norm(input);
  const matches = (choices || [])
    .filter((x) => !keys.includes(norm(x)) && norm(x).includes(q))
    .sort(
      (a, b) => Number(norm(b).startsWith(q)) - Number(norm(a).startsWith(q)),
    )
    .slice(0, q ? 7 : 6);
  const reset = () => {
    setInput("");
    highlight(0);
    warn(false);
  };
  const limit = step === 1 ? 350 : step === 4 ? 300 : 900;
  const add = (x: string) => {
    const next = [...selected, x.trim()].join(" • ");
    if (next.length > limit) {
      warn(true);
      return false;
    }
    if (x.trim() && !keys.includes(norm(x))) change(next);
    reset();
    return true;
  };
  const candidate = keys.includes(q) ? input : matches[active] || input;
  function commit() {
    if (q) return add(candidate);
    return selected.length > 0;
  }
  const pill =
    "min-h-11 max-w-full break-words rounded-2xl border border-cyan-200/40 px-3 py-2 text-sm";
  const field = choices ? (
    <div className="space-y-2">
      <div aria-live="polite" className="flex flex-wrap gap-2">
        {selected.map((x, i) => (
          <button
            type="button"
            className={pill + " bg-cyan-200 text-slate-950"}
            aria-label={t("Retirer ", "Remove ") + x}
            key={i}
            onClick={() => {
              change(selected.filter((_, j) => i !== j).join(" • "));
              reset();
            }}
          >
            {x} ×
          </button>
        ))}
      </div>
      <input
        id="answer"
        value={input}
        type="text"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        required={!selected.length}
        enterKeyHint={q ? "done" : "next"}
        maxLength={limit}
        aria-describedby="choice-tip"
        placeholder={
          step === 1
            ? t("Ville ou région", "City or region")
            : step === 4
              ? t("Métier ou service", "Trade or service")
              : t("Ajouter une précision", "Add details")
        }
        className="w-full rounded-xl bg-white p-3 text-base text-slate-950"
        onChange={(e) => {
          setInput(e.target.value.replaceAll("•", " "));
          highlight(0);
          warn(false);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" && q) {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") reset();
          if (matches.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            highlight(
              (active + (e.key === "ArrowDown" ? 1 : -1) + matches.length) %
                matches.length,
            );
          }
        }}
      />
      {warning && (
        <p role="alert">
          {t(
            "Réponse trop longue. Retirez un choix.",
            "Answer too long. Remove a choice.",
          )}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {matches.map((x, i) => (
          <button
            type="button"
            key={x}
            className={
              pill +
              ((q || active) && i === active
                ? " bg-cyan-200 text-slate-950"
                : " bg-white/5")
            }
            onClick={() => add(x)}
          >
            {x}
          </button>
        ))}
        {q && !keys.includes(q) && !matches.some((x) => norm(x) === q) && (
          <button type="button" className={pill} onClick={() => add(input)}>
            + {input.trim()}
          </button>
        )}
      </div>
      <p id="choice-tip" className="text-sm text-cyan-100">
        {t(
          "Plusieurs choix possibles. Entrée ajoute la suggestion. Continuer passe à la suite.",
          "Select multiple options. Enter adds the suggestion. Continue goes to the next question.",
        )}
      </p>
    </div>
  ) : null;
  return { field, commit, reset };
}
