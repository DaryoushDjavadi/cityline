/**
 * Erlebnispark: Fotopunkt, Mechaniker und Pannen, Schaufütterung, Gäste anklicken, Aussichtsplattform.
 * Reine Sim-Prüfungen (keine Bilder, kein Browser), plus Spielstand-Rundreise und alte Stände.
 *   npx tsx scripts/park-features-tests.ts
 */
import {
  EMERGENCY_FEE,
  EMERGENCY_TICKS,
  FLAT_INFO,
  GRID_SIZE,
  INSPECT_DEFAULT,
  INSPECT_TICKS,
  MECH,
  ParkCrowd,
  PHOTO_COST,
  PHOTO_FAIR,
  PHOTO_PRICE_MAX,
  PHOTO_REFUND,
  SHOW,
  ServiceKind,
  Zone,
  activeShows,
  applyCommand,
  careStatus,
  cellIndex,
  cityToSave,
  cleanCoasters,
  cloneZoo,
  createCity,
  ensureProgress,
  guestActivity,
  guestIdentity,
  guestMoodName,
  guestThoughts,
  inspectionIn,
  isBroken,
  parkReport,
  parkIndex,
  parkRides,
  parseZooOp,
  photoShare,
  rateFlat,
  rideRefs,
  saveToCity,
  stepZoo,
  suggestPhotoPiece,
  viewFromTower,
  zooOf,
  type CityState,
  type FlatRide,
  type PieceKind,
  type ZooOp,
} from "../shared/src/index.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}
/** Written for the old 40×40 park: its entrance (20, 39) is at (30, 59) today. */
const P = (x: number, y: number) => parkIndex(x + 10, y + 20);
const zoo = (city: CityState) => zooOf(city)!;
const run = (city: CityState, op: ZooOp) => applyCommand(city, { type: "zoo", zoo: op });
const ticks = (city: CityState, n: number) => { for (let k = 0; k < n; k += 1) { city.tick += 1; stepZoo(city); } };
const line = (x0: number, y0: number, x1: number, y1: number) => {
  const out: number[] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) out.push(P(x, y));
  return out;
};

/** Town with a Tierpark, paths along y = 8 and x = 20, one savanne with animals and two stands. */
function park(seed = 7): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 500_000;
  ensureProgress(city);
  ok(applyCommand(city, { type: "road", cells: Array.from({ length: 20 }, (_, x) => cellIndex(city, x + 2, 10)) }).ok, "road");
  for (let x = 2; x < 14; x += 1) { const i = cellIndex(city, x, 12); city.zones[i] = Zone.Residential; city.levels[i] = 2; }
  ok(applyCommand(city, { type: "service", index: cellIndex(city, 20, 12), kind: ServiceKind.Tierpark }).ok, "Tierpark");
  ok(run(city, { op: "pbuild", kind: "path", cells: line(20, 4, 20, 39) }).ok, "main path");
  ok(run(city, { op: "pbuild", kind: "path", cells: line(8, 8, 32, 8) }).ok, "cross path");
  ok(run(city, { op: "pbuild", kind: "savanne", cells: [P(21, 27)] }).ok, "savanne");
  for (const species of ["zebra", "zebra", "giraffe"]) ok(run(city, { op: "buy", cell: P(21, 27), species, origin: "breeder" }).ok, `buy ${species}`);
  ok(run(city, { op: "pbuild", kind: "food", cells: [P(19, 20)] }).ok, "food stand");
  ok(run(city, { op: "pbuild", kind: "drink", cells: [P(19, 22)] }).ok, "drink stand");
  ticks(city, 4);
  return city;
}

const SPOT = P(18, 6);
const SPOT2 = P(14, 6);
const flatOf = (city: CityState, id?: number): FlatRide => zoo(city).flats!.find((f) => id === undefined || f.id === id)!;
function openFlat(city: CityState, kind: "carousel" | "tower" = "carousel", tile = SPOT): FlatRide {
  ok(run(city, { op: "fplace", kind, tile }).ok, `place ${kind}`);
  const flat = zoo(city).flats!.at(-1)!;
  ok(run(city, { op: "cstate", coaster: flat.id, state: "open" }).ok, `open ${kind}`);
  return flat;
}

