// Descriptive, bounded sample statistics; no inference of authenticity or opinion beyond evidence.
export const TOPICS = {
  quality: /\b(qualite|quality|travail|workmanship|finitions|finish)\b/,
  communication: /\b(communication|reponse|response|expliqu\w*|explain\w*)\b/,
  timing: /\b(delai\w*|ponctu\w*|on time|punctual\w*|retard\w*|late|schedule)\b/,
  price: /\b(prix|price|cout|cost|budget|devis|quote)\b/,
  cleanliness: /\b(propret\w*|nettoy\w*|clean\w*|mess\w*)\b/,
  service: /\b(service|professionnel\w*|professional\w*|courtois\w*|friendly|respect\w*)\b/
} as const;
export type Topic = keyof typeof TOPICS;
const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
export function summarizeReviews(input: unknown) {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const rows = input.slice(0, 20).flatMap(item => {
    if (!item || typeof item !== "object") return [];
    const id = typeof item.review_id === "string" ? item.review_id : "";
    if (id && seen.has(id)) return [];
    if (id) seen.add(id);
    const text = typeof item.snippet === "string" ? normalize(item.snippet.slice(0, 4000)) : "";
    const rating = typeof item.rating === "number" && Number.isInteger(item.rating) && item.rating >= 1 && item.rating <= 5 ? item.rating : null;
    return [{text,rating}];
  });
  const texts = rows.filter(x=>x.text);
  if (!texts.length) return null;
  const ratings = rows.filter(x=>x.rating!==null);
  const mentions = Object.keys(TOPICS).map(topic => {
    const matching = texts.filter(x=>TOPICS[topic as Topic].test(x.text));
    return {topic:topic as Topic, count:matching.length, positiveRatings:matching.filter(x=>x.rating!==null && x.rating>=4).length, lowRatings:matching.filter(x=>x.rating!==null && x.rating<=2).length};
  }).filter(x=>x.count>0).sort((a,b)=>b.count-a.count);
  return {sampleCount:rows.length,textCount:texts.length,ratedCount:ratings.length,
    sampleAverage:ratings.length ? ratings.reduce((s,x)=>s+(x.rating as number),0)/ratings.length : null,
    ratingDistribution:[1,2,3,4,5].map(n=>ratings.filter(x=>x.rating===n).length),
    identicalTexts:texts.length-new Set(texts.map(x=>x.text)).size,
    briefTexts:texts.filter(x=>x.text.split(" ").length<5).length,
    sufficient:texts.length>=3, mentions};
}
