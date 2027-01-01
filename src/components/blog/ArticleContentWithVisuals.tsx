import BlockArticleParagraphReadable from "@/components/articles/BlockArticleParagraphReadable";
import {
  CompatibilityConstellation,
  DecisionModelComparison,
  THREE_QUOTES_ARTICLE_SLUG,
  ThreeQuotesTimeline,
} from "@/components/blog/ThreeQuotesEditorialVisuals";
import { pastEditionNotice, pastEditionYear } from "@/seo/editorialDates";

const VISUAL_MARKERS = /<!--unpro:(timeline|compatibility|comparison)-->/g;

interface ArticleContentWithVisualsProps {
  html: string;
  slug: string;
  /** Stored title and SEO title; a year that is already over adds a reference-year notice. */
  title?: string | null;
  lang?: "fr" | "en";
}

export default function ArticleContentWithVisuals({ html, slug, title, lang = "fr" }: ArticleContentWithVisualsProps) {
  if (slug !== THREE_QUOTES_ARTICLE_SLUG) {
    const pastYear = slug === "pavage-asphalte-laval-entree-garage" ? undefined : pastEditionYear(title);
    return <>
      {slug === "pavage-asphalte-laval-entree-garage" && (
        <aside className="mb-6 border-l-2 border-border bg-muted p-4 text-sm text-foreground" aria-label="Contexte des prix">
          Les fourchettes de prix ci-dessous datent de 2024. Elles sont conservées comme référence historique,
          et ne constituent pas une estimation actuelle. Demandez une évaluation actuelle pour votre terrain et vos travaux.
        </aside>
      )}
      {pastYear && (
        <aside className="mb-6 border-l-2 border-border bg-muted p-4 text-sm text-foreground" aria-label={lang === "en" ? "Reference year" : "Année de référence"}>
          {pastEditionNotice(pastYear, lang)}
        </aside>
      )}
      <BlockArticleParagraphReadable html={html} />
    </>;
  }

  const parts = html.split(VISUAL_MARKERS);

  return (
    <>
      {parts.map((part, index) => {
        if (part === "timeline") return <ThreeQuotesTimeline key={`timeline-${index}`} />;
        if (part === "compatibility") return <CompatibilityConstellation key={`compatibility-${index}`} />;
        if (part === "comparison") return <DecisionModelComparison key={`comparison-${index}`} />;
        if (!part.trim()) return null;
        return <BlockArticleParagraphReadable key={`content-${index}`} html={part} />;
      })}
    </>
  );
}
