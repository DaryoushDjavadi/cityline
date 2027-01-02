/** What this player may do on the islands they came to by boat: only look around, or build along. */
export type VisitRight = "guest" | "helper";

const key = (profile: string | null): string => `cityline-visits-${profile ?? "me"}`;
const MAX = 60;

function read(profile: string | null): Record<string, VisitRight> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key(profile)) ?? "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, VisitRight>) : {};
  } catch {
    return {};
  }
}

export function visitOf(profile: string | null, room: string): VisitRight | null {
  const right = read(profile)[room];
  return right === "guest" || right === "helper" ? right : null;
}

export function noteVisit(profile: string | null, room: string, right: VisitRight): void {
  const all = read(profile);
  delete all[room];
  const kept = Object.entries(all).slice(-MAX + 1);
  try {
    localStorage.setItem(key(profile), JSON.stringify(Object.fromEntries([...kept, [room, right]])));
  } catch {
    // Full storage: the server still knows for this visit
  }
}
