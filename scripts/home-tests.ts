import { buildAnnex, applyCommand, createShowTown, canPlace, cityBuildingRot, cloneProgress, homeStands, mayFurnish, movableCell, parseCommand, ServiceKind, FIXED, HOME_DOOR, PIECES, POOL, ROOMS, freshUpper, hasUpper, isUp, LANDINGS, solids, STAIRS, UP, HOME_KINDS, changeHomes, cleanHome, cleanHomes, freshHome, freshPieces, homeBlocked, homeGround, inPool, homeProblem, snapHome, hangAt, type Home, type HomePiece } from "../shared/src/index.ts";
let count = 0;
let bad = 0;
const ok = (yes: boolean, what: string): void => { count += 1; if (!yes) { bad += 1; console.error("FEHLER:", what); } };

const start = freshPieces();
for (const piece of start) ok(homeProblem(piece, start.filter((other) => other !== piece)) === null, `erster Tag: ${piece.k} ${piece.x}/${piece.z}: ${homeProblem(piece, start.filter((other) => other !== piece))}`);

const S = 0.2;
/** Everything one gets to from the front door, in steps of 0.2. */
function reach(pieces: readonly HomePiece[], from: { x: number; z: number } = HOME_DOOR): Set<string> {
  const seen = new Set<string>();
  const open = [[Math.round(from.x / S), Math.round(from.z / S)]] as [number, number][];
  while (open.length) {
    const [i, j] = open.pop()!;
    if (seen.has(`${i},${j}`) || homeBlocked(i * S, j * S, pieces)) continue;
    seen.add(`${i},${j}`);
    open.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return seen;
}
const at = (set: Set<string>, x: number, z: number): boolean => set.has(`${Math.round(x / S)},${Math.round(z / S)}`);
for (const [name, pieces] of [["leer", []], ["eingerichtet", start]] as const) {
  const set = reach(pieces);
  for (const [room, x, z] of [["Flur", 1, 7], ["Wohnzimmer", 0, 2], ["Schlafzimmer", -4, 6.8], ["Garage", 5.6, 8.8], ["Terrasse", -1, -6], ["Garten", 10, -20], ["Pool", -5, -14]] as const) ok(at(set, x, z), `${name}: ${room} ist zu Fuß erreichbar`);
  ok(![...set].some((key) => { const [x, z] = key.split(",").map((n) => Number(n) * S); return z! > 10 || x! > 15 || x! < -15 || z! < -25; }), `${name}: niemand kommt hinaus`);
}
ok(homeGround(0, -5) === 0 && homeGround(-5, -14) === POOL.floor && inPool(-5, -14), "Pool ist tief");
ok(homeGround(-1, -11.2) > homeGround(-1, -11.8) && homeGround(-1, -11.8) > POOL.floor, "Stufen führen hinein");

// Every piece fits somewhere, no door can be closed by any
for (const kind of PIECES) {
  let spots = 0;
  // What hangs on a wall goes to the wall next to where it is dropped, never in the way, never two on top of each other
  if (kind.area === "wall") {
    const hung = new Map<string, NonNullable<ReturnType<typeof hangAt>>>();
    for (let x = -14.5; x <= 14.5; x += 1) for (let z = -24.5; z <= 9.5; z += 1) {
      const spot = hangAt({ k: kind.id, x, z, r: 0, c: 0 }, []);
      if (spot) hung.set(`${spot.x},${spot.z},${spot.r}`, spot);
    }
    for (const spot of hung.values()) {
      ok(homeProblem(spot, []) === null, `${kind.id} hängt dort nicht`);
      ok(homeProblem({ ...spot }, [spot]) !== null, `${kind.id} hängt doppelt`);
    }
    ok(hung.size > 3, `${kind.id} passt nirgends`);
    continue;
  }
  for (let x = -14.5; x <= 14.5; x += 0.5) for (let z = -24.5; z <= 9.5; z += 0.5) {
    if (homeProblem({ k: kind.id, x, z, r: 0, c: 0 }, [])) continue;
    spots += 1;
    if (!kind.flat && kind.area !== "pool" && !homeBlocked(x, z, [{ k: kind.id, x, z, r: 0, c: 0 }]) && kind.id !== "schirm" && kind.id !== "lichterkette") ok(false, `${kind.id} ist nicht fest`);
  }
  ok(spots > 3, `${kind.id} passt nirgends`);
}
ok(homeProblem({ k: "sofa", x: -5, z: -14, r: 0, c: 0 }, []) !== null, "kein Sofa im Pool");
ok(homeProblem({ k: "ente", x: -5, z: -14, r: 0, c: 0 }, []) === null, "die Ente schwimmt");
ok(homeProblem({ k: "tisch", x: -1.5, z: -3.5, r: 0, c: 0 }, []) !== null, "die Gartentür bleibt frei");
ok(homeProblem({ k: "stuhl", x: (FIXED[0]!.x0 + FIXED[0]!.x1) / 2, z: 5, r: 0, c: 0 }, []) !== null, "nicht ins Auto");
ok(homeProblem({ k: "sofa", x: -5.5, z: -1.25, r: 0, c: 0 }, [{ k: "teppich", x: -5.5, z: -1.25, r: 0, c: 0 }]) === null, "auf dem Teppich geht");

const home = freshHome("p-abc", "Kim", 40);
ok(JSON.stringify(cleanHome(home)) === JSON.stringify(home), "bleibt beim Putzen gleich");
ok(cleanHome({ ...home, pieces: [...home.pieces, { k: "haus", x: 0, z: 0 }, { k: "sofa", x: NaN, z: 1 }, home.pieces[1]] })!.pieces.length === home.pieces.length, "Unsinn fällt heraus");
ok(cleanHome({ ...home, owner: "a b" }) === null && cleanHome({ ...home, cell: -2 }) === null && cleanHome(null) === null, "falsche Angaben");
ok(cleanHomes([home, home]).length === 1 && cleanHomes([home, { ...home, kind: 1, cell: 41 }]).length === 2, "jedes Haus nur einmal, aber mehrere Arten");
ok(cleanHome({ ...home, helpers: ["Lu", "Lu", 5, "<b>"] })!.helpers.join() === "Lu,b", "Helfer");
const one = changeHomes([], home)!;
ok(changeHomes(one, { ...home, owner: "p-xyz" }) === null && changeHomes(one, { ...home, owner: "p-xyz", cell: 41 })!.length === 2, "auf einem Feld nur eins");
ok(mayFurnish(home, "p-abc", "") && !mayFurnish(home, "p-xyz", "Lu") && mayFurnish({ ...home, helpers: ["Lu"] }, "p-xyz", "Lu"), "wer einrichten darf");

// Upstairs
const villa = freshHome("p-abc", "Kim", 42, HOME_KINDS.findIndex((kind) => kind.id === "villa"));
ok(hasUpper(villa) && !hasUpper(home) && JSON.stringify(cleanHome(villa)) === JSON.stringify(villa), "Villa bleibt beim Putzen gleich");
ok(villa.pieces.filter((piece) => isUp(piece.x)).length === freshUpper().length && villa.pieces.length < 70, "oben eingerichtet");
ok(cleanHome({ ...villa, kind: 0 })!.pieces.every((piece) => !isUp(piece.x)), "im Bungalow steht oben nichts");
ok(cleanHome({ ...villa, pieces: [...villa.pieces, { k: "treppe", x: UP - 5, z: 0, r: 0, c: 0 }] })!.pieces.length === villa.pieces.length, "keine zweite Treppe");
for (const spot of LANDINGS) ok(!homeBlocked(spot.x, spot.z, solids(villa)), "vor der Treppe ist frei");
for (const pieces of [[...STAIRS], solids(villa)]) {
  const down = reach(pieces);
  const up = reach(pieces, LANDINGS[1]);
  ok(at(down, LANDINGS[0].x, LANDINGS[0].z) && at(down, 0, 2) && at(down, -4, 6.8) && at(down, 5.6, 8.8), "unten kommt man trotz Treppe überall hin");
  for (const [room, x, z] of [["Wohnzimmer oben", 0, 0], ["Zimmer oben", -4, 6], ["Balkon", -1, -5.6]] as const) ok(at(up, UP + x, z), `${room} ist erreichbar`);
  ok(![...up].some((key) => { const [x, z] = key.split(",").map((n) => Number(n) * S); return x! < UP - 9 || x! > UP + 3 || z! < -7 || z! > 10; }), "niemand fällt vom Balkon");
}
ok(homeProblem({ k: "sofa", x: UP + 2, z: 9, r: 0, c: 0 }, STAIRS) !== null && homeProblem({ k: "liege", x: UP - 5, z: -5.5, r: 1, c: 0 }, []) === null && homeProblem({ k: "sofa", x: UP - 5, z: -5.5, r: 0, c: 0 }, []) !== null, "oben gelten dieselben Regeln");

// In a city
const city = createShowTown("schau-lindenau");
const spots = [...city.services.keys()].filter((i) => canPlace(city, i, "service", { kind: ServiceKind.OwnBungalow }));
const free = spots.filter((i) => !spots.includes(i + 1)).slice(0, 1).concat(spots.slice(5, 7));
const [a, b, c] = free as [number, number, number];
const put = (h: Home, extra = {}) => applyCommand(city, parseCommand({ type: "home", owner: h.owner, home: h, ...extra })!);
ok(!put({ ...home, cell: a }).ok, "ohne Bauen steht nichts da");
ok(put({ ...home, cell: a }, { place: true, rot: 1 }).ok && homeStands(city, city.progress!.homes![0]!) && cityBuildingRot(city, a) === 1, "gebaut");
ok(!canPlace(city, a, "bulldoze") && !applyCommand(city, { type: "bulldoze", cells: [a] }).ok && !movableCell(city, a), "niemand reißt es ab");
ok(!put({ ...home, owner: "p-xyz", cell: a }, { place: true }).ok, "besetzt");
ok(put({ ...home, owner: "p-xyz", kind: 2, cell: b }, { place: true }).ok && city.services[b] === ServiceKind.OwnChalet, "ein Freund baut eine Hütte");
ok(put({ ...home, cell: c, wall: 3 }).ok && city.progress!.homes![0]!.cell === a && city.progress!.homes![0]!.wall === 3, "Einrichten versetzt es nicht");
ok(put({ ...home, cell: c }, { place: true }).ok && city.services[a] === 0 && city.services[c] === ServiceKind.OwnBungalow, "versetzt");
ok(put({ ...home, cell: -1 }, { place: true }).ok && city.services[c] === 0 && city.progress!.homes![0]!.pieces.length === home.pieces.length, "abgebaut, Möbel bleiben");
ok(!applyCommand(city, { type: "service", index: a, kind: ServiceKind.OwnBungalow }).ok, "nicht am Laden vorbei");
ok(cloneProgress(JSON.parse(JSON.stringify(city.progress)))!.homes!.length === 2, "gespeichert");
ok(snapHome(1.13) === 1.25 && ROOMS.length === 11, "Raster");
// Annex and garage
for (const kind of [0, 4]) {
  const house = freshHome("p-anbau", "Ada", 3, kind);
  const before = structuredClone(house.pieces);
  ok(homeBlocked(-9, 0, solids(house)) && homeBlocked(-12, 0, solids(house)) && !at(reach(solids(house)), -12, 0), "ohne Anbau ist dort nichts");
  ok(homeProblem({ k: "sessel", x: -12, z: 0, r: 0, c: 0 }, solids(house)) !== null, "ohne Anbau steht dort auch nichts");
  buildAnnex(house);
  ok(house.annex === 1 && at(reach(solids(house)), -12, 0) && !at(reach(solids(house)), -12, 7), "in den Anbau kommt man hinein");
  ok(homeProblem({ k: "leinwand", x: -12, z: -3.5, r: 0, c: 0 }, solids(house)) === null, "die Leinwand passt hinein");
  ok(homeProblem({ k: "filmplakat", x: -14.75, z: 2.5, r: 1, c: 0 }, solids(house)) === null, "ein Plakat hängt an der neuen Wand");
  house.pieces.push({ k: "kinosessel", x: -12, z: 0, r: 2, c: 1 });
  buildAnnex(house);
  ok(house.annex === 2 && at(reach(solids(house)), -12, 7), "auch nach hinten");
  const again = cleanHome(JSON.parse(JSON.stringify({ ...house, garage: 3 })))!;
  ok(again.annex === 2 && again.garage === 3 && again.pieces.length === before.length + 1, "Ausbau bleibt gespeichert, kein Möbel fällt heraus");
  ok(cleanHome({ ...house, annex: 9, garage: -1 })!.annex === undefined, "Unsinn baut nicht an");
}
// Somebody has furniture where the new door comes
{
  const house = freshHome("p-tuer", "Ada", 3, 0);
  house.pieces = [{ k: "sessel", x: -8.25, z: 0, r: 1, c: 0 }, { k: "regal", x: -8.5, z: -0.25, r: 1, c: 0 }].slice(0, 1);
  buildAnnex(house);
  ok(house.pieces[0]!.x < -9 && cleanHome(JSON.parse(JSON.stringify(house)))!.pieces.length === 1, "was vor der neuen Tür steht, zieht in den Anbau");
}
console.log(`${count - bad} ok, ${bad} Fehler`);
if (bad) process.exit(1);
