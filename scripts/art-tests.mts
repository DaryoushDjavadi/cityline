/** Pictures painted by players: size and kind are checked on the server, the city keeps a short list, the flag and the look carry the id. */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { avatarKey, defaultAvatarForSeed, sanitizeAvatarConfig } from "../client/src/ui/avatarConfig.ts";
import { MiniApp } from "../server/cf/miniApp.ts";
import { attachArt } from "../server/src/art.ts";
import { applyCommand, ART_CHARS, ART_KINDS, ART_MAX, ART_SIZE, createCity, isArtId, parseCommand, type ArtEntry } from "../shared/src/index.ts";

let ok = 0;
const check = (what: string, right: boolean): void => {
  assert(right, what);
  ok += 1;
};
/** A real PNG in one colour (checksums are not looked at). */
function png(width: number, height: number, tone: number): string {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2], 8);
  const part = (type: string, data: Buffer): Buffer => {
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    return Buffer.concat([size, Buffer.from(type), data, Buffer.alloc(4)]);
  };
  const bytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), part("IHDR", head), part("IDAT", deflateSync(Buffer.alloc((width * 3 + 1) * height, tone))), part("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

const directory = mkdtempSync(path.join(tmpdir(), "art-"));
const app = new MiniApp();
const clear = attachArt(app.asExpress(), { directory, exists: (code) => code === "teststadt" });
const ask = (url: string, body?: object) => app.handle(new Request(`http://x${url}`, body ? { method: "POST", body: JSON.stringify(body) } : undefined));
const list = async (answer: Response): Promise<{ id?: string; arts: ArtEntry[] }> => await answer.json() as { id?: string; arts: ArtEntry[] };

let id = "";
for (const kind of ART_KINDS) {
  const [w, h] = ART_SIZE[kind];
  const answer = await ask("/api/arts/teststadt", { image: png(w, h, 90), kind, by: "<b>Mila" });
  check(`${kind} wird angenommen`, answer.status === 200);
  const data = await list(answer);
  id = data.id!;
  check(`${kind}: Kennung und Name`, isArtId(id) && data.arts[0]!.id === id && data.arts[0]!.kind === kind && data.arts[0]!.by === "bMila");
  const picture = await ask(`/api/art/${id}`);
  check(`${kind}: Bild kommt zurück`, picture.status === 200 && picture.headers.get("Content-Type") === "image/png");
}
check("Falsche Größe", (await ask("/api/arts/teststadt", { image: png(64, 64, 1), kind: "flag" })).status === 400);
check("Falsche Art", (await ask("/api/arts/teststadt", { image: png(320, 320, 1), kind: "wand" })).status === 400);
for (const image of ["data:image/svg+xml;base64,PHN2Zz4=", `data:image/png;base64,${Buffer.alloc(300, 1).toString("base64")}`, `data:image/png;base64,${"A".repeat(ART_CHARS)}`, 5]) check("Kein Bild", (await ask("/api/arts/teststadt", { image, kind: "flag" })).status === 400);
check("Fremde Stadt", (await ask("/api/arts/andere", { image: png(384, 256, 1), kind: "flag" })).status === 404);
check("Unbekanntes Bild", (await ask("/api/art/..%2Fx")).status === 404 && (await ask("/api/art/0123456789ab")).status === 404);

const twice = await list(await ask("/api/arts/teststadt", { image: png(320, 320, 90), kind: "shirt" }));
check("Dasselbe Bild steht nur einmal da", twice.arts.length === ART_KINDS.length);
for (let i = 0; i < ART_MAX + 3; i += 1) check("Weiteres Bild", (await ask("/api/arts/teststadt", { image: png(320, 320, 100 + i), kind: "shirt" })).status === 200);
const full = await list(await ask("/api/arts/teststadt"));
check("Die ältesten machen Platz", full.arts.length === ART_MAX);
check("Wegwerfen", (await list(await ask("/api/arts/teststadt", { drop: full.arts[0]!.id }))).arts.length === ART_MAX - 1);
check("Zweimal wegwerfen geht nicht", (await ask("/api/arts/teststadt", { drop: full.arts[0]!.id })).status === 404);
clear("teststadt");
check("Mit der Stadt gelöscht", (await list(await ask("/api/arts/teststadt"))).arts.length === 0);
check("Getragene Bilder bleiben", existsSync(path.join(directory, "art", `${id}.png`)) && (await ask(`/api/art/${id}`)).status === 200);
rmSync(directory, { recursive: true, force: true });

const city = createCity(20, 20);
check("Flagge hissen", applyCommand(city, { type: "flag", art: id }).ok && city.progress?.flag === id);
check("Flagge einholen", applyCommand(city, { type: "flag", art: null }).ok && city.progress?.flag === undefined);
check("Nur echte Kennungen", parseCommand({ type: "flag", art: "../x" }) === null && parseCommand({ type: "flag", art: id }) !== null && parseCommand({ type: "flag", art: null }) !== null);

const look = defaultAvatarForSeed("mila");
const worn = sanitizeAvatarConfig({ ...look, artShirt: id, artBoard: id });
check("Aussehen trägt die Bilder", worn.artShirt === id && worn.artBoard === id && avatarKey(worn) !== avatarKey(look));
check("Unsinn fällt weg", sanitizeAvatarConfig({ ...look, artShirt: "<script>", artBoard: "x" }).artShirt === undefined);
console.log(`art-tests: ${ok} ok`);
