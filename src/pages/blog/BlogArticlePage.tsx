/**
 * UNPRO — Blog Article Page
 * Route: /blog/:slug
 * Full SEO: JSON-LD, FAQ, internal links, gated support
 */
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { marked } from "marked";
import { Helmet } from "react-helmet-async";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarDays, Clock, Tag, ArrowRight, ChevronDown, MapPin, Sparkles } from "lucide-react";
import { useState, useEffect } from "react";
import EnrichedFaqAnswer from "@/components/grants/EnrichedFaqAnswer";
import { useEngagementTracking } from "@/hooks/useEngagementTracking";
import LikeShareButtons from "@/components/shared/LikeShareButtons";
import { useAlexVoice } from "@/contexts/AlexVoiceContext";
import ArticleContentWithVisuals from "@/components/blog/ArticleContentWithVisuals";
import { editorialModifiedDate } from "@/seo/editorialDates";
import { useLoadingTimeout } from "@/hooks/useLoadingTimeout";
import { RefreshCw } from "lucide-react";
import BlogImage, { blogImageAlt, absoluteImageUrl } from "@/components/blog/BlogImage";
import { useLanguage } from "@/components/ui/LanguageToggle";
import HydroBillAnalysisPanel from "@/components/blog/HydroBillAnalysisPanel";
import { HYDRO_BILL_ARTICLE_SLUG } from "@/services/clara/hydroBillAnalysisClient";
import { BRAND } from "@/config/branding";