// 1. Aussichtsplattform: buildable, rated, the view over habitats counts.
{
  const city = park();
  const funds = city.funds;
  const r = run(city, { op: "fplace", kind: "tower", tile: SPOT });
  ok(r.ok, `Aussichtsplattform placed (${r.reason ?? "ok"})`);
  const tower = flatOf(city);
  ok(tower.kind === "tower" && tower.state === "closed", "tower closed at first");
  ok(funds - city.funds >= FLAT_INFO.tower.cost, "costs money");
  ok(tower.excitement > 0 && tower.intensity >= 0, "ratings known");
  const plain = rateFlat("tower", 0, 0);
  const seen = rateFlat("tower", 0, 2);
  ok(seen.excitement > plain.excitement, `view raises excitement (${plain.excitement} → ${seen.excitement})`);
  ok(viewFromTower(zoo(city).habitats, tower.tile) === 0, "no habitat in sight from the first spot");
  ok(viewFromTower(zoo(city).habitats, P(18, 24)) >= 1, "a tower next to the savanne sees it");
  ok(flatOf(city).name.length > 0 && FLAT_INFO.tower.name === "Aussichtsplattform", "German name");
  const grid = rideRefs(zoo(city).coasters).length + parkRides(zoo(city)).length;
  ok(grid >= 1, "tower counts as a ride of the park");
}

// 2. Fotopunkt on a flat ride: build, price, income, remove.
{
  const city = park();
  const flat = openFlat(city);
  const before = city.funds;
  const r = run(city, { op: "cphoto", coaster: flat.id });
  ok(r.ok && before - city.funds === PHOTO_COST, `Fotopunkt costs ${PHOTO_COST}`);
  ok(flat.photo?.price === PHOTO_FAIR && flat.photo.at === 0, "default price, at 0 on a flat ride");
  ok(parkRides(zoo(city)).find((x) => x.id === flat.id)?.photo === PHOTO_FAIR, "ride ref carries the photo price");
  ok(run(city, { op: "cphoto", coaster: flat.id, price: PHOTO_PRICE_MAX + 1 }).reason === "photo_price", "price above max rejected");
  ok(run(city, { op: "cphoto", coaster: flat.id, price: 5 }).ok && flat.photo?.price === 5, "price changed");
  ok(photoShare(6, 5) > 0 && photoShare(6, 0) > photoShare(6, PHOTO_PRICE_MAX), "cheaper photos sell better");
  const funds = city.funds;
  ticks(city, 1600);
  ok(flat.riders > 0, "the ride has guests");
  ok((flat.photo?.sold ?? 0) > 0 && (flat.photo?.revenue ?? 0) > 0, `photos sold (${flat.photo?.sold}) for ${flat.photo?.revenue} €`);
  const eco = parkReport(zoo(city), city.tick)!.economy;
  ok((eco.rides.find((x) => x.id === flat.id)?.photoRevenue ?? 0) > 0, "economy reports photo revenue");
  const poor = park();
  const pf = openFlat(poor);
  poor.funds = PHOTO_COST - 1;
  ok(run(poor, { op: "cphoto", coaster: pf.id }).reason === "funds", "no photo point without money");
  const refundFrom = city.funds;
  ok(run(city, { op: "cphoto", coaster: flat.id, remove: true }).ok && !flat.photo, "removed");
  ok(city.funds - refundFrom === Math.round(PHOTO_COST * PHOTO_REFUND), "half refunded");
  ok(run(city, { op: "cphoto", coaster: flat.id, remove: true }).reason === "photo_none", "nothing to remove twice");
}

// 3. Fotopunkt on a coaster: placed on a track piece, can move, must stay on the track.
{
  const city = park();
  ok(run(city, { op: "cstation", tile: P(12, 7), dir: 1 }).ok, "station");
  const c = zoo(city).coasters![0];
  ok(run(city, { op: "cphoto", coaster: c.id }).reason === "photo_track", "no photo point without track");
  for (const piece of ["straight", "straight", "up", "straight"] as PieceKind[]) ok(run(city, { op: "cpiece", coaster: c.id, piece }).ok, `piece ${piece}`);
  ok(run(city, { op: "cphoto", coaster: c.id }).ok, "photo point");
  const at = suggestPhotoPiece(c.pieces);
  ok(c.photo?.at === at && c.pieces[at] === "straight", `placed on a straight piece (${at})`);
  ok(run(city, { op: "cphoto", coaster: c.id, at: 0 }).ok && c.photo?.at === 0, "moved");
  ok(run(city, { op: "cphoto", coaster: c.id, at: 99 }).reason === "photo_track", "beyond the track rejected");
  // Cutting the track shorter pulls the camera back onto it.
  ok(run(city, { op: "cphoto", coaster: c.id, at: 3 }).ok, "move to last piece");
  ok(run(city, { op: "cundo", coaster: c.id }).ok, "undo");
  ok((c.photo?.at ?? 0) <= c.pieces.length - 1, "camera stays on the shortened track");
  ok(rideRefs(zoo(city).coasters)[0].photo === c.photo?.price, "ref price");
}

