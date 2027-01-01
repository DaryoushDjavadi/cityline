/** All checks in scripts/, four at a time: `npm run alle-tests`. Needs `npm run cloudflare` in a second window. */
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const out = path.join(tmpdir(), "cityline-tests");
mkdirSync(out, { recursive: true });
const only = process.argv[2] ?? "";
const files = readdirSync("scripts").filter((name) => /-tests\.m?ts$/.test(name) && !name.includes("harbor") && name.includes(only));
const bad = [];
const total = files.length;

async function worker() {
  for (let name = files.shift(); name; name = files.shift()) {
    const log = [];
    const code = await new Promise((done) => {
      const run = spawn("npx", ["tsx", `scripts/${name}`], { shell: process.platform === "win32", detached: process.platform !== "win32" });
      const late = setTimeout(() => { try { process.kill(-run.pid, "SIGKILL"); } catch { run.kill("SIGKILL"); } }, 180_000);
      run.stdout.on("data", (part) => log.push(part));
      run.stderr.on("data", (part) => log.push(part));
      run.on("close", (value) => { clearTimeout(late); done(value ?? 1); });
    });
    writeFileSync(path.join(out, `${name}.log`), Buffer.concat(log));
    if (code !== 0) { bad.push(name); console.log(`FEHLER ${name}`); }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
console.log(`${total - bad.length} von ${total} bestanden. Protokolle: ${out}`);
process.exit(bad.length ? 1 : 0);
