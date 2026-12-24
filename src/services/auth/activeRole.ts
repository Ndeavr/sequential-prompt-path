/**
 * UNPRO — Active role resolution (single source of truth).
 *
 * A multi-role account keeps the role it explicitly chose. Without a remembered
 * choice, the safest role held by the account wins:
 * admin > contractor > (partner, condo manager) > homeowner > affiliate.
 *
 * This only decides which space the app opens — access is still enforced by
 * route guards and backend policies.
 */
export const ACTIVE_ROLE_STORAGE_KEY = "unpro_active_role";
/** User id that explicitly chose the stored role (a guest UI mode has none). */
export const ACTIVE_ROLE_OWNER_KEY = "unpro_active_role_owner";

export const ROLE_PRIORITY = [
  "admin",
  "contractor",
  "partner",
  "condo_manager",
  "homeowner",
  "affiliate",
] as const;

/** Highest-priority role held by the account, or null when it has none. */
export function pickDefaultRole(roles: readonly string[] | null | undefined): string | null {
  const held = roles ?? [];
  if (held.length === 0) return null;
  for (const r of ROLE_PRIORITY) if (held.includes(r)) return r;
  return held[0];
}

/** Explicit choice when the account really holds it, otherwise the priority default. */
export function resolveActiveRole(
  roles: readonly string[] | null | undefined,
  chosen?: string | null,
): string | null {
  const held = roles ?? [];
  if (chosen && held.includes(chosen)) return chosen;
  return pickDefaultRole(held);
}

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Role explicitly chosen by this signed-in user (never a guest's UI mode). */
export function readChosenActiveRole(userId: string | null | undefined): string | null {
  if (!userId) return null;
  if (storageGet(ACTIVE_ROLE_OWNER_KEY) !== userId) return null;
  return storageGet(ACTIVE_ROLE_STORAGE_KEY);
}

export function writeChosenActiveRole(role: string, userId: string | null | undefined): void {
  try {
    localStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, role);
    sessionStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, role);
    if (userId) {
      localStorage.setItem(ACTIVE_ROLE_OWNER_KEY, userId);
      sessionStorage.setItem(ACTIVE_ROLE_OWNER_KEY, userId);
    } else {
      localStorage.removeItem(ACTIVE_ROLE_OWNER_KEY);
      sessionStorage.removeItem(ACTIVE_ROLE_OWNER_KEY);
    }
  } catch { /* storage unavailable */ }
}

export function clearChosenActiveRole(): void {
  try {
    for (const k of [ACTIVE_ROLE_STORAGE_KEY, ACTIVE_ROLE_OWNER_KEY]) {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    }
  } catch { /* storage unavailable */ }
}
