import { useParams } from "react-router-dom";
import { SEO_CITIES } from "@/seo/data/cities";
import { getProblemBySlug } from "@/seo/data/problems";
import ProblemLocationPage from "./ProblemLocationPage";
import ProblemPage from "./ProblemPage";

// The sitemap includes active database problems outside the static SEO catalogue.
// Keep the original local pages when available and never invent city-specific costs.
export default function ProblemeLocationFrPage() {
  const { problem, city } = useParams();
  if (problem && !getProblemBySlug(problem) && SEO_CITIES.some(c => c.slug === city)) {
    return <ProblemPage />;
  }
  return <ProblemLocationPage />;
}
