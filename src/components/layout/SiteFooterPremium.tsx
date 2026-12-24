/**
 * SiteFooterPremium — Premium dark footer for the global public layout.
 * Replaces SiteFooterIntelligence + SmartFooter. Trust-focused, mobile-first.
 */
import { Link } from "react-router-dom";
import UnproLogo from "@/components/brand/UnproLogo";
import { useLanguage } from "@/components/ui/LanguageToggle";

type FooterLink = { label: string; to: string; labelEn?: string; toEn?: string };

const HOMEOWNER_LINKS: FooterLink[] = [
  { label: "Passeport Maison", to: "/pim" },
  { label: "Score Maison", to: "/dashboard/home-score" },
  { label: "Trouver un entrepreneur", to: "/alex" },
  { label: "Vérifier un entrepreneur", to: "/verifier-entrepreneur" },
  { label: "Intelligence copropriété", to: "/copropriete" },
  { label: "Clara", to: "/alex" },
];

const CONTRACTOR_LINKS: FooterLink[] = [
  { label: "Communauté UNPRO", to: "/communaute" },
  { label: "Être recommandé par l'IA", to: "/entrepreneurs" },
  { label: "Voir comment l'IA voit mon entreprise", to: "/entrepreneurs/audit-ia" },
  { label: "Plans et tarifs", to: "/pricing/entrepreneurs" },
  { label: "Fonctionnement", to: "/comment-fonctionne-ia" },
  { label: "Centre d'aide", to: "/aide" },
];

const RESOURCE_LINKS: FooterLink[] = [
  { label: "Prévisions · Climat et températures", to: "/previsions" },
  { label: "Journal", to: "/journal" },
  { label: "FAQ", to: "/faq" },
  { label: "Partenariats stratégiques", to: "/partenariats-strategiques" },
  { label: "Entrepreneurs en Floride", to: "/entrepreneurs-floride", labelEn: "Florida contractors", toEn: "/florida-contractors" },
  { label: "Partenariats fournisseurs", to: "/fournisseurs" },
];

const TRUST_LINKS: FooterLink[] = [
  { label: "Vérification RBQ", to: "/verifier-entrepreneur" },
];

function Column({ title, items }: { title: string; items: FooterLink[] }) {
  const { lang } = useLanguage();
  return (
    <div>
      <h3 className="text-[11px] uppercase tracking-[0.22em] font-semibold text-foreground/70 mb-5">
        {title}
      </h3>
      <ul className="space-y-3">
        {items.map((it) => (
          <li key={it.to + it.label}>
            <Link
              to={lang === "en" ? (it.toEn ?? (it.to === "/partenariats-strategiques" ? "/strategic-partnerships" : it.to)) : it.to}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors leading-snug"
            >
              {lang === "en" ? (it.labelEn ?? (it.to === "/partenariats-strategiques" ? "Strategic partnerships" : it.label)) : it.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// `alex-immersive` switches the semantic tokens to the dark palette. Without it
// `text-foreground` resolves to the light theme and the whole footer renders
// near-black on near-black (measured contrast 1.05).
export default function SiteFooterPremium() {
  const { lang } = useLanguage();
  const atticLinks = lang === "fr" ? [
    { label: "Rénoclimat · Calculateur d’entretoit", to: "/subventions/renoclimat" },
    { label: "Valeur R de l’entretoit", to: "/valeur-r-isolation-entretoit" },
    { label: "Comparer les isolants", to: "/types-isolants-entretoit" },
  ] : [
    { label: "Rénoclimat · Attic calculator", to: "/en/renoclimat" },
    { label: "Attic R-value", to: "/en/attic-insulation-r-value" },
    { label: "Compare insulation materials", to: "/en/attic-insulation-materials" },
  ];
  return (
    <footer
      aria-label="Pied de page UNPRO"
      className="alex-immersive relative border-t border-white/10"
    >
      <div className="mx-auto max-w-7xl px-6 pt-16 md:pt-20 pb-8">
        {/* Brand block */}
        <div className="max-w-2xl mb-14 md:mb-16">
          <UnproLogo size={168} tone="dark" className="mb-5" />

          <p className="text-base md:text-lg text-foreground/85 leading-relaxed mb-3">
            L'intelligence artificielle au service des propriétaires québécois.
          </p>
          <p className="text-sm md:text-[15px] text-muted-foreground leading-relaxed">
            UNPRO aide les propriétaires à comprendre leur maison, conserver son
            historique, anticiper les problèmes et trouver les bons
            professionnels au bon moment.
          </p>
        </div>

        {/* 4 columns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-12">
          <Column title="Pour les propriétaires" items={HOMEOWNER_LINKS} />
          <Column title="Pour les entrepreneurs" items={CONTRACTOR_LINKS} />
          <Column title={lang === "fr" ? "Ressources" : "Resources"} items={[...RESOURCE_LINKS, ...atticLinks]} />
          <Column title="Confiance" items={TRUST_LINKS} />
        </div>

        {/* Bottom bar */}
        <div className="mt-16 pt-6 border-t border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="italic text-foreground/70">
            Votre maison devrait se souvenir de tout.
          </div>
        </div>
      </div>
    </footer>
  );
}
