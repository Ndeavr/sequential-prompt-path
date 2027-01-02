/** UNPRO Connect — embed addresses. Dependency-free so loggers and layouts can import it. */
export const EMBED_PREFIXES = ["/embed/", "/en/embed/"] as const;
export const isEmbedPath = (pathname: string): boolean => EMBED_PREFIXES.some(prefix => pathname.startsWith(prefix));
