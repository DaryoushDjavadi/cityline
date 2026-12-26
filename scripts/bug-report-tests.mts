/** 0.213: bug reports – untrusted input, storage, snapshot, restart, broken list. */
import express from "express";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { attachBugReports } from "../server/src/bugReports.ts";
import { cleanBugReport, type BugReport } from "../shared/src/bugReport.ts";

let failed = 0;
function ok(cond: boolean, label: string): void {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed += 1;
}

ok(cleanBugReport({ text: "   " }, "a", "t") === null, "empty text is refused");
ok(cleanBugReport(null, "a", "t") === null, "no body is refused");
const plain = cleanBugReport({ text: "Macht noch keinen Spaß" }, "a", "t")!;
ok(plain.player === "Unbekannt" && plain.severity === undefined && plain.category === undefined, "everything but the text is optional");
const odd = cleanBugReport({ text: "x".repeat(5000), severity: "egal", category: 7, id: "fremd", sentAt: "1999", done: true, snapshot: true }, "a", "t")!;
ok(odd.text.length === 2000 && odd.severity === undefined && odd.category === undefined, "long text is cut, unknown choices are dropped");
ok(odd.id === "a" && odd.sentAt === "t" && !odd.done && !odd.snapshot, "id, time and state come from the server");

const directory = mkdtempSync(path.join(tmpdir(), "cityline-bugs-"));
const forwarded: BugReport[] = [];
async function serve<T>(allow: boolean, work: (url: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  attachBugReports(app, { directory, allow: () => allow, forward: async (report) => { forwarded.push(report); } });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    return await work(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/bugs`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}
const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const list = async (url: string) => ((await (await fetch(url)).json()) as { reports: BugReport[] }).reports;

try {
  const id = await serve(true, async (url) => {
    const sent = (await (await post(url, { text: "Lift hängt", player: "Mia", severity: "schlimm", snapshot: { tool: "ski_lift", city: { cells: [1, 2] } } })).json()) as { report: BugReport };
    const snap = (await (await fetch(`${url}/${sent.report.id}/snapshot`)).json()) as { tool: string };
    ok(sent.report.snapshot && snap.tool === "ski_lift", "snapshot comes back as it was sent");
    ok((await fetch(`${url}/..%2f..%2freports/snapshot`)).status === 404, "ids cannot leave the folder");
    ok((await post(url, { text: "" })).status === 400, "server refuses an empty report");
    ok(forwarded.length === 1 && !("city" in forwarded[0]!), "webhook gets the report without the city");
    return sent.report.id;
  });
  await serve(true, async (url) => {
    ok((await list(url))[0]?.player === "Mia", "reports survive a restart");
    await post(`${url}/${id}/done`, { done: true });
    ok((await list(url))[0]?.done === true, "a report can be ticked off");
    for (let i = 0; i < 62; i += 1) await post(url, { text: `Nr. ${i}`, snapshot: { i } });
    const reports = await list(url);
    const files = readdirSync(path.join(directory, "bug-reports")).filter((name) => name.endsWith(".snap.gz")).length;
    ok(reports.length === 63 && files === 60 && reports.filter((r) => r.snapshot).length === 60, "only the newest snapshots are kept, all texts stay");
  });
  await serve(false, async (url) => ok((await post(url, { text: "x" })).status === 429, "too many reports are slowed down"));
  writeFileSync(path.join(directory, "bug-reports", "reports.json"), "{kaputt");
  await serve(true, async (url) => {
    ok((await list(url)).length === 0 && (await post(url, { text: "geht wieder" })).ok, "a broken list does not stop new reports");
    ok(readdirSync(path.join(directory, "bug-reports")).some((name) => name.includes(".broken-")), "the broken list is kept aside");
  });
} finally {
  rmSync(directory, { recursive: true, force: true });
}

if (failed > 0) {
  console.error(`${failed} FAILED`);
  process.exit(1);
}
console.log("bug-report-tests: ALL PASSED");
process.exit(0);