export default function BlogArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const { openAlex } = useAlexVoice();
  useEngagementTracking();
  const reduceMotion = useReducedMotion();
  const { setLang } = useLanguage();

  const { data: article, isLoading, isError, refetch } = useQuery({
    queryKey: ["blog-article", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("blog_articles")
        .select("*")
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle();
      if (error) throw error;
      return data as any;
    },
    enabled: !!slug,
    retry: 0,
    staleTime: 5 * 60 * 1000,
  });

  const lang: "fr" | "en" = article?.language === "en" ? "en" : "fr";
  useEffect(() => { if (article?.language === "fr" || article?.language === "en") setLang(article.language); }, [article?.language]);

  const stuck = useLoadingTimeout(isLoading, 4000, "blog_article");

  // Related articles
  const { data: related } = useQuery({
    queryKey: ["blog-related", lang, article?.category, slug],
    queryFn: async () => {
      const { data } = await supabase
        .from("blog_articles")
        .select("id, title, slug, category, city, reading_time_minutes, featured_image_url")
        .eq("status", "published")
        .eq("category", article.category)
        .eq("language", lang)
        .neq("slug", slug)
        .limit(3);
      return data as any[] || [];
    },
    enabled: !!article?.category,
  });

  // JSON-LD
  const jsonLd = article ? {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.meta_description,
    datePublished: article.published_at,
    dateModified: editorialModifiedDate(article.published_at, article.schema_json?.dateModified),
    wordCount: article.word_count,
    url: `https://unpro.ca/blog/${article.slug}`,
    author: { "@type": "Organization", name: "UNPRO" },
    publisher: { "@type": "Organization", name: "UNPRO", logo: { "@type": "ImageObject", url: BRAND.logoAbsolute } },
    mainEntityOfPage: { "@type": "WebPage", "@id": `https://unpro.ca/blog/${article.slug}` },
    ...(Array.isArray(article.schema_json?.citation) ? { citation: article.schema_json.citation } : {}),
  } : null;

  const faqJsonLd = article?.faq_json?.length ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: article.faq_json.map((f: any) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  } : null;

  if (isLoading && !stuck) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="animate-pulse text-muted-foreground text-sm">Chargement de l'article…</div>
      </div>
    );
  }

  if (isError || (isLoading && stuck) || (!isLoading && !article)) {
    const isTimeout = isLoading && stuck;
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center space-y-5 max-w-md">
          <h1 className="text-2xl font-bold text-foreground">
            {isTimeout ? "Connexion lente détectée" : "Article introuvable"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isTimeout
              ? "Le chargement prend plus de temps que prévu. Vérifiez votre connexion ou réessayez."
              : "Cet article n'est pas disponible pour le moment."}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => refetch()}
              className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-lg font-medium hover:bg-primary/90 transition"
            >
              <RefreshCw className="h-4 w-4" /> Réessayer
            </button>
            <Link
              to="/blog"
              className="inline-flex items-center justify-center gap-2 border border-border px-5 py-2.5 rounded-lg font-medium hover:bg-accent transition text-foreground"
            >
              Retour au blog
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const faqs = article.faq_json || [];
  const internalLinks = (Array.isArray(article.internal_linking_json) ? article.internal_linking_json : [])
    .map((link: any) => ({
      href: link?.target_url ?? link?.url,
      label: link?.anchor_text ?? link?.label,
    }))
    .filter((link: { href?: unknown; label?: unknown }) =>
      typeof link.href === "string" && link.href.trim().length > 0
      && typeof link.label === "string" && link.label.trim().length > 0,
    );

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{article.seo_title || `${article.title} | UNPRO`}</title>
        <meta name="description" content={article.meta_description || ""} />
        <html lang={lang === "en" ? "en-CA" : "fr-CA"} />
        <link rel="canonical" href={`https://unpro.ca/blog/${article.slug}`} />
        {article.translation_slug && <link rel="alternate" hrefLang={lang === "en" ? "en-CA" : "fr-CA"} href={`https://unpro.ca/blog/${article.slug}`} />}
        {article.translation_slug && <link rel="alternate" hrefLang={lang === "en" ? "fr-CA" : "en-CA"} href={`https://unpro.ca/blog/${article.translation_slug}`} />}
        <meta property="og:title" content={article.title} />
        <meta property="og:description" content={article.meta_description} />
        <meta property="og:url" content={`https://unpro.ca/blog/${article.slug}`} />
        <meta property="og:type" content="article" />
        {article.featured_image_url && <meta property="og:image" content={absoluteImageUrl(article.featured_image_url)} />}
        {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
        {faqJsonLd && <script type="application/ld+json">{JSON.stringify(faqJsonLd)}</script>}
      </Helmet>

      <article className="max-w-3xl mx-auto px-4 py-12 space-y-10 text-readable-body">

        {/* Breadcrumb */}
        <nav className="text-sm text-muted-foreground">
          <Link to="/" className="hover:text-primary">{lang === "en" ? "Home" : "Accueil"}</Link>
          {" / "}
          <Link to="/blog" className="hover:text-primary">Blog</Link>
          {" / "}
          <span className="text-foreground">{article.title}</span>
        </nav>

        {/* Header */}
        <motion.header initial={reduceMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            {article.category && <span className="flex items-center gap-1"><Tag className="h-3.5 w-3.5" />{article.category}</span>}
            {article.city && <><span>•</span><span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{article.city}</span></>}
            {article.published_at && <><span>•</span><span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{lang === "en" ? "Published" : "Publié le"} <time dateTime={article.published_at}>{new Date(article.published_at).toLocaleDateString(lang === "en" ? "en-CA" : "fr-CA", { year: "numeric", month: "long", day: "numeric" })}</time></span></>}
            {article.reading_time_minutes && <><span>•</span><span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{article.reading_time_minutes} min</span></>}
          </div>
          <div className="flex items-center justify-between">
            <h1 className="text-3xl md:text-4xl font-bold text-foreground leading-tight">{article.title}</h1>
            <LikeShareButtons
              entityType="blog_article"
              entityId={article.id}
              variant="inline"
              shareTitle={article.title}
              shareUrl={`https://unpro.ca/blog/${article.slug}`}
            />
          </div>
          {article.subtitle && <p className="text-xl text-muted-foreground">{article.subtitle}</p>}
        </motion.header>

        {/* Featured Image */}
        <BlogImage src={article.featured_image_url} alt={blogImageAlt(article, lang)} priority className="rounded-xl" />
        {article.slug === HYDRO_BILL_ARTICLE_SLUG && <HydroBillAnalysisPanel />}
        {article.translation_slug && (
          <Link to={`/blog/${article.translation_slug}`} hrefLang={lang === "en" ? "fr-CA" : "en-CA"} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline">
            {lang === "en" ? "Lire en français" : "Read in English"}
          </Link>
        )}

        {/* Content */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.15 }}
        >
          <ArticleContentWithVisuals html={article.content_html || (article.content_markdown ? (marked.parse(article.content_markdown, { async: false }) as string) : "")} slug={article.slug} title={[article.title, article.seo_title].filter(Boolean).join(" ")} lang={lang} />
        </motion.div>

        {article.slug === "transformer-mauvais-lead-bon-prospect-2027" && (
          <section className="rounded-2xl border border-border bg-card p-5 space-y-3" aria-label="Comment transmettre un lead à UNPRO?">
            <h2 className="text-xl font-bold text-foreground">Comment transmettre un lead à UNPRO?</h2>
            <ol className="list-decimal pl-5 space-y-1 text-foreground">
              <li>Connectez-vous à votre espace entrepreneur.</li>
              <li>Ouvrez « Recycler un lead ».</li>
              <li>Indiquez le client (téléphone ou courriel), la ville, le service, le projet et la raison du transfert.</li>
              <li>Attestez que le client vous a autorisé à transmettre ses coordonnées à UNPRO.</li>
              <li>Suivez le statut dans votre historique : reçue, en évaluation, acceptée ou refusée. Les crédits futurs sont évalués par UNPRO.</li>
            </ol>
            <Link to="/pro/recycler-un-lead" className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 font-semibold text-primary-foreground">Recycler un lead</Link>
          </section>
        )}

        {/* FAQ Section */}
        {faqs.length > 0 && (
          <motion.section initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">{lang === "en" ? "Frequently asked questions" : "Questions fréquentes"}</h2>
            <div className="space-y-2">
              {faqs.map((faq: any, i: number) => (
                <FaqItem key={i} question={faq.question || faq.q} answer={faq.answer || faq.a} />
              ))}
            </div>
          </motion.section>
        )}

        {/* Internal Links */}
        {internalLinks.length > 0 && (
          <motion.section initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="space-y-4">
            <h2 className="text-xl font-semibold text-foreground">{lang === "en" ? "Read also" : "À lire aussi"}</h2>
            <div className="flex flex-wrap gap-2">
              {internalLinks.map((link: any, i: number) => (
                <Link
                  key={i}
                  to={link.href}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-muted text-sm text-muted-foreground hover:bg-accent hover:text-primary transition"
                >
                  {link.label} <ArrowRight className="h-3 w-3" />
                </Link>
              ))}
            </div>
          </motion.section>
        )}

        {/* Related Articles */}
        {related && related.length > 0 && (
          <motion.section initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
            <h2 className="text-xl font-semibold text-foreground mb-4">{lang === "en" ? "Related articles" : "Articles connexes"}</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              {related.map((r: any) => (
                <Link key={r.id} to={`/blog/${r.slug}`} className="group rounded-lg border border-border p-4 hover:shadow-md transition">
                  <h3 className="text-sm font-medium text-foreground group-hover:text-primary line-clamp-2">{r.title}</h3>
                  <span className="text-xs text-muted-foreground mt-1 block">{r.reading_time_minutes || 5} min</span>
                </Link>
              ))}
            </div>
          </motion.section>
        )}

        {/* CTA */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="rounded-xl bg-primary/5 border border-primary/20 p-6 text-center space-y-3"
        >
          <h3 className="text-lg font-semibold text-foreground">{lang === "en" ? "A question about this topic?" : "Une question sur ce sujet?"}</h3>
          <p className="text-muted-foreground text-sm">{lang === "en" ? "Clara, our AI assistant, can help you understand and guide you to the right next step." : "Clara, notre assistante IA, peut vous aider à comprendre et vous guider vers la meilleure solution."}</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => openAlex("general")}
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2.5 rounded-lg font-medium hover:bg-primary/90 transition"
            >
              <Sparkles className="h-4 w-4" /> {lang === "en" ? "Talk to Clara" : "Parler à Clara"}
            </button>
            {article.cta_variant === "contractor" ? (
              <>
                <Link
                  to="/entrepreneurs"
                  className="inline-flex items-center gap-2 border border-border px-6 py-2.5 rounded-lg font-medium hover:bg-accent transition text-foreground"
                >
                  {lang === "en" ? "Are you a contractor? Introduce your business to Clara." : "Vous êtes entrepreneur? Présentez votre entreprise à Clara."} <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/entrepreneurs/audit-ia"
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg font-medium text-primary underline underline-offset-4 hover:text-primary/80 transition"
                >
                  {lang === "en" ? "Free AI audit" : "Audit IA gratuit"} <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            ) : (
              <Link
                to="/decrire-mon-projet"
                className="inline-flex items-center gap-2 border border-border px-6 py-2.5 rounded-lg font-medium hover:bg-accent transition text-foreground"
              >
                {lang === "en" ? "Describe my project" : "Décrire mon projet"} <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </motion.div>
      </article>
    </div>

  );
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  const answerId = `faq-${question.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <div className="border border-border rounded-lg">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={answerId}
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-4 text-left"
      >
        <span className="font-medium text-foreground text-sm">{question}</span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div id={answerId} className="px-4 pb-4"><EnrichedFaqAnswer text={answer} /></div>}
    </div>
  );
}
