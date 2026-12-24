import { SuggestedInput } from "@/components/ui/SuggestedInput";
import { useState, useEffect } from "react";
import { useLocation, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { saveReturnPath } from "@/lib/authReturn";
import RenoBulles from "./RenoBulles";
import "./appraisers.css";

const fields = [
  ["name", "Nom complet", "Full name"],
  ["firm", "Cabinet", "Firm"],
  ["area", "Villes desservies", "Cities served"],
  ["languages", "Langues de travail", "Working languages"],
  ["practice", "Spécialités immobilières", "Property specialties"],
  ["years", "Années de pratique", "Years in practice"],
  ["fees", "Honoraires ou « sur demande »", "Fees or “on request”"],
  ["bio", "Présentation", "About you"],
];
const jobs = [
  ["Achat ou vente", "Purchase or sale"],
  ["Refinancement", "Refinancing"],
  ["Succession", "Estate"],
  ["Séparation", "Separation"],
  ["Avant et après travaux", "Before and after renovations"],
  ["Assurance", "Insurance"],
  ["Fiscalité municipale", "Municipal assessment"],
  ["Immeuble à revenus", "Income property"],
  ["Copropriété", "Condominium"],
  ["Expertise judiciaire", "Expert testimony"],
  ["Expropriation", "Expropriation"],
];
type Profile = { values: Record<string, string>; jobs: number[] };
type Row = { id: string; slug: string; profile: Profile };
const db = supabase as any; // Pending generated types for appraiser_profiles
export default function Appraisers() {
  const { pathname, search } = useLocation();
  const en = pathname.startsWith("/chartered-appraisers");
  const t = (fr: string, eng: string) => (en ? eng : fr);
  const base = t("/evaluateurs", "/chartered-appraisers");
  const register = t("/inscription", "/register");
  const edit = pathname === base + register;
  const id = pathname.split("/")[2];
  const [values, set] = useState<Record<string, string>>({});
  const [jobsChosen, choose] = useState<number[]>([]);
  const [member, number] = useState("");
  const [rows, list] = useState<Row[]>([]);
  const [state, status] = useState("loading");
  const [owner, remember] = useState("");
  const [existing, found] = useState(false);
  const [job, pick] = useState(0);
  const [city, locate] = useState("");
  useEffect(() => {
    let live = true;
    status("loading");
    async function read() {
      if (!edit) {
        const { data, error } = await db.rpc("published_appraisers");
        if (live) {
          list(data || []);
          status(error ? "error" : "ready");
        }
        return;
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!live) return;
      if (!session) {
        status("login");
        return;
      }
      const { data, error } = await db
        .from("appraiser_profiles")
        .select("profile,member_no,verified_at")
        .eq("owner_id", session.user.id)
        .maybeSingle();
      if (!live) return;
      if (error) throw error;
      remember(session.user.id);
      found(!!data);
      set(data?.profile.values || {});
      choose(data?.profile.jobs || []);
      number(data?.member_no || "");
      status(data?.verified_at ? "verified" : data ? "pending" : "ready");
    }
    read().catch(() => {
      if (live) status("error");
    });
    return () => {
      live = false;
    };
  }, [edit]);
  const params = new URLSearchParams(search);
  if (params.has("clara") && !edit) {
    const j = Number(params.get("clara"));
    return (
      <RenoBulles
        entry={
          t(
            "Je cherche un évaluateur agréé pour le mandat suivant",
            "I need a Quebec chartered appraiser for",
          ) +
          " — " +
          (jobs[j] || jobs[0])[+en] +
          " · " +
          (params.get("city") || "").slice(0, 80)
        }
        resume={pathname + search}
      />
    );
  }
  async function save() {
    status("saving");
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || user.id !== owner) throw Error();
      const payload = {
        profile: { values, jobs: jobsChosen },
        member_no: member.trim(),
      };
      const table = db.from("appraiser_profiles");
      const { data, error } = await (
        existing
          ? table.update(payload).eq("owner_id", user.id)
          : table.insert(payload)
      )
        .select("verified_at")
        .single();
      if (error) throw error;
      found(true);
      status(data.verified_at ? "verified" : "pending");
    } catch {
      status("failed");
    }
  }
  function card(p: Profile) {
    return (
      <article>
        <small>{t("Évaluation immobilière", "Property appraisal")}</small>
        <h2>{p.values.name}</h2>
        <b>{p.values.firm}</b>
        <p>{p.values.bio}</p>
        {fields.slice(2, -1).map(([k, f, e]) => (
          <p key={k}>
            <strong>{t(f, e)}</strong> · {p.values[k]}
          </p>
        ))}
        <p>{p.jobs.map((i) => jobs[i]?.[+en]).join(" · ")}</p>
      </article>
    );
  }
  const matches = rows.filter((r) =>
    id
      ? r.id === id
      : city.trim() &&
        r.profile.jobs.includes(job) &&
        r.profile.values.area
          .toLowerCase()
          .split(/[,;]/)
          .some((a) => a.trim() === city.trim().toLowerCase()),
  );
  return (
    <main className="ea-page" lang={en ? "en" : "fr"}>
      <div>
        <nav>
          <a href="/">UNPRO.CA</a>
          <Link
            to={
              t("/chartered-appraisers", "/evaluateurs") +
              (edit ? t("/register", "/inscription") : id ? "/" + id : "")
            }
          >
            {t("English", "Français")}
          </Link>
        </nav>
        <small>{t("Immobilier au Québec", "Québec real estate")}</small>
        <h1>
          {edit
            ? t(
                "Votre profil d’évaluateur agréé",
                "Your chartered appraiser profile",
              )
            : t("Évaluateurs agréés", "Chartered appraisers")}
        </h1>
        {(id || edit) && (
          <Link to={base}>
            ← {t("Retour à la catégorie", "Back to category")}
          </Link>
        )}
        {state === "loading" && (
          <p role="status">{t("Chargement…", "Loading…")}</p>
        )}
        {state === "error" && (
          <button onClick={() => location.reload()}>
            {t("Erreur de chargement. Réessayer", "Could not load. Try again")}
          </button>
        )}
        {edit ? (
          <>
            <p>
              {t(
                "Présentez votre cabinet, vos territoires et les mandats que vous acceptez. Toute modification exige une nouvelle vérification avant publication.",
                "Describe your firm, service area and assignments. Changes require a new review before publication.",
              )}
            </p>
            {state === "login" ? (
              <a
                className="ea-action"
                onClick={() => saveReturnPath(pathname)}
                href={
                  "/login?returnTo=" +
                  encodeURIComponent(pathname) +
                  "&lang=" +
                  t("fr", "en")
                }
              >
                {t("Créer un compte ou me connecter", "Sign up or sign in")}
              </a>
            ) : (
              !["loading", "error"].includes(state) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save();
                  }}
                >
                  <label>
                    {t(
                      "Numéro de membre OEAQ · privé",
                      "OEAQ membership number · private",
                    )}
                    <input
                      required
                      pattern={".*\\S.*"}
                      maxLength={32}
                      value={member}
                      onChange={(e) => number(e.target.value)}
                    />
                  </label>
                  {fields.map(([k, f, e]) => (
                    <label key={k}>
                      {t(f, e)}
                      <input
                        type={k === "years" ? "number" : "text"}
                        min={0}
                        max={100}
                        required
                        pattern={".*\\S.*"}
                        maxLength={k === "bio" ? 800 : 180}
                        value={values[k] || ""}
                        onChange={(ev) =>
                          set({ ...values, [k]: ev.target.value })
                        }
                      />
                      {k === "area" && (
                        <small>
                          {t(
                            "Séparez les villes par des virgules.",
                            "Separate cities with commas.",
                          )}
                        </small>
                      )}
                    </label>
                  ))}
                  <fieldset>
                    <legend>
                      {t(
                        "Mandats · au moins un",
                        "Assignments · choose at least one",
                      )}
                    </legend>
                    {jobs.map((j, i) => (
                      <label key={i}>
                        <input
                          type="checkbox"
                          checked={jobsChosen.includes(i)}
                          onChange={(e) =>
                            choose(
                              e.target.checked
                                ? [...jobsChosen, i]
                                : jobsChosen.filter((n) => n !== i),
                            )
                          }
                        />
                        {j[+en]}
                      </label>
                    ))}
                  </fieldset>
                  <h2>
                    {t("Aperçu de la fiche publique", "Public profile preview")}
                  </h2>
                  {card({ values, jobs: jobsChosen })}
                  <label>
                    <input type="checkbox" required />
                    {t(
                      "J’autorise la publication de cette fiche après vérification.",
                      "I authorize publication of this profile after verification.",
                    )}
                  </label>
                  <button disabled={!jobsChosen.length || state === "saving"}>
                    {state === "saving"
                      ? "…"
                      : t("Soumettre pour vérification", "Submit for review")}
                  </button>
                  <p role="status">
                    {state === "failed"
                      ? t(
                          "Enregistrement impossible. Vérifiez votre connexion et réessayez.",
                          "Unable to save. Check your connection and retry.",
                        )
                      : state === "pending"
                        ? t(
                            "Fiche enregistrée. Vérification en attente.",
                            "Profile saved. Review pending.",
                          )
                        : state === "verified"
                          ? t("Fiche vérifiée.", "Profile verified.")
                          : ""}
                  </p>
                  {existing && (
                    <Link to="/pro/booking-settings">
                      {t(
                        "Configurer mon calendrier professionnel",
                        "Set up my professional calendar",
                      )}
                    </Link>
                  )}
                </form>
              )
            )}
          </>
        ) : (
          <>
            {!id && (
              <>
                <p>
                  {t(
                    "Quel est le but de votre évaluation? Pour un refinancement, vérifiez d’abord les exigences de votre prêteur.",
                    "What is the appraisal for? If refinancing, check your lender’s requirements first.",
                  )}
                </p>
                <form action={base}>
                  <label>
                    {t("Mandat", "Assignment")}
                    <select
                      name="clara"
                      value={job}
                      onChange={(e) => pick(+e.target.value)}
                    >
                      {jobs.map((j, i) => (
                        <option key={i} value={i}>
                          {j[+en]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Ville de la propriété", "Property city")}
                    <SuggestedInput kind="city" bare
                      name="city"
                      required
                      maxLength={80}
                      value={city}
                      onChange={(e) => locate(e.target.value)}
                    />
                  </label>
                  <button>
                    {t(
                      "Parler à Clara dans Réno-Bulles",
                      "Talk to Clara in Réno-Bulles",
                    )}
                  </button>
                </form>
              </>
            )}
            {state === "ready" && !matches.length && (id || city.trim()) && (
              <p>
                {t(
                  "Aucune fiche vérifiée disponible pour cette recherche.",
                  "No verified profile available for this search.",
                )}
              </p>
            )}
            {matches.map((r) => (
              <section key={r.id}>
                {card(r.profile)}
                <Link
                  className="ea-action"
                  to={
                    id
                      ? "/book/" +
                        encodeURIComponent(r.slug) +
                        "?lang=" +
                        t("fr", "en")
                      : base + "/" + r.id
                  }
                >
                  {id
                    ? t("Voir les disponibilités", "Check availability")
                    : t("Voir la fiche", "View profile")}
                </Link>
              </section>
            ))}
            <hr />
            <h2>
              {t("Vous êtes membre de l’OEAQ?", "Are you an OEAQ member?")}
            </h2>
            <Link to={base + register}>
              {t("Créer ou modifier mon profil", "Create or edit my profile")} →
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
