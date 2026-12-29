/**
 * "An update is on its way": asked for just before a release, so nobody is thrown out without a word.
 * Whoever asks names a commit; the version comes from the public repository itself, not from the request.
 */
import type { Express } from "express";

const REPO = "DaryoushDjavadi/cityline";
/** The notice stands this long; a release takes about two minutes. */
export const NOTICE_MS = 6 * 60_000;
const GAP_MS = 20_000;

export async function versionAt(commit: string): Promise<string | null> {
  try {
    const reply = await fetch(`https://raw.githubusercontent.com/${REPO}/${commit}/package.json`, { signal: AbortSignal.timeout(8000) });
    if (!reply.ok) return null;
    return cleanVersion(((await reply.json()) as { version?: unknown }).version);
  } catch {
    return null;
  }
}

export const cleanVersion = (value: unknown): string | null => (typeof value === "string" && /^\d{1,3}\.\d{1,4}\.\d{1,3}$/.test(value) ? value : null);

export function attachUpdates(app: Express, room: { announce: (version: string, ms: number) => number }, find: (commit: string) => Promise<string | null> = versionAt): void {
  let askedAt = -GAP_MS;
  app.post("/api/update", async (request, response) => {
    const commit = (request.body as { commit?: unknown } | undefined)?.commit;
    if (typeof commit !== "string" || !/^[0-9a-f]{40}$/.test(commit)) {
      response.status(400).json({ ok: false, reason: "bad_commit" });
      return;
    }
    const now = Date.now();
    if (now - askedAt < GAP_MS) {
      response.status(429).json({ ok: false, reason: "busy" });
      return;
    }
    askedAt = now;
    const version = await find(commit);
    if (!version) {
      response.status(404).json({ ok: false, reason: "missing" });
      return;
    }
    response.json({ ok: true, version, players: room.announce(version, NOTICE_MS) });
  });
}
