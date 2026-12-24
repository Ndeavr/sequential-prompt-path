// Guests use an unguessable per-visitor folder; signed-in users use their auth UID.
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const FILE = "[A-Za-z0-9_.-]{1,120}";
const GUEST_RE = new RegExp(`^guest/${UUID}/${FILE}$`, "i");
const OWNER_RE = new RegExp(`^(${UUID})/${FILE}$`, "i");

export type Caller = { userId: string | null; isAdmin: boolean };

export function canAnalyzePaintingPath(path: unknown, caller: Caller): boolean {
  if (typeof path !== "string" || path.includes("..")) return false;
  if (GUEST_RE.test(path)) return true;
  const match = OWNER_RE.exec(path);
  if (!match) return false;
  if (caller.isAdmin) return true;
  return !!caller.userId && match[1].toLowerCase() === caller.userId.toLowerCase();
}
