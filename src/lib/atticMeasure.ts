export type Point = [number, number];
export const sqft = 10.7639104167;
export function positive(input: string) {
  const n = Number(input.trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// The first two points are the endpoints of the printed scale bar.
export function footprint(points: Point[], metres: number) {
  const [a, b, ...ring] = points;
  if (!a || !b || ring.length < 3 || !(metres > 0)) return 0;
  const scale = Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (scale < 5) return 0;
  const cross = (p: Point, q: Point, r: Point) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const next = (i: number) => ring[(i + 1) % ring.length];
  let twice = 0;
  for (const [i, p] of ring.entries()) {
    const q = next(i);
    twice += cross([0, 0], p, q);
    for (let j = i + 2; j < ring.length; j++) {
      if (i === 0 && j === ring.length - 1) continue;
      const r = ring[j],
        s = next(j);
      if (
        cross(p, q, r) * cross(p, q, s) <= 0 &&
        cross(r, s, p) * cross(r, s, q) <= 0 &&
        [0, 1].every(
          (k) =>
            Math.max(Math.min(p[k], q[k]), Math.min(r[k], s[k])) <=
            Math.min(Math.max(p[k], q[k]), Math.max(r[k], s[k])),
        )
      )
        return 0;
    }
  }
  return (Math.abs(twice) / 2) * (metres / scale) ** 2;
}
export function usableArea(m2: number, excluded: string) {
  const remove = positive(excluded);
  if (excluded.trim() && !remove && Number(excluded.replace(",", ".")) !== 0)
    return 0;
  const area = Math.round(m2 * sqft - remove);
  return Number.isSafeInteger(area) && area > 0 && area <= 100000 ? area : 0;
}

// Only accept explicit metric floor-area labels, never parcel size or valuation.
export function readRoll(text: string) {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const areas = [
    ...normalized.matchAll(
      /aire (?:des |d['’])etages\s*:?\s*([\d \u00a0\u202f]+(?:[.,]\d+)?)\s*m[²2]/g,
    ),
  ];
  const counts = [
    ...normalized.matchAll(
      /nombre (?:des |d['’])etages\s*:?\s*(\d+)\b(?![.,]\d)/g,
    ),
  ];
  if (areas.length !== 1 || counts.length > 1) return null;
  return { area: areas[0][1].replace(/\s/g, ""), floors: counts[0]?.[1] ?? "" };
}
