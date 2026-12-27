import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const router = read("src/app/router.tsx");
for (const route of [":slug", ":problem/:city"]) {
  assert.ok(router.includes('path="/problems/' + route + '" element={<LegacyProblemRedirect />}'));
  assert.ok(router.includes('path="/probleme/' + route + '"'));
}
assert.ok(router.includes('to={`${to}${search}${hash}`} replace'));
for (const city of ["blainville","mirabel","saint-hyacinthe"]) {
  assert.ok(router.includes('path="/villes/' + city + '" element={<LegacyRedirect to="/ville/' + city + '"'));
  assert.ok(read("src/seo/data/cities.ts").includes('slug: "' + city + '"'));
}
for (const slug of ["fissure-fondation","infiltration-sous-sol"]) {
  assert.ok(read("src/seo/data/problems.ts").includes('slug: "' + slug + '"'));
  assert.ok(router.includes('LegacyRedirect to="/probleme/' + slug + '"'));
}
for (const page of ["ProblemPage","ProblemLocationPage"]) {
  const source = read("src/pages/seo/" + page + ".tsx");
  assert.match(source, /<SeoHead\s+includeAlternates=\{false\}/);
  assert.doesNotMatch(source, /[`"]\/problems\//);
  assert.ok(source.includes("<NotFound />"));
}
assert.doesNotMatch(read("src/seo/services/seoContentService.ts"), /rendez-vous (garanti|confirmé)/i);
console.log("Problem route checks passed");
const service = read("src/pages/seo/ServiceLocationPage.tsx");
assert.doesNotMatch(service, /[`"]\/problems\//);
assert.ok(service.includes('to: `/probleme/${p.slug}/${p.citySlug}`'));
