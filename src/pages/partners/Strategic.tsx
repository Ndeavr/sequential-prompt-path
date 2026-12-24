import { usePartnerChoices } from "./PartnerChoices";
import copy from "./florida.json";
// Natural Earth public-domain boundaries via world-atlas, 1:110m.
import outlines from "./northAmerica.json";
import { useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useLocation } from "react-router-dom";
import {
  MapContainer,
  Polygon,
  CircleMarker,
  Tooltip,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/components/ui/LanguageToggle";

const cities: [string, number, number, number][] = [
  ["Montréal", 45.51, -73.57, 0],
  ["Laval", 45.61, -73.71, 0],
  ["Longueuil", 45.54, -73.51, 0],
  ["Québec", 46.81, -71.21, 1],
  ["Gatineau", 45.48, -75.7, 1],
  ["Sherbrooke", 45.4, -71.89, 1],
  ["Ottawa", 45.42, -75.69, 2],
  ["Toronto", 43.65, -79.38, 2],
  ["Hamilton", 43.26, -79.87, 2],
  ["Calgary", 51.05, -114.07, 3],
  ["Edmonton", 53.55, -113.49, 3],
  ["Vancouver", 49.28, -123.12, 3],
  ["Boston", 42.36, -71.06, 4],
  ["New York", 40.71, -74, 4],
  ["Miami", 25.76, -80.19, 4],
];
function Focus({ index }: { index: number }) {
  const map = useMap();
  useEffect(() => {
    if (index < 0)
      map.fitBounds(
        cities.map(([, a, b]) => [a, b] as [number, number]),
        { padding: [22, 22] },
      );
    else map.setView([cities[index][1], cities[index][2]], 6);
  }, [map, index]);
  return null;
}
const fr = "/partenariats-strategiques",
  en = "/strategic-partnerships";
export default function Strategic() {
  const { pathname } = useLocation();
  return <Experience key={pathname} pathname={pathname} />;
}
function Experience({ pathname }: { pathname: string }) {
  const english = pathname.startsWith(en) || pathname.startsWith("/florida-");
  const florida =
    /^\/(entrepreneurs-floride|florida-contractors|communique-floride|florida-press-release)/.test(
      pathname,
    );
  const press =
    pathname.includes("communique") || pathname.includes("press-release");

  const t = (f: string, e: string) => (english ? e : f);
  const { setLang } = useLanguage();
  const locale = t("fr", "en");
  useEffect(() => {
    setLang(locale as "fr" | "en");
  }, [locale, setLang]);
  const [city, pick] = useState(-1),
    [query, search] = useState("");
  const [step, setStep] = useState(0),
    [answers, save] = useState<string[]>(Array(9).fill(""));
  const [busy, lock] = useState(false),
    [error, fail] = useState(false);
  const started = useRef(Date.now()),
    trap = useRef<HTMLInputElement>(null);
  const update = (i: number, v: string) =>
    save((old) => old.map((x, j) => (i === j ? v : x)));
  const multi = usePartnerChoices(
    step,
    florida,
    english,
    cities.map(([name]) => name),
    answers[step],
    (v) => update(step, v),
  );
  const go = (next: number) => {
    multi.reset();
    setStep(next);
  };
  const title = t(
    "Partenariats stratégiques et expansion",
    "Strategic Partnerships & Market Expansion",
  );
  const desc = t(
    "Vous travaillez avec des entrepreneurs? Clara qualifie les projets des propriétaires et facilite la prise de rendez-vous exclusifs avec les professionnels de votre réseau.",
    "Already working with contractors? Clara qualifies homeowner projects and helps book exclusive appointments with professionals in your network.",
  );
  const groups = [
    t("Grand Montréal · Recrutement", "Greater Montréal · Recruiting"),
    t("Québec · Partenaires régionaux", "Québec · Regional partners"),
    t("Ontario · Partenaires de lancement", "Ontario · Launch partners"),
    t("Ouest canadien · À l’étude", "Western Canada · Exploring"),
    t("États-Unis · À l’étude", "United States · Exploring"),
  ];
  const types = [
    [
      t("Réseaux de référencement", "Referral networks"),
      t(
        "Confiez à Clara les questions sur les travaux et les disponibilités avant de présenter un client.",
        "Have Clara gather project details and availability before introducing a homeowner.",
      ),
    ],
    [
      t("Fabricants et distributeurs", "Manufacturers and distributors"),
      t(
        "Aidez vos installateurs à trouver des projets adaptés aux produits qu’ils posent.",
        "Help installers find projects that fit the products they install.",
      ),
    ],
    [
      t("Associations professionnelles", "Trade associations"),
      t(
        "Offrez à vos membres un parcours de réservation adapté à leur métier.",
        "Offer members a booking experience tailored to their trade.",
      ),
    ],
    [
      t("Logiciels de chantier et CRM", "Construction software and CRM"),
      t(
        "Explorons comment transférer les rendez-vous qualifiés dans votre logiciel.",
        "Explore bringing qualified appointments into your software.",
      ),
    ],
    [
      t("Courtiers immobiliers", "Real estate networks"),
      t(
        "Orientez vos acheteurs vers le bon professionnel après l’inspection.",
        "Connect buyers with the right trade after inspection.",
      ),
    ],
    [
      t("Assureurs", "Insurers"),
      t(
        "Aidez les assurés à trouver un professionnel pour leurs réparations.",
        "Help policyholders find a professional for repairs.",
      ),
    ],
    [
      t("Agences marketing", "Marketing agencies"),
      t(
        "Reliez vos campagnes à des rendez-vous avec des propriétaires.",
        "Connect campaigns to homeowner appointments.",
      ),
    ],
    [
      t("Développement régional", "Regional development"),
      t(
        "Lançons un projet pilote autour d’un métier et de votre réseau local.",
        "Pilot one trade with your local contractor network.",
      ),
    ],
    [
      t("Franchises", "Franchises"),
      t(
        "Centralisez les demandes et proposez un rendez-vous dans le bon territoire.",
        "Centralize inquiries and offer appointments in the right territory.",
      ),
    ],
    [
      t("Institutions financières", "Financial institutions"),
      t(
        "Explorons un parcours de financement pour les projets de rénovation.",
        "Explore financing options for homeowners planning renovations.",
      ),
    ],
  ];
  const questions = [
    t("Quel type de partenaire êtes-vous?", "What kind of partner are you?"),
    t(
      "Quelle ville ou région ciblez-vous?",
      "Which city or region are you targeting?",
    ),
    t("Quelle est votre organisation?", "What is your organization called?"),
    t(
      "Combien d’entrepreneurs rejoignez-vous?",
      "How many contractors do you reach?",
    ),
    t("Quels métiers représentez-vous?", "Which trades do you work with?"),
    t(
      "Quel est votre objectif? Précisez si vous souhaitez une rencontre.",
      "What would you like to achieve? Mention if you would like a meeting.",
    ),
    t("Votre prénom?", "Your first name?"),
    t("Votre nom de famille?", "Your last name?"),
    t("Votre courriel professionnel?", "Your business email?"),
  ];
  if (florida) {
    questions[0] = t(
      "Dans quelles langues servez-vous vos clients?",
      "Which languages do you offer customers?",
    );
    questions[1] = t(
      "Quelles villes desservez-vous en Floride?",
      "Which Florida cities do you serve?",
    );
    questions[3] = t(
      "Combien de personnes compte votre équipe?",
      "How large is your team?",
    );
    questions[4] = t("Quels travaux réalisez-vous?", "What work do you do?");
    questions[5] = t(
      "Comment assurez-vous le suivi avec un propriétaire absent?",
      "How do you keep an absent owner informed?",
    );
  }
  const consent = t(
    "J’accepte qu’UNPRO conserve mes réponses et me contacte au sujet de ce partenariat.",
    "I agree that UNPRO may store my answers and contact me about this partnership.",
  );
  const options =
    step === 0
      ? florida
        ? [
            "Français",
            "Français + English",
            t("Français et autres langues", "French and other languages"),
          ]
        : [...types.map((x) => x[0]), t("Autre", "Other")]
      : step === 3
        ? [
            "1-10",
            "11-50",
            "51-200",
            "200+",
            t("Aucun pour le moment", "None yet"),
          ]
        : null;
  const select = (i: number) => {
    pick(i);
    update(1, cities[i]?.[0] || "");
  };
  const button =
    "rounded-full border border-cyan-200/40 px-4 py-3 hover:bg-cyan-800";
  const action =
    "inline-block rounded-full bg-cyan-200 px-5 py-3 font-semibold text-slate-950";
  const field = "w-full rounded-xl bg-white p-3 text-base text-slate-950";
  const faq = [
    [
      t(
        "Où cherchez-vous des partenaires?",
        "Where are you looking for partners?",
      ),
      t(
        "Nous recrutons dans le Grand Montréal et cherchons des partenaires au Québec et en Ontario. L’Ouest canadien et les États-Unis sont à l’étude. La carte indique nos priorités de recrutement, sans garantir la disponibilité du service.",
        "We are recruiting in Greater Montréal and seeking partners in Québec and Ontario. Western Canada and the US are exploratory markets. The map shows recruitment priorities and does not guarantee service availability.",
      ),
    ],
    [
      t("Comment proposer une autre ville?", "How can I propose another city?"),
      t(
        "Indiquez votre territoire, vos métiers et votre objectif à Clara. Notre équipe évaluera votre proposition de partenariat.",
        "Tell Clara your territory, trades and goal. Our team will review your partnership proposal.",
      ),
    ],
  ];
  const intake = (
    <section
      id="clara-partner"
      className="mx-auto max-w-xl scroll-mt-24 space-y-4 rounded-3xl border border-white/25 bg-white/10 p-6"
    >
      <h2 className="text-2xl font-bold text-cyan-200">
        Clara ·{" "}
        {florida
          ? t("Floride 2027", "Florida 2027")
          : t("Partenariats", "Partnerships")}
      </h2>
      {step === 9 ? (
        <p role="status">
          {t(
            "Merci! Votre proposition a été reçue.",
            "Thank you! Your proposal has been received.",
          )}
        </p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            if (multi.field ? !multi.commit() : !answers[step].trim()) return;
            if (step < 8) {
              go(step + 1);
              return;
            }
            lock(true);
            fail(false);
            const [
              kind,
              area,
              company,
              size,
              trades,
              goal,
              first_name,
              last_name,
              email,
            ] = answers.map((x) => x.trim());
            try {
              const { data, error } = await supabase.functions.invoke(
                "submit-supplier-partnership",
                {
                  body: {
                    company,
                    first_name,
                    last_name,
                    email,
                    org_type: kind === types[2][0] ? "association" : "other",
                    network_size:
                      !florida && (size.includes("-") || size === "200+")
                        ? size
                        : null,
                    message: [
                      "[Strategic]",
                      ...(florida ? ["Florida 2027"] : []),
                      kind,
                      area,
                      size,
                      trades,
                      goal,
                    ].join(" | "),
                    privacy_consent: true,
                    consent_text: consent,
                    locale,
                    website: trap.current?.value,
                    started_at: started.current,
                  },
                },
              );
              if (error || !data?.ok || !data.id) throw Error();
              go(9);
            } catch {
              fail(true);
            } finally {
              lock(false);
            }
          }}
        >
          <input hidden ref={trap} autoComplete="off" name="website" />
          <label className="block" htmlFor="answer" aria-live="polite">
            {step + 1}/9 · {questions[step]}
          </label>
          {multi.field ??
            (options ? (
              <select
                required
                id="answer"
                className={field}
                value={answers[step]}
                onChange={(e) => update(step, e.target.value)}
              >
                <option value="">—</option>
                {options
                  .slice(0, florida && step === 3 ? 4 : undefined)
                  .map((x) => (
                    <option key={x}>{x}</option>
                  ))}
              </select>
            ) : (
              <input
                key={step}
                id="answer"
                className={field}
                autoComplete={
                  (
                    {
                      2: "organization",
                      6: "given-name",
                      7: "family-name",
                      8: "email",
                    } as Record<number, string>
                  )[step]
                }
                type={step === 8 ? "email" : "text"}
                required
                pattern={step === 2 ? ".*\\S.*\\S.*" : ".*\\S.*"}
                maxLength={[0, 120, 160, 0, 250, 900, 80, 80, 255][step]}
                value={answers[step]}
                onChange={(e) => update(step, e.target.value)}
              />
            ))}
          {step === 8 && (
            <div className="space-y-3">
              <p className="break-words">{answers.slice(0, 8).join(" · ")}</p>
              <label>
                <input type="checkbox" required /> {consent}
              </label>{" "}
              <Link className="underline" target="_blank" to="/confidentialite">
                {t("Confidentialité", "Privacy")}
              </Link>
            </div>
          )}
          {error && (
            <p role="alert">
              {t(
                "Envoi non confirmé. Vérifiez vos réponses et réessayez.",
                "Submission unconfirmed. Check your answers and try again.",
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {step > 0 && (
              <button
                type="button"
                disabled={busy}
                className={button}
                onClick={() => go(step - 1)}
              >
                ← {t("Retour", "Back")}
              </button>
            )}
            <button disabled={busy} className={action}>
              {busy
                ? "…"
                : step === 8
                  ? t("Envoyer", "Submit")
                  : t("Continuer", "Continue")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
  const recruit = t("/entrepreneurs-floride", "/florida-contractors");
  const release = t("/communique-floride", "/florida-press-release");
  if (florida) {
    const c = copy.map((pair) => pair[english ? 1 : 0]);
    const heading = c[press ? 0 : 6];
    const imagePath = "/clara-floride-2027.webp";
    const imageUrl = "https://unpro.ca" + imagePath;
    const alt = t(
      "Clara regarde dans une station totale sur une plage de Floride, les bottines dans le sable.",
      "Clara looks through a surveying instrument on a Florida beach, her boots in the sand.",
    );
    const portrait = (
      <img
        src={imagePath}
        width={1122}
        height={1402}
        alt={alt}
        className="mx-auto block h-auto w-full max-w-md rounded-2xl ring-1 ring-white/15"
      />
    );
    const canonical = "https://unpro.ca" + (press ? release : recruit);
    const french = press ? "/communique-floride" : "/entrepreneurs-floride";
    const englishPath = press
      ? "/florida-press-release"
      : "/florida-contractors";
    return (
      <main className="min-h-screen bg-slate-950 text-white">
        <Helmet htmlAttributes={{ lang: locale }}>
          <title>{heading} | UNPRO</title>
          <meta name="description" content={press ? c[2] : c[7]} />
          <link rel="canonical" href={canonical} />
          <link
            rel="alternate"
            hrefLang="fr-CA"
            href={"https://unpro.ca" + french}
          />
          <link
            rel="alternate"
            hrefLang="en-US"
            href={"https://unpro.ca" + englishPath}
          />
          <meta property="og:image" content={imageUrl} />
          <meta property="og:image:alt" content={alt} />
          <meta name="twitter:image" content={imageUrl} />
          <meta property="og:title" content={heading} />
          <meta property="og:url" content={canonical} />
          <meta property="og:description" content={c[2]} />
          <script type="application/ld+json">
            {JSON.stringify({
              "@context": "https://schema.org",
              "@type": press ? "NewsArticle" : "WebPage",
              headline: heading,
              image: imageUrl,
              name: heading,
              url: canonical,
              inLanguage: locale,
              datePublished: "2026-12-24",
              author: {
                "@type": "Organization",
                name: "UNPRO",
                url: "https://unpro.ca",
              },
            })}
          </script>
        </Helmet>
        <article className="mx-auto max-w-3xl space-y-7 px-5 pb-52 pt-10 text-lg leading-relaxed">
          <nav className="flex justify-between font-bold">
            <Link to="/">UNPRO.CA</Link>
            <Link to={t(englishPath, french)}>{t("English", "Français")}</Link>
          </nav>
          <p className="text-sm uppercase tracking-widest text-cyan-200">
            {press
              ? t(
                  "Communiqué · 24 décembre 2026",
                  "Press release · December 24, 2026",
                )
              : t("Floride · Printemps 2027", "Florida · Spring 2027")}
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            {heading}
          </h1>
          {press ? (
            <>
              {portrait}
              {c.slice(1).map((v, j) =>
                [2, 5].includes(j) ? (
                  <h2 key={j} className="text-2xl font-bold text-cyan-200">
                    {v}
                  </h2>
                ) : (
                  <p key={j}>{v}</p>
                ),
              )}
              <Link className={action} to={recruit}>
                {t("Proposer mon entreprise", "Apply for the pilot")} →
              </Link>
              <p>
                {t("Relations médias", "Media inquiries")} ·{" "}
                <a className="underline" href="tel:+14503286776">
                  +1 450 328-6776
                </a>
              </p>
            </>
          ) : (
            <>
              <p className="text-xl text-cyan-100">
                {t(
                  "Vos prochains clients sont peut-être déjà rentrés au Canada. Aidez-les à déléguer leurs travaux à distance, en français.",
                  "Your next customers may already be back in Canada. Help them arrange repairs from afar in French.",
                )}
              </p>
              <a href="#clara-partner" className={action}>
                {t("Participer au projet pilote", "Join the pilot")} ↓
              </a>
              {portrait}
              <p>{c[7]}</p>
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <h2 className="font-bold text-cyan-200">
                  {t("Territoires prioritaires", "Priority markets")}
                </h2>
                Hollywood · Hallandale Beach · Fort Lauderdale · Pompano Beach ·
                Miami
              </div>
              <p>{c[4]}</p>
              {intake}
              <Link className="block underline" to={release}>
                {t("Lire le communiqué", "Read the press release")}
              </Link>
            </>
          )}
          <Link className="block underline" to={t(fr, en)}>
            {title}
          </Link>
        </article>
      </main>
    );
  }
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950 text-white">
      <Helmet htmlAttributes={{ lang: locale }}>
        <title>{title} | UNPRO</title>
        <meta name="description" content={desc} />
        <link rel="canonical" href={"https://unpro.ca" + t(fr, en)} />
        <link rel="alternate" hrefLang="fr-CA" href={"https://unpro.ca" + fr} />
        <link rel="alternate" hrefLang="en" href={"https://unpro.ca" + en} />
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            inLanguage: locale,
            mainEntity: faq.map(([name, text]) => ({
              "@type": "Question",
              name,
              acceptedAnswer: { "@type": "Answer", text },
            })),
          })}
        </script>
      </Helmet>
      <div className="mx-auto max-w-6xl space-y-10 px-5 pb-48 pt-8">
        <nav className="flex justify-between font-bold">
          <Link to="/">UNPRO.CA</Link>
          <Link to={t(en, fr)}>{t("English", "Français")}</Link>
        </nav>
        <h1 className="max-w-4xl text-4xl font-bold tracking-tight sm:text-6xl">
          {title}
        </h1>
        <p className="max-w-2xl text-xl text-blue-100">{desc}</p>
        <div className="flex flex-wrap gap-3">
          <a className={action} href="#clara-partner">
            {t("Proposer un partenariat", "Propose a partnership")}
          </a>
          <a className={button} href="#markets">
            {t("Explorer les marchés", "Explore markets")} ↓
          </a>
        </div>
        <section className="grid gap-3 md:grid-cols-2">
          {types.map(([name, benefit]) => (
            <a
              key={name}
              href="#clara-partner"
              onClick={() => {
                update(0, name);
                go(1);
              }}
              className="rounded-2xl border border-white/15 bg-white/5 p-5 hover:bg-white/10"
            >
              <h2 className="font-bold text-cyan-200">{name} ↗</h2>
              <p>{benefit}</p>
            </a>
          ))}
        </section>
        <Link className="block text-cyan-200 underline" to={recruit}>
          {t(
            "Floride 2027 · Entrepreneurs francophones",
            "Florida 2027 · French-speaking contractors",
          )}{" "}
          →
        </Link>
        <section id="markets" className="scroll-mt-24 space-y-4">
          <h2 className="text-2xl font-bold">{faq[0][0]}</h2>
          <p>{faq[0][1]}</p>
          <MapContainer
            className="isolate h-72 rounded-2xl"
            center={[45, -95]}
            zoom={3}
            minZoom={2}
            maxZoom={10}
            style={{ background: "#12294a" }}
            scrollWheelZoom={false}
          >
            {outlines.map((ring, i) => (
              <Polygon
                key={i}
                positions={ring as [number, number][]}
                interactive={false}
                pathOptions={{
                  color: "#6999b9",
                  weight: 1,
                  fillColor: "#24577b",
                  fillOpacity: 1,
                }}
              />
            ))}
            <Focus index={city} />
            {cities.map(([name, a, b, g], i) => (
              <CircleMarker
                key={name}
                center={[a, b]}
                radius={city === i ? 13 : 8}
                pathOptions={{
                  color: "#102448",
                  fillOpacity: 1,
                  fillColor: g > 2 ? "#fcc45a" : "#19cce1",
                }}
                eventHandlers={{ click: () => select(i) }}
              >
                <Tooltip permanent={city === i} key={String(city === i)}>
                  {name}
                </Tooltip>
              </CircleMarker>
            ))}
          </MapContainer>
          <input
            type="search"
            className={field}
            aria-label={t("Filtrer les villes", "Filter cities")}
            placeholder={t("Rechercher une ville", "Search cities")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {groups.map((group, g) => {
            const norm = (s: string) =>
              s
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase();
            const list = cities.map(([name, , , j], i) =>
              j === g && norm(name).includes(norm(query)) ? (
                <button
                  key={name}
                  className={city === i ? action : button}
                  aria-pressed={city === i}
                  onClick={() => select(i)}
                >
                  {name}
                </button>
              ) : null,
            );
            return (
              list.some(Boolean) && (
                <div key={group}>
                  <h3 className="mb-2 font-semibold">{group}</h3>
                  <div className="flex flex-wrap gap-2">{list}</div>
                </div>
              )
            );
          })}
          <a
            href="#clara-partner"
            className={action}
            onClick={() => {
              if (city < 0) update(1, query);
              go(0);
            }}
          >
            {city < 0
              ? t("Proposer ma ville", "Propose my city")
              : cities[city][0]}{" "}
            →
          </a>{" "}
          <button
            className={button}
            onClick={() => {
              select(-1);
              search("");
            }}
          >
            {t("Toutes les villes", "All cities")}
          </button>
        </section>
        {intake}
        <h2 className="text-xl font-bold">{faq[1][0]}</h2>
        <p>{faq[1][1]}</p>
      </div>
    </main>
  );
}