// 4. Pannen: without a mechanic the Notdienst comes (slow, costs money).
{
  const city = park();
  const flat = openFlat(city);
  ticks(city, 40);
  flat.broken = city.tick;
  ok(isBroken(flat), "broken");
  ok(parkRides(zoo(city)).find((x) => x.id === flat.id)?.state === "closed", "a broken ride is closed for guests");
  ok(flat.state === "open", "stored state stays open (it reopens by itself)");
  ok(careStatus(flat, zoo(city).jobs, city.tick) === "broken", "status: broken");
  const funds = city.funds;
  ticks(city, EMERGENCY_TICKS - 20);
  ok(isBroken(flat), "still broken before the Notdienst arrives");
  ticks(city, 60);
  ok(!isBroken(flat), "repaired by the Notdienst");
  ok(city.funds <= funds - EMERGENCY_FEE + 2000, "Notdienst fee was paid (income aside)");
  ok(parkRides(zoo(city)).find((x) => x.id === flat.id)?.state === "open", "open again");
  ok((flat.wear ?? 0) < 100, "wear dropped");
}

// 5. Pannen: a mechanic walks to the ride and repairs it.
{
  const city = park();
  const flat = openFlat(city);
  ok(run(city, { op: "mech", hire: true }).ok, "hire");
  ok(zoo(city).mechanics?.length === 1, "one mechanic");
  const cost = city.funds;
  ticks(city, 24);
  flat.broken = city.tick;
  ticks(city, 4);
  const job = zoo(city).jobs?.find((j) => j.ride === flat.id);
  ok(job && job.fix && job.mech === 0, "a repair job was handed out");
  ok(job!.travel >= 1 && job!.work > 0, "walk and work times");
  ok(careStatus(flat, zoo(city).jobs, city.tick) === "repair", "status: mechanic on the way");
  ticks(city, job!.travel + job!.work + 8);
  ok(!isBroken(flat), "mechanic fixed it before the Notdienst would have");
  ok(city.funds > cost - 400, "no emergency fee");
  ticks(city, job!.travel + 8);
  ok(!(zoo(city).jobs ?? []).some((j) => j.ride === flat.id), "job cleared when the mechanic is home");
  for (let i = 0; i < MECH.max; i += 1) run(city, { op: "mech", hire: true });
  ok((zoo(city).mechanics?.length ?? 0) === MECH.max, `at most ${MECH.max} mechanics`);
  ok(run(city, { op: "mech", hire: true }).ok === false, "fifth mechanic rejected");
  ok(new Set(zoo(city).mechanics).size === MECH.max, "names are unique");
  ok(run(city, { op: "mech", hire: false, name: zoo(city).mechanics![0] }).ok && zoo(city).mechanics!.length === MECH.max - 1, "dismissed by name");
  const poor = park();
  poor.funds = MECH.cost - 1;
  ok(run(poor, { op: "mech", hire: true }).reason === "funds", "no mechanic without money");
}

// 6. Wartung: inspection interval, a mechanic inspects on time, "nie" never does.
{
  const city = park();
  const flat = openFlat(city);
  ok(run(city, { op: "mech", hire: true }).ok, "hire");
  ok(run(city, { op: "cinspect", coaster: flat.id, level: 9 }).reason === "insp_level", "bad level rejected");
  ok(run(city, { op: "cinspect", coaster: flat.id, level: 1 }).ok && flat.insp === 1, "interval set");
  flat.wear = 40;
  flat.serviced = city.tick;
  const due = inspectionIn(flat, city.tick);
  ok(due > 0 && due <= INSPECT_TICKS[1], `next inspection in ${due} ticks`);
  let seen = false;
  for (let i = 0; i < INSPECT_TICKS[1] + 80; i += 1) {
    ticks(city, 1);
    if (zoo(city).jobs?.some((j) => j.ride === flat.id && !j.fix)) seen = true;
  }
  ok(seen, "an inspection job happened");
  ok((flat.wear ?? 0) < 40, `inspection reduced wear (${flat.wear})`);
  ok(run(city, { op: "cinspect", coaster: flat.id, level: INSPECT_DEFAULT }).ok && flat.insp === undefined, "default interval stores nothing");
  ok(run(city, { op: "cinspect", coaster: flat.id, level: 0 }).ok && inspectionIn(flat, city.tick) === -1, "never = no inspection due");
}

