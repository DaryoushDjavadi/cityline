/** Bug report of a player. Only the text is required; everything else is optional. */
export const BUG_SEVERITIES = [
  { id: "klein", label: "Kleinigkeit" },
  { id: "stoert", label: "Stört" },
  { id: "schlimm", label: "Richtig schlimm" },
] as const;

export const BUG_CATEGORIES = [
  { id: "absturz", label: "Absturz / hängt" },
  { id: "gameplay", label: "Gameplay" },
  { id: "bauen", label: "Bauen" },
  { id: "steuerung", label: "Steuerung" },
  { id: "grafik", label: "Grafik" },
  { id: "sound", label: "Sound" },
  { id: "koop", label: "Koop" },
  { id: "idee", label: "Idee" },
] as const;

export type BugSeverity = (typeof BUG_SEVERITIES)[number]["id"];
export type BugCategory = (typeof BUG_CATEGORIES)[number]["id"];

export interface BugReport {
  id: string;
  /** Server clock, ISO. */
  sentAt: string;
  player: string;
  text: string;
  place?: string;
  severity?: BugSeverity;
  category?: BugCategory;
  version?: string;
  /** What was going on, one line ("Stadt · Snowboard · 2 Spieler"). */
  scene?: string;
  snapshot: boolean;
  done: boolean;
}

const line = (value: unknown, max: number): string =>
  typeof value === "string" ? value.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : "";

/** Clean report from untrusted input, or null when there is no text. Id and time always come from the server. */
export function cleanBugReport(raw: unknown, id: string, sentAt: string): BugReport | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const text = line(body.text, 2000);
  if (!text) return null;
  const place = line(body.place, 160);
  const version = line(body.version, 32);
  const scene = line(body.scene, 200);
  const severity = BUG_SEVERITIES.find((s) => s.id === body.severity)?.id;
  const category = BUG_CATEGORIES.find((c) => c.id === body.category)?.id;
  return {
    id,
    sentAt,
    player: line(body.player, 40) || "Unbekannt",
    text,
    ...(place ? { place } : {}),
    ...(severity ? { severity } : {}),
    ...(category ? { category } : {}),
    ...(version ? { version } : {}),
    ...(scene ? { scene } : {}),
    snapshot: false,
    done: false,
  };
}
