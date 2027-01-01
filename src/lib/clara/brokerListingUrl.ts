/** Existing supported listing portals; parsing only, never retrieves a listing or asserts ownership. */
export function parseBrokerListingUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (!["centris.ca","www.centris.ca","realtor.ca","www.realtor.ca"].includes(url.hostname) ||
        url.protocol !== "https:" || url.username || url.password || url.port || !/\d{5,}/.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}
