/** The word before a release: asked for with a commit, heard by everybody in every room, and by whoever joins meanwhile. */
import assert from "node:assert/strict";
import { MiniApp } from "../server/cf/miniApp.ts";
import { attachUpdates, cleanVersion, NOTICE_MS } from "../server/src/updates.ts";
import { existsSync, readFileSync, statSync } from "node:fs";
import { newer } from "../client/src/version.ts";
import { CHANGELOG, noteIso, sortedNotes } from "../client/src/ui/changelog.ts";
import { missed, NEWS, NEWS_MAX, NEWS_MISSED, unseen } from "../client/src/ui/newsList.ts";

let ok = 0;
const check = (what: string, right: boolean): void => {
  assert(right, what);
  ok += 1;
};
const app = new MiniApp();
const said: [string, number][] = [];
attachUpdates(app.asExpress(), { announce: (version, ms) => said.push([version, ms]) + 1 }, async (commit) => (commit.startsWith("a") ? "0.300.0" : null));
const ask = (commit: unknown) => app.handle(new Request("http://x/api/update", { method: "POST", body: JSON.stringify({ commit }) }));
for (const bad of [undefined, 5, "", "main", "../../x", "A".repeat(40), "a".repeat(39)]) check(`Kein Commit: ${String(bad)}`, (await ask(bad)).status === 400);
check("Niemand hat etwas gehört", said.length === 0);
const answer = await ask("a".repeat(40));
check("Angekündigt", answer.status === 200 && JSON.stringify(await answer.json()) === '{"ok":true,"version":"0.300.0","players":2}');
check("Mit Version und Dauer", said.length === 1 && said[0]![0] === "0.300.0" && said[0]![1] === NOTICE_MS);
check("Nicht gleich noch einmal", (await ask("a".repeat(40))).status === 429 && said.length === 1);
const other = new MiniApp();
attachUpdates(other.asExpress(), { announce: () => { throw new Error("nein"); } }, async () => null);
check("Unbekannter Commit", (await other.handle(new Request("http://x/api/update", { method: "POST", body: JSON.stringify({ commit: "b".repeat(40) }) }))).status === 404);
check("Version", cleanVersion("0.278.0") === "0.278.0" && cleanVersion("<b>") === null && cleanVersion(3) === null && cleanVersion("1.2") === null);
check("Neuer oder nicht", newer("0.278.0", "0.277.9") && newer("0.10.0", "0.9.0") && newer("1.0.0", "0.999.0") && !newer("0.278.0", "0.278.0") && !newer("0.9.0", "0.10.0"));

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
for (const one of NEWS) {
  const file = new URL(`../client/public/news/${one.shot}.webp`, import.meta.url);
  check(`Bild zu ${one.title}`, existsSync(file) && statSync(file).size < 130_000);
  check(`${one.title}: kurz`, one.title.length <= 28 && one.text.length <= 95);
  check(`${one.title}: Version`, CHANGELOG.some((note) => note.version === one.version) && !newer(one.version, version));
}
// The list in the game is sorted by time: a made-up time pushes newer versions down (0.303.72 stood above 0.303.76)
const latest = sortedNotes().slice(0, 20);
check("Patch Notes: neueste Version oben", latest[0]!.version === version);
check("Patch Notes: Uhrzeiten passen zur Reihenfolge der Versionen", latest.every((note, i) => i === 0 || newer(latest[i - 1]!.version, note.version)));
check("Patch Notes: keine Uhrzeit in der Zukunft", Date.parse(noteIso(latest[0]!.at)!) < Date.now() + 30 * 60_000);
check("Jedes Bild nur einmal", new Set(NEWS.map((one) => one.shot)).size === NEWS.length);
check("Neueste zuerst", NEWS.every((one, i) => i === 0 || !newer(one.version, NEWS[i - 1]!.version)));
check("Ohne Gedächtnis die letzten paar", unseen(null, NEWS, "0.278.0").length === NEWS_MAX);
check("Nur Neues", unseen("0.277.0", NEWS, "0.278.0").map((one) => one.shot).join() === "graffiti");
check("Nach langer Pause mehr als sonst", unseen("0.270.0", NEWS, "0.295.0").length === NEWS_MISSED && missed("0.270.0", NEWS, "0.295.0") > NEWS_MISSED);
check("Alles gesehen", unseen("0.278.0", NEWS, "0.278.0").length === 0);
check("Nichts aus der Zukunft", unseen("0.275.0", NEWS, "0.276.0").map((one) => one.shot).join() === "gestalten");
console.log(`update-tests: ${ok} ok`);