// 7. Schaufütterung.
{
  const city = park();
  const cell = P(21, 27);
  const happyBefore = zoo(city).animals.map((a) => a.happy);
  const funds = city.funds;
  const r = run(city, { op: "show", cell });
  ok(r.ok, `show started (${r.reason ?? "ok"})`);
  ok(funds - city.funds === SHOW.cost, `costs ${SHOW.cost}`);
  ok(activeShows(zoo(city), city.tick) === 1, "one show running");
  ok(run(city, { op: "show", cell }).reason === "show_running", "not twice at once");
  ok(zoo(city).animals.every((a, i) => a.happy >= happyBefore[i]), "animals are happier");
  ok(zoo(city).staffNote?.text.includes("Schaufütterung"), "notice");
  ticks(city, SHOW.ticks + 4);
  ok(activeShows(zoo(city), city.tick) === 0, "show is over");
  ok(run(city, { op: "show", cell }).reason === "show_cooldown", "cooldown");
  ticks(city, SHOW.cooldown);
  ok(run(city, { op: "show", cell }).ok, "again after the cooldown");
  ok(run(city, { op: "show", cell: P(5, 5) }).ok === false, "no habitat there");
  const empty = park();
  ok(run(empty, { op: "pbuild", kind: "wald", cells: [P(26, 30)] }).ok, "second habitat (empty)");
  ok(run(empty, { op: "show", cell: P(26, 30) }).reason === "show_empty", "no animals, no show");
  // The crowd walks over to watch.
  const crowd = new ParkCrowd(5);
  crowd.setLayout(zoo(city).park!, zoo(city).habitats, parkRides(zoo(city)), zoo(city).prices);
  for (let i = 0; i < 200; i += 1) crowd.update(0.1, 20);
  ok(typeof crowd.attract === "function", "crowd can be attracted");
  crowd.attract(cell, 10);
  for (let i = 0; i < 200; i += 1) crowd.update(0.1, 20);
  ok(crowd.walkers.length > 0, "crowd still walks");
}

// 8. Gäste: identity, needs and thoughts.
{
  const a = guestIdentity(11, 3);
  const b = guestIdentity(11, 3);
  ok(a.name === b.name && a.cash === b.cash, "identity is deterministic");
  ok(a.name.includes(" ") && a.cash >= 30, `a name and a purse (${a.name}, ${a.cash} €)`);
  const city = park();
  openFlat(city);
  const crowd = new ParkCrowd(9);
  crowd.setLayout(zoo(city).park!, zoo(city).habitats, parkRides(zoo(city)), zoo(city).prices);
  for (let i = 0; i < 900; i += 1) crowd.update(0.1, 30);
  const live = crowd.walkers.filter((w) => w.state !== "gone");
  ok(live.length > 5, `a crowd (${live.length})`);
  ok(live.every((w) => w.name && w.cash >= 0 && w.happy >= 0 && w.happy <= 100 && w.hunger >= 0 && w.hunger <= 100 && w.thirst >= 0 && w.energy <= 100 && w.nausea >= 0), "every guest has name, purse and needs in range");
  ok(live.some((w) => w.age > 0), "guests age");
  const ctx = { rideName: (id: number) => (id === flatId(city) ? "Karussell" : undefined), now: crowd.time };
  const one = live[0];
  ok(guestMoodName(one.happy).length > 0 && guestActivity(one, ctx).length > 0, "mood and activity texts");
  const thoughts = guestThoughts({ ...one, hunger: 90, thirst: 90 }, ctx);
  ok(thoughts.length > 0 && thoughts.some((t) => /Hunger|Durst/i.test(t.text)), "hungry guests say so");
  ok(thoughts.every((t) => t.icon && t.text), "thoughts have icon and text");
  const again = new ParkCrowd(9);
  again.setLayout(zoo(city).park!, zoo(city).habitats, parkRides(zoo(city)), zoo(city).prices);
  for (let i = 0; i < 900; i += 1) again.update(0.1, 30);
  ok(JSON.stringify(again.walkers.map((w) => [w.id, w.name, Math.round(w.x * 100)])) === JSON.stringify(crowd.walkers.map((w) => [w.id, w.name, Math.round(w.x * 100)])), "same seed, same crowd");
}
function flatId(city: CityState): number {
  return zoo(city).flats?.[0]?.id ?? -1;
}

// 9. Spielstand: Rundreise, alte Stände, Server-Operationen.
{
  const city = park();
  const flat = openFlat(city);
  run(city, { op: "cphoto", coaster: flat.id, price: 4 });
  run(city, { op: "cinspect", coaster: flat.id, level: 2 });
  run(city, { op: "mech", hire: true });
  const mechName = zoo(city).mechanics![0];
  run(city, { op: "show", cell: P(21, 27) });
  flat.broken = city.tick;
  flat.wear = 55;
  ticks(city, 6);
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city))));
  const z = zoo(loaded);
  const f = z.flats!.find((x) => x.id === flat.id)!;
  ok(f.photo?.price === 4 && f.insp === 2, "photo and interval survive a save");
  ok(z.mechanics?.length === 1 && z.mechanics[0] === mechName, "mechanic survives");
  ok(z.habitats.some((h) => typeof h.show === "number"), "running show survives");
  ok(z.jobs === undefined || z.jobs.every((j) => j.mech < (z.mechanics?.length ?? 0)), "jobs stay consistent");
  // Old saves have none of it: loading adds nothing, nothing breaks, rides stay open.
  const old = park();
  openFlat(old);
  const legacy = JSON.parse(JSON.stringify(cityToSave(old)));
  const lz = legacy.meta?.progress?.zoo;
  ok(lz, "found the zoo in the save");
  for (const entry of lz.flats ?? []) for (const key of ["photo", "wear", "broken", "insp", "serviced"]) delete entry[key];
  delete lz.mechanics;
  delete lz.jobs;
  for (const h of lz.habitats ?? []) { delete h.show; delete h.showAt; }
  const back = saveToCity(legacy);
  ok(zoo(back).flats?.length === 1 && zoo(back).flats![0].state === "open", "old save loads, ride still open");
  ticks(back, 400);
  ok(zoo(back).flats![0].riders >= 0 && inspectionIn(zoo(back).flats![0], back.tick) >= -1, "old save keeps running with default care");
  ok(cloneZoo(undefined) === undefined, "empty clone is fine");
  ok(cleanCoasters([]).length === 0, "no coasters, no problem");
  // Hostile input: bad values are cleaned.
  const messy = cloneZoo({ ...JSON.parse(JSON.stringify(zoo(city))), mechanics: ["x".repeat(80), 5, "A", "A", "B", "C", "D", "E"], jobs: [{ ride: 999, mech: 0, start: 1, travel: 2, work: 3 }, "nope"] })!;
  ok((messy.mechanics?.length ?? 0) <= MECH.max, "mechanics capped");
  ok(!(messy.jobs ?? []).some((j) => j.ride === 999), "jobs for unknown rides dropped");
  const photoJunk = cloneZoo({ ...JSON.parse(JSON.stringify(zoo(city))), flats: [{ ...JSON.parse(JSON.stringify(flat)), photo: { at: -4, price: 9999 } }] })!;
  ok(!photoJunk.flats?.[0].photo || (photoJunk.flats[0].photo.price <= PHOTO_PRICE_MAX && photoJunk.flats[0].photo.at >= 0), "photo values clamped");
  // Server-side parsing of the new operations.
  ok(parseZooOp({ op: "mech", hire: true })?.op === "mech", "parse mech");
  ok(parseZooOp({ op: "mech", hire: false, name: "Uwe" })?.op === "mech", "parse mech fire");
  ok(parseZooOp({ op: "mech", hire: "yes" }) === null, "mech needs a real boolean");
  ok(parseZooOp({ op: "cinspect", coaster: 1, level: 3 })?.op === "cinspect", "parse cinspect");
  ok(parseZooOp({ op: "cinspect", coaster: 1, level: 99 }) === null, "cinspect level out of range");
  ok(parseZooOp({ op: "cphoto", coaster: 1, price: 3, at: 2 })?.op === "cphoto", "parse cphoto");
  ok(parseZooOp({ op: "cphoto", coaster: "x" }) === null, "cphoto needs an id");
  ok(parseZooOp({ op: "show", cell: 0 })?.op === "show", "parse show");
  ok(parseZooOp({ op: "show", cell: -3 }) === null, "show cell out of range");
  ok(parseZooOp({ op: "fplace", kind: "tower", tile: 5 })?.op === "fplace", "parse tower placement");
}

console.log(`✓ park-features-tests: ${checks} Prüfungen`);
