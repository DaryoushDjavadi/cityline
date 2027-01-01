/**
 * Bilder für die Bausatz-Karten im Baumenü: rendert jedes Gebäude aus den Spielmodellen.
 * Nach Änderungen an Modellen neu ausführen: npx tsx scripts/karten-bilder.mts
 * Nur ein Teil, zum Beispiel die Zoo-Bilder: npx tsx scripts/karten-bilder.mts tier_ moebel_
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";
import { DIRT_KINDS, ITEM_KINDS, SKATE_KINDS, SNOW_KITS, SPECIES, WAKE_KINDS } from "../shared/src/index.ts";
import { BUILD_MENU } from "../client/src/ui/buildMenu.ts";

const OUT = path.resolve("client/public/karten");
/** Werkzeug → Modell, wo der Name abweicht. */
const MODEL: Record<string, string> = {
  own_bungalow: "ownBungalow", own_strand: "ownBeach", own_berg: "ownChalet", own_stadt: "ownTown", own_villa: "ownVilla",
  water: "waterworks", windmill: "windTurbine", solarpark: "solarPark", waveplant: "wavePlant", hydroplant: "hydroPlant", coalplant: "coalPlant", gasstation: "gasStation", ski_lift: "skiLift", ski_lodge: "skiLodge", ski_rental: "skiRental",
  snow_cannon: "snowCannon", hunting_stand: "huntingStand", tackle_shop: "tackleShop", lightning_rod: "lightningRod", fp_kicker: "fpKicker", fp_rail: "fpRail", fp_box: "fpBox", fp_pipe: "fpPipe", deco_allotment: "deco0", deco_picnic: "deco1", deco_playground: "deco2", deco_orchard: "deco3", deco_pitch: "deco4", deco_pingpong: "deco5", apartments: "apartments~2", tower: "tower~2",
};
const tools = [...BUILD_MENU.flatMap((category) => category.items.map((item) => item.tool as string)), "lift_0", "lift_1", "lift_2", "lift_3", "lift_4"];
/** Baumenü im Erlebnispark: Dateiname pk_… (Doppelpunkt wird Unterstrich). */
const park = ["path", "entrance", "coaster", "rafting", "pitbike", "flat_carousel", "flat_wheel", "flat_bumper", "flat_tower", "food", "drink", "souvenir", "toilet", "bench", "bin", "tree", "flowers", "savanne", "wald", "wasser", "polar", "wiese", "janitor", "mechanic", "act_artist", "act_mascot"];
tools.push(...park.map((name) => `pk_${name}`));
/** Zoo-Menüs: Foto jeder Tierart und jedes Gegenstands fürs Gehege. */
tools.push(...SPECIES.map((species) => `tier_${species.id}`), ...ITEM_KINDS.map((kind) => `moebel_${kind}`));
/** Teile für den Skatepark. */
tools.push(...DIRT_KINDS.map((kind) => `skate_${kind}`), ...SKATE_KINDS.map((kind) => `skate_${kind}`));
/** Hindernisse und Strecke fürs Wakeboard. */
tools.push("wake_route", "wake_custom_rail", ...WAKE_KINDS.map((kind) => `wake_${kind}`));
/** Rad im Werkzeug „Landschaft“. */
tools.push("tf_land", "tf_raise", ...["peak", "ridge", "terrace", "smooth", "lower", "flatten", "waterpit", "paint", "clear", "grow", "mat_1", "mat_2", "mat_3", "mat_4", "size_small", "size_medium", "size_large", "size_mountain", "size_giant"].map((id) => `tf_${id}`));
/** Auswahl-Rad beim langen Drücken. */
tools.push(...["walk", "skate", "pitbike", "snow", "ski", "surf", "wake", "dive", "jetski", "kite", "sail", "boat", "car", "bmx", "sled", "more", "signal", "search", "race", "place", "photo", "tour", "friend", "fest", "calls", "digger"].map((kind) => `rad_${kind}`));
/** Karte der Einsätze. */
tools.push(...["feuer", "rtw", "streife", "flucht"].map((id) => `einsatz_${id}`));
tools.push(...["board", "powder", "twintip", "racer", "blades"].map((id) => `kit_${id}`));
const only = process.argv.slice(2);
if (only.length) tools.splice(0, tools.length, ...tools.filter((tool) => only.some((start) => tool.startsWith(start))));

const COATS = Object.fromEntries(SPECIES.map((species) => [species.id, species.color]));

const server = await createServer({ root: "client", server: { port: 5199, hmr: false }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
await page.route("**/karten-leer", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }));
await page.goto("http://localhost:5199/karten-leer");
await page.addScriptTag({ content: "window.__name = (f) => f;" });
const images = await page.evaluate(async ({ tools, MODEL, COATS, WAKE_LIST, SNOW_KITS }) => {
  const load = (url: string) => import(/* @vite-ignore */ url);
  const T = await load("/@id/three");
  const { buildModels } = await load("/src/render/models.ts");
  const { buildTourismModel } = await load("/src/render/tourismModel.ts");
  const { buildParkingModel } = await load("/src/render/parkingModel.ts");
  const { buildGreenModels } = await load("/src/render/cityGreens.ts");
  const models = new Map<string, any>([...buildModels(), buildTourismModel(), buildParkingModel(), ...buildGreenModels()].map((m: any) => [m.key, m.geometry]));

  // Sessellifte: Sessel oder Kabine am Seil; im Baumenü die Station
  const lift = await load("/src/render/skiLiftModels.ts");
  const { compose } = await load("/src/render/models.ts");
  const { buildRotorGeometry, buildWindHeadGeometry } = await load("/src/render/models.ts");
  const { mergeGeometries } = await load("/@id/three/examples/jsm/utils/BufferGeometryUtils.js");
  const mast = models.get("windTurbine");
  const top = [buildRotorGeometry().rotateZ(0.4), buildWindHeadGeometry()].map((g: any) => g.translate(0, 15.4, 0));
  const plain = (g: any) => { const out = g.index ? g.toNonIndexed() : g; for (const name of Object.keys(out.attributes)) if (!["position", "normal", "color"].includes(name)) out.deleteAttribute(name); return out; };
  models.set("windTurbine", mergeGeometries([mast.clone(), ...top].map(plain)));
  models.set("skiLift", compose(lift.stationParts(0, false)));

  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(480, 480);
  renderer.toneMapping = T.NeutralToneMapping;
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xe9ecff, 0xd8b896, 2.1));
  const sun = new T.DirectionalLight(0xffdcb4, 3.4);
  sun.position.set(-10, 16, 14);
  scene.add(sun);
  const small = document.createElement("canvas");
  small.width = small.height = 160;
  const pen = small.getContext("2d")!;
  pen.imageSmoothingQuality = "high";

  // Werkzeuge ohne eigenes Modell: kleine Szenen aus Grundkörpern
  const mat = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true });
  const box = (g: any, x: number, y: number, z: number, w: number, h: number, d: number, c: number, rz = 0) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); m.rotation.z = rz; g.add(m); return m;
  };
  const round = (g: any, x: number, y: number, z: number, r0: number, r1: number, h: number, c: number, n = 8) => {
    const m = new T.Mesh(new T.CylinderGeometry(r0, r1, h, n), mat(c)); m.position.set(x, y, z); g.add(m); return m;
  };
  const arrow = (g: any, y: number, down: boolean, color: number) => {
    round(g, 0, y, 0, 0.55, 0.55, 2.2, color, 12);
    round(g, 0, y + (down ? -1.9 : 1.9), 0, down ? 1.5 : 0, down ? 0 : 1.5, 1.8, color, 12);
  };
  const GRASS = 0x9fbf6b, EARTH = 0xa8713f, SAND = 0xe8cf94, ROCK = 0x8d8790, SEA = 0x2c86b8, PLUM = 0x645d6e, CREAM = 0xe4d8c4, WHITE = 0xfaf6ee, RED = 0xd9482c, YELLOW = 0xf5b83a, WOOD = 0x8e5531;
  const land = (g: any, top = GRASS) => { box(g, 0, 0.8, 0, 9.4, 1.6, 9.4, EARTH); box(g, 0, 1.8, 0, 9.6, 0.5, 9.6, top); };
  const SCENES: Record<string, (g: any) => void> = {
    road: (g) => { box(g, 0, 0.3, 0, 10, 0.6, 10, CREAM); box(g, 0, 0.5, 0, 6.6, 0.6, 10.02, PLUM); for (const z of [-3.6, 0, 3.6]) box(g, 0, 0.84, z, 0.35, 0.1, 1.9, WHITE); },
    avenue: (g) => { box(g, 0, 0.3, 0, 10, 0.6, 10, 0xc98a62); box(g, 0, 0.5, 0, 5.4, 0.6, 10.02, PLUM); for (const z of [-3.6, 0, 3.6]) box(g, 0, 0.84, z, 0.35, 0.1, 1.9, WHITE); for (const x of [-3.9, 3.9]) { box(g, x, 0.8, 0, 1.3, 0.5, 9.4, GRASS); for (const z of [-3, 3]) { round(g, x, 2, z, 0.2, 0.28, 2.4, WOOD); round(g, x, 4.2, z, 0.7, 1.35, 2.6, 0x6f9f4a, 7); } for (const z of [-1, 0, 1]) box(g, x, 1.25, z, 0.5, 0.5, 0.5, z ? RED : YELLOW); } },
    line: (g) => { land(g); for (const x of [-3, 3]) { round(g, x, 4.8, 0, 0.22, 0.3, 6, WOOD); box(g, x, 7.2, 0, 0.3, 0.3, 3, WOOD); } for (const z of [-1.2, 1.2]) for (let i = 0; i < 6; i += 1) { const t = (i + 0.5) / 6; box(g, -3 + 6 * t, 7.4 - Math.sin(t * Math.PI) * 0.8, z, 1.05, 0.12, 0.12, 0x3c313b, Math.cos(t * Math.PI) * -0.4); } box(g, 0, 2.2, 3, 9, 0.7, 0.7, 0x2f9c9c); },
    dirt: (g) => { land(g); box(g, 0, 2.08, 0, 2.4, 0.12, 9.7, 0xb98a55); for (const [x, z, w] of [[-1.15, -3, 0.5], [1.2, -0.6, 0.6], [-1.1, 2.4, 0.7], [1.15, 3.6, 0.4]]) box(g, x, 2.1, z, w, 0.14, 1.3, 0xa8713f); for (const [x, z] of [[-3.4, -2.6], [3.3, 2.2], [-3.1, 3.2]]) { round(g, x, 3, z, 0.18, 0.26, 1.9, WOOD); round(g, x, 5, z, 0, 1.3, 2.9, 0x5c8a45, 7); } for (const [x, z] of [[3.1, -2.9], [-2.6, 0.6]]) round(g, x, 2.3, z, 0.4, 0.6, 0.6, ROCK, 6); },
    lamp: (g) => { box(g, 0, 0.3, 0, 4.4, 0.6, 4.4, CREAM); round(g, 0, 4, 0, 0.16, 0.26, 7, PLUM); round(g, 0, 7.9, 0, 0.75, 0.45, 1.3, 0xffdf8e); round(g, 0, 8.8, 0, 0.1, 0.95, 0.5, PLUM); },
    fill: (g) => { box(g, 0, 0.7, 0, 9.4, 1.4, 9.4, SEA); box(g, 1.6, 1.3, 1.6, 6, 1.6, 6, EARTH); box(g, 1.6, 2.2, 1.6, 6.2, 0.4, 6.2, GRASS); },
    raise: (g) => { land(g); box(g, 0, 3, 0, 5, 2, 5, EARTH); box(g, 0, 4.2, 0, 5.2, 0.5, 5.2, GRASS); arrow(g, 6.9, false, RED); },
    flatten: (g) => { land(g); round(g, 0, 3.4, 0, 1.6, 1.6, 6.4, YELLOW, 16).rotation.z = Math.PI / 2; box(g, 0, 3.4, 2.8, 0.5, 0.5, 4, PLUM); },
    tf_raise: (g) => { land(g); round(g, 0, 3.6, 0, 0.6, 3.8, 3.4, GRASS, 9); arrow(g, 7.4, false, RED); },
    tf_lower: (g) => { box(g, 0, 0.6, 0, 9.4, 1.2, 9.4, ROCK); for (const [x, z, w, d] of [[-3.6, 0, 2.2, 9.4], [3.6, 0, 2.2, 9.4], [0, -3.6, 5, 2.2], [0, 3.6, 5, 2.2]]) { box(g, x, 2, z, w, 1.8, d, EARTH); box(g, x, 3.1, z, w, 0.5, d, GRASS); } arrow(g, 5.6, true, RED); },
    tf_flatten: (g) => { land(g); box(g, 0, 2.9, 1, 7.4, 1.7, 0.5, YELLOW); box(g, 0, 3.6, -1.6, 3.2, 2, 3.6, YELLOW); box(g, 0, 5.2, -2, 2.4, 1.6, 2.2, PLUM); },
    tf_waterpit: (g) => { box(g, 0, 0.6, 0, 9.4, 1.2, 9.4, EARTH); box(g, 0, 1.5, 0, 5.4, 0.8, 5.4, SEA); for (const [x, z, w, d] of [[-3.6, 0, 2.2, 9.4], [3.6, 0, 2.2, 9.4], [0, -3.6, 5, 2.2], [0, 3.6, 5, 2.2]]) box(g, x, 1.8, z, w, 1.4, d, GRASS); },
    tf_paint: (g) => { const c = [GRASS, SAND, EARTH, ROCK]; for (let i = 0; i < 4; i += 1) box(g, i % 2 ? 2.4 : -2.4, 1, i > 1 ? 2.4 : -2.4, 4.6, 2, 4.6, c[i]); },
    tf_peak: (g) => { land(g); round(g, 0, 4.6, 0, 1.15, 4.1, 5.2, ROCK, 7); round(g, 0, 8.2, 0, 0, 1.15, 2.1, WHITE, 7); },
    tf_ridge: (g) => { land(g); for (const [z, h] of [[-3.2, 5.6], [0, 4.4], [3.2, 5]]) { round(g, 0, 2 + h / 2, z, 0, 3, h, ROCK, 5); round(g, 0, 2 + h * 0.86, z, 0, 0.9, h * 0.3, WHITE, 5); } },
    tf_terrace: (g) => { land(g); for (const [i, w] of [8.4, 6, 3.6].entries()) { box(g, 0, 2.9 + i * 1.9, (w - 8.4) / 2, 9.2, 1.9, w, EARTH); box(g, 0, 3.8 + i * 1.9, (w - 8.4) / 2, 9.4, 0.4, w + 0.2, GRASS); } },
    tf_smooth: (g) => { land(g); const hill = new T.Mesh(new T.SphereGeometry(4.3, 24, 12), mat(GRASS)); hill.scale.y = 0.62; hill.position.y = 1.9; g.add(hill); },
    tf_clear: (g) => { land(g); round(g, -1.6, 3, -0.6, 1.5, 1.9, 2, WOOD, 9); round(g, -1.6, 4.05, -0.6, 1.3, 1.3, 0.12, SAND, 9); const log = round(g, 1.9, 2.9, 2, 0.8, 0.8, 5, WOOD, 9); log.rotation.z = Math.PI / 2; log.rotation.y = 0.6; box(g, -0.4, 5.6, -0.6, 0.45, 4.4, 0.45, EARTH, -0.5); box(g, -1.5, 7.1, -0.6, 1.9, 1.5, 0.5, RED, -0.5); },
    tf_grow: (g) => { land(g); for (const [x, z, k] of [[-2, -1.4, 1.25], [2.2, 0.2, 1], [-0.6, 2.8, 0.7]]) { round(g, x, 2 + k, z, 0.3 * k, 0.4 * k, 2 * k, WOOD); round(g, x, 2 + 3.2 * k, z, 0, 1.9 * k, 3.6 * k, 0x5c8a45, 7); } round(g, 2.8, 2.5, 3.2, 0.5, 0.9, 1, ROCK, 6); },
    tf_land: (g) => { land(g); round(g, -1.6, 4.4, -1.6, 0, 3.1, 5.2, ROCK, 7); round(g, -1.6, 6.2, -1.6, 0, 1.05, 1.7, WHITE, 7); box(g, 2.3, 2.1, 2.4, 3.6, 0.2, 3.4, SEA); for (const [x, z] of [[2.8, -2.6], [-3.2, 2.8]]) { round(g, x, 2.8, z, 0.2, 0.28, 1.6, WOOD); round(g, x, 4.6, z, 0, 1.2, 2.6, 0x5c8a45, 7); } },
    ...Object.fromEntries([GRASS, EARTH, SAND, ROCK].map((c, i) => [`tf_mat_${i + 1}`, (g: any) => land(g, c)])),
    ...Object.fromEntries([["small", 0.9], ["medium", 1.6], ["large", 2.4], ["mountain", 3.3], ["giant", 4.3]].map(([id, r]: any) => [`tf_size_${id}`, (g: any) => { land(g); round(g, 0, 2.3, 0, r, r, 0.5, YELLOW, 24); }])),
    bulldoze: (g) => { box(g, 0, 0.2, 0, 9, 0.4, 9, CREAM); for (const x of [-1.8, 1.8]) box(g, x, 1.2, -0.8, 1.2, 1.7, 5.4, PLUM); box(g, 0, 2.7, -1, 3.2, 1.7, 4.6, YELLOW); box(g, 0, 4.4, -1.6, 2.6, 1.9, 2.4, YELLOW); box(g, 0, 4.5, -0.35, 2.1, 1.3, 0.1, 0x9ad1e6); box(g, 0, 1.6, 3, 6, 2.4, 0.5, RED); for (const x of [-1.8, 1.8]) box(g, x, 1.5, 1.8, 0.4, 0.4, 2.4, PLUM); },
  };

  const fences = await load("/src/render/fenceModels.ts");
  const fenceMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  ["holz", "garten", "weide", "hecke", "eisen", "piste", "feldstein", "ziegel", "burg", "tor"].forEach((id, kind) => {
    SCENES[`fence_${id}`] = (g) => {
      const put = (geometry: any, x: number, z: number, turn = 0) => { const m = new T.Mesh(geometry, fenceMat); m.position.set(x, 0, z); m.rotation.y = turn; g.add(m); };
      if (id === "tor") { put(fences.fenceGate(0), 0, 0); for (const x of [-2.5, 2.5]) put(fences.fencePost(0), x, 0); box(g, 0, -0.2, 0, 6, 0.4, 3.4, GRASS); return; }
      const stand = kind === 8 ? fences.fenceTower() : fences.fencePost(kind);
      box(g, 0, -0.2, 0, 6, 0.4, 6, GRASS);
      put(fences.fenceRun(kind), 0, -2.5); put(fences.fenceRun(kind), -2.5, 0, Math.PI / 2);
      for (const [x, z] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5]]) put(stand, x, z);
    };
  });
  for (const id of [0, 1, 2, 3, 4]) SCENES[`lift_${id}`] = (g) => {
    g.add(new T.Mesh(compose(lift.carrierParts(id)), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, color: id === 2 || id === 4 ? lift.CABIN_PAINTS[0] : 0xffffff })));
    const rope = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 3, 6), mat(PLUM)); rope.rotation.x = Math.PI / 2; rope.position.y = 0.06; g.add(rope);
  };

  // Erlebnispark
  const vertex = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const people = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.86 });
  const { parkObjectGeometry } = await load("/src/render/parkModels.ts");
  const { flatShowGroup } = await load("/src/render/flatLayer.ts");
  const { carGeometry, raftBoatGeometry } = await load("/src/render/coasterLayer.ts");
  const { buildPitbikeGroup } = await load("/src/render/pitbikeModel.ts");
  const { animalGeometry, itemGeometry, patternColor } = await load("/src/render/zooModels.ts");
  const { STAFF_LOOKS, buildArticulatedStaffRig } = await load("/src/render/staffFigure.ts");
  const { StaffLayer } = await load("/src/render/staffLayer.ts");
  const paint = (geometry: any, color: number) => new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, color }));
  for (const kind of ["entrance", "food", "drink", "souvenir", "toilet", "bench", "bin", "tree", "flowers"]) SCENES[`pk_${kind}`] = (g) => g.add(new T.Mesh(parkObjectGeometry(kind), vertex));
  for (const kind of ["carousel", "wheel", "bumper", "tower"]) SCENES[`pk_flat_${kind}`] = (g) => g.add(flatShowGroup(kind, vertex));
  SCENES.pk_path = (g) => { box(g, 0, 0.5, 0, 10, 1, 10, GRASS); box(g, 0, 0.7, 0, 6.6, 1, 10.02, 0xe6c896); for (const x of [-3.5, 3.5]) box(g, x, 0.8, 0, 0.5, 1, 10.02, WHITE); for (let i = 0; i < 9; i += 1) box(g, (i % 3) * 2 - 2, 1.21, Math.floor(i / 3) * 3 - 3 + (i % 2) * 0.6, 1.7, 0.05, 2.2, i % 2 ? 0xdcb884 : 0xf0d8ae); };
  SCENES.pk_coaster = (g) => {
    const train = paint(carGeometry(), RED); train.position.y = 0.16; g.add(train);
    for (const x of [-0.27, 0.27]) { const rail = round(g, x, 0.12, 0, 0.05, 0.05, 2.1, 0x2c7fb8); rail.rotation.x = Math.PI / 2; }
    for (let i = 0; i < 5; i += 1) box(g, 0, 0.05, i * 0.44 - 0.88, 0.62, 0.06, 0.09, 0x2c7fb8);
  };
  SCENES.pk_rafting = (g) => { const boat = paint(raftBoatGeometry(), YELLOW); boat.position.y = 0.1; g.add(boat); round(g, 0, 0, 0, 1.05, 1.05, 0.12, 0x3fa0cc, 18); };
  SCENES.pk_pitbike = (g) => { const bike = buildPitbikeGroup(RED); bike.root.rotation.y = 2.05; g.add(bike.root); };
  const ANIMALS: Record<string, [string, number]> = { savanne: ["lion", 0xe6c67c], wald: ["bear", 0x7f9a52], wasser: ["seal", 0x4bb6c0], polar: ["penguin", 0xf7f4ec], wiese: ["alpaca", 0xacd070] };
  for (const [habitat, [species, ground]] of Object.entries(ANIMALS)) SCENES[`pk_${habitat}`] = (g) => {
    const { model, body, pattern } = animalGeometry(species);
    const animal = new T.Group(); animal.add(new T.Mesh(body, vertex), new T.Mesh(pattern, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, color: patternColor(COATS[species]!, model, 0, 0.4) })));
    const size = new T.Box3().setFromObject(animal).getSize(new T.Vector3()).length();
    animal.scale.setScalar(4 / size); animal.rotation.y = 0.5; animal.position.y = 0.3; g.add(animal);
    round(g, 0, 0.15, 0, 1.75, 1.75, 0.3, ground, 10); round(g, 0, -0.08, 0, 1.75, 1.6, 0.2, EARTH, 10);
  };
  for (const [species, coat] of Object.entries(COATS)) SCENES[`tier_${species}`] = (g) => {
    const { model, body, pattern } = animalGeometry(species);
    const animal = new T.Group(); animal.add(new T.Mesh(body, vertex), new T.Mesh(pattern, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, color: patternColor(coat, model, 0, 0.4) })));
    animal.rotation.y = -0.12; g.add(animal);
  };
  for (const kind of ["food", "water", "toy", "shelter", "plant", "rock", "tree", "pool", "hay"]) SCENES[`moebel_${kind}`] = (g) => g.add(new T.Mesh(itemGeometry(kind), vertex));
  for (const role of ["janitor", "mechanic"]) SCENES[`pk_${role}`] = (g) => { const rig = buildArticulatedStaffRig(STAFF_LOOKS[role], people); rig.root.rotation.y = 0.3; g.add(rig.root); };
  for (const kind of ["artist", "mascot"]) SCENES[`pk_act_${kind}`] = (g) => {
    const layer = new StaffLayer(new T.Scene(), vertex, false) as any;
    layer.buildActs({ acts: [{ id: 1, kind, tile: 1830 }] });
    const act = layer.acts[0].group; act.position.set(0, 0, 0); act.rotation.set(0, 0.3, 0);
    act.traverse((o: any) => { if (o.isSprite) o.visible = false; });
    for (const o of [...act.children]) if (o.isSprite) act.remove(o);
    g.add(act);
  };

  const { pieceGeometry } = await load("/src/render/skateModels.ts");
  const SKATE_LOOK: Record<string, number> = { quarter: 0, vert: 2, spine: 5, bowl: 2, kicker: 1, funbox: 2, pyramid: 5, stairs: 0, rail: 1, slant: 0, rainbow: 5, ledge: 1, pad: 4, bench: 3 };
  const { wakePieceGeometry } = await load("/src/walk/wakeCourse.ts");
  const sea = (g) => { const water = new T.Mesh(new T.CylinderGeometry(11, 11, 0.5, 48), new T.MeshStandardMaterial({ color: 0x4fb0b8, roughness: 0.4 })); water.position.y = -0.3; g.add(water); };
  const { buildCustomRailGeometry } = await load("/src/render/customRailLayer.ts");
  SCENES.wake_custom_rail = (g) => {
    const geo = buildCustomRailGeometry(
      { id: 1, profile: "ribbed", color: 0, points: [{ x: -5, z: -2.5, h: 0.7 }, { x: 0, z: 0.6, h: 1.5 }, { x: 5, z: 2.8, h: 0.85 }] },
      () => ({ y: 0, wet: false }),
    );
    if (geo) { const piece = new T.Mesh(geo, vertex); piece.rotation.y = 0.45; g.add(piece); }
  };
  for (const kind of WAKE_LIST) SCENES[`wake_${kind}`] = (g) => { const piece = new T.Mesh(wakePieceGeometry(kind), vertex); piece.rotation.y = kind === "kicker" || kind === "big" ? Math.PI + 0.5 : 0.95; g.add(piece); };
  SCENES.wake_route = (g) => {
    sea(g);
    for (let i = 0; i < 26; i += 1) { const a = (i / 26) * Math.PI * 2; const dash = new T.Mesh(new T.BoxGeometry(0.45, 0.12, 1.1), new T.MeshStandardMaterial({ color: 0xf6ebd9 })); dash.position.set(Math.sin(a) * 8, 0.05, Math.cos(a) * 6); dash.rotation.y = Math.atan2(Math.cos(a) * 8, -Math.sin(a) * 6); g.add(dash); }
    for (const [x, z] of [[8, 0], [-8, 0], [0, 6], [0, -6]]) { const buoy = new T.Mesh(new T.SphereGeometry(1.1, 18, 12), new T.MeshStandardMaterial({ color: x === 0 ? 0xf5b83a : 0xd9482c, roughness: 0.5 })); buoy.position.set(x, 0.5, z); g.add(buoy); }
  };
  for (const [i, kind] of ['dirtkick', 'dirttable', 'dirtdouble', 'dirtroll', 'dirtwhoops', 'dirtberm', 'dirtgate'].entries()) SCENES[`skate_${kind}`] = (g) => { const piece = new T.Mesh(pieceGeometry(kind, i % 3), vertex); piece.rotation.y = kind === 'dirtgate' ? 0.3 : kind === 'dirtberm' ? 3.1 : 1.25; g.add(piece); };
  for (const [kind, paint] of Object.entries(SKATE_LOOK)) SCENES[`skate_${kind}`] = (g) => { const piece = new T.Mesh(pieceGeometry(kind, paint), vertex); piece.rotation.y = kind === "stairs" ? 0.15 : ["rail", "slant", "rainbow", "ledge", "bench"].includes(kind) ? 1.15 : Math.PI + 0.1; g.add(piece); };

  // Auswahl-Rad
  const { buildAvatarRig } = await load("/src/render/avatarBuilder.ts");
  const { defaultAvatarForSeed } = await load("/src/ui/avatarConfig.ts");
  const { buildExcavatorRig } = await load("/src/render/excavatorModel.ts");
  const { buildSkateboard } = await load("/src/render/skateRider.ts");
  const { buildBoardModel } = await load("/src/render/boardModel.ts");
  const { buildResearchBoatGeometry } = await load("/src/render/boatModels.ts");
  const { LandCraft, carNamed } = await load("/src/render/landCraft.ts");
  const { loadFleet } = await load("/src/render/cityFleet.ts");
  const { jetskiCraft } = await load("/src/render/jetskiModel.ts");
  const { gateGeometry } = await load("/src/render/raceLayer.ts");
  const { boatHull, kiteShape, sailSet } = await load("/src/render/waterCraft.ts");
  const { buildSnowboard, buildSkis } = await load("/src/render/skiResortLayer.ts");
  const { buildBinding } = await load("/src/render/riderGear.ts");
  /** Upright with the top sheet to the viewer. */
  const stand = (g: any, thing: any, lean: number) => { const hold = new T.Group(); thing.rotation.x = Math.PI / 2; hold.add(thing); hold.rotation.set(-0.2, 0.35, lean); g.add(hold); };
  const { buildCar } = await load("/src/render/trainModel.ts");
  SCENES.train = (g) => {
    box(g, 0, -0.75, -2.7, 0.8, 1.5, 12, CREAM);
    box(g, 0, -3, -2.7, 1.1, 3.2, 1.1, 0xe4d8c4);
    for (const [z, turn] of [[0, 0], [-5.5, Math.PI]]) { const { body, glass, door, doorX } = buildCar(0, RED, true); const car = new T.Group(); car.add(new T.Mesh(body, vertex), new T.Mesh(glass, vertex)); for (const side of [-1, 1]) for (const half of [-1, 1]) { const d = new T.Mesh(door, vertex); d.position.set(side * doorX, 0, half * 0.42); car.add(d); } car.position.z = z; car.rotation.y = turn; g.add(car); }
    g.rotation.y = 0.5;
  };
  SCENES.rad_walk = (g) => {
    const rig = buildAvatarRig(defaultAvatarForSeed("Cityline"), { articulated: true });
    const u = rig.userData as any;
    for (const [name, x] of [["leftLeg", -0.6], ["rightLeg", 0.5], ["leftKnee", 0.35], ["rightKnee", 0.7], ["leftArm", 0.6], ["rightArm", -0.6], ["leftElbow", -0.7], ["rightElbow", -0.7]] as const) if (u[name]) u[name].rotation.x = x;
    rig.rotation.y = 0.75; g.add(rig);
  };
  SCENES.rad_skate = (g) => { const b = buildSkateboard(); b.rotation.set(-0.35, 1.9, 0.5); g.add(b); };
  SCENES.rad_digger = (g) => { const { root } = buildExcavatorRig(); root.rotation.y = 0.9; g.add(root); };
  SCENES.rad_pitbike = SCENES.pk_pitbike!;
  SCENES.rad_snow = (g) => stand(g, buildSnowboard(0xd9482c), -0.45);
  SCENES.rad_ski = (g) => stand(g, buildSkis(SNOW_KITS[2], 0xd9482c), -0.45);
  SNOW_KITS.forEach((kit: any, i: number) => { SCENES[`kit_${kit.id}`] = (g) => stand(g, kit.kind === "board" ? buildSnowboard([0xd9482c, 0x2f9c9c][i], kit) : buildSkis(kit, [0, 0, 0xd9482c, 0x5b4c58, 0xe8652d][i]), -0.45); });
  SCENES.rad_surf = (g) => stand(g, buildBoardModel({ length: 2.1, width: 0.62, thickness: 0.05, rocker: 0.16, flat: 0.4, sidecut: -0.04, print: "waves", colors: { base: "#faf6ee", a: "#2f9c9c", b: "#f5b83a", ink: "#5b4c58" } }), 0.45);
  SCENES.rad_wake = (g) => { const b = new T.Group(); b.add(buildBoardModel({ length: 1.76, width: 0.56, thickness: 0.04, rocker: 0.13, flat: 0, sidecut: 0.04, print: "waves", colors: { base: "#2f9c9c", a: "#d9482c", b: "#f5b83a", ink: "#5b4c58" } })); for (const dir of [-1, 1]) { const boot = buildBinding(0xf5b83a, true); boot.position.set(0, 0.04, dir * 0.28); b.add(boot); } stand(g, b, -0.45); };
  SCENES.rad_dive = (g) => {
    // Taucherbrille mit Schnorchel
    const tube = (points: number[][], r: number, c: number) => g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((q) => new T.Vector3(...q))), 24, r, 10), mat(c)));
    const glass = new T.Mesh(new T.CapsuleGeometry(0.62, 1.15, 8, 20), new T.MeshStandardMaterial({ color: 0x8fdde6, roughness: 0.15 })); glass.rotation.z = Math.PI / 2; glass.scale.z = 0.42; glass.position.z = 0.12; g.add(glass);
    const rim = new T.Mesh(new T.CapsuleGeometry(0.8, 1.15, 8, 20), mat(YELLOW)); rim.rotation.z = Math.PI / 2; rim.scale.z = 0.36; g.add(rim);
    box(g, 0, -0.55, 0.22, 0.42, 0.5, 0.4, YELLOW);
    tube([[-1.3, 0.1, -0.2], [-1.1, 0.15, -1.1], [0, 0.2, -1.5], [1.1, 0.15, -1.1], [1.3, 0.1, -0.2]], 0.1, PLUM);
    tube([[0.2, -1.35, 0.35], [1.1, -1.5, 0.2], [1.75, -0.9, 0], [1.75, 0.6, -0.1], [1.7, 1.9, -0.15]], 0.15, RED);
    round(g, 1.7, 1.95, -0.15, 0.2, 0.2, 0.4, YELLOW, 12);
  };
  SCENES.rad_boat = (g) => { const boat = new T.Mesh(buildResearchBoatGeometry(), vertex); boat.rotation.y = 2; g.add(boat); };
  SCENES.rad_jetski = (g) => { const ski = new T.Mesh(jetskiCraft(0xd9482c, 0xf5b83a), vertex); ski.rotation.y = 0.9; g.add(ski); };
  SCENES.rad_sail = (g) => { const boat = new T.Mesh(boatHull(0xd9482c), vertex); const sails = new T.Mesh(sailSet(0xd9482c), new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.75 })); const all = new T.Group(); all.add(boat, sails); all.rotation.y = 1.25; g.add(all); };
  SCENES.rad_kite = (g) => { const kite = new T.Mesh(kiteShape(0xd9482c), new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.75 })); kite.rotation.set(0.85, 0.45, 0.2); g.add(kite); };
  for (const [kind, turn] of [["car", 0.75], ["bmx", 1.05], ["sled", 0.75]] as const) SCENES[`rad_${kind}`] = (g) => { const c = new LandCraft(kind, defaultAvatarForSeed("Cityline"), 0, 0); c.rider.removeFromParent(); c.root.rotation.y = turn; g.add(c.root); };
  await loadFleet();
  const onCall = (model: string, turn: number) => (g: any) => { const c = new LandCraft("car", defaultAvatarForSeed("Cityline"), carNamed(model), 0); c.rider.removeFromParent(); c.update(0.02, { speed: 0, steer: 0.4, airborne: false, crash: 0, grab: false, whip: 0, load: 0, slip: 0 }); c.root.rotation.y = turn; const lamps: any[] = []; c.root.traverse((n: any) => { if (n.isSprite || !n.visible) lamps.push(n); }); lamps.forEach((n) => n.removeFromParent()); g.add(c.root); return c.root; };
  SCENES.einsatz_feuer = onCall("feuer", 0.75);
  SCENES.einsatz_rtw = onCall("rtw", 0.75);
  SCENES.einsatz_streife = onCall("streife", 0.75);
  SCENES.rad_calls = onCall("feuer", 0.75);
  SCENES.einsatz_flucht = (g) => { onCall("sport", 0.6)(g).position.set(-1.15, 0, 1.2); onCall("streife", 0.6)(g).position.set(1.25, 0, -1.4); };
  SCENES.rad_more = (g) => {
    // Offene Kiste mit bunten Kugeln
    box(g, 0, -0.55, 0, 2.6, 1.1, 1.7, RED); box(g, 0, 0.02, 0, 2.7, 0.16, 1.8, WHITE); box(g, 0, -0.5, 0.88, 0.5, 0.42, 0.1, YELLOW);
    const ball = (x: number, y: number, z: number, r: number, c: number) => { const m = new T.Mesh(new T.SphereGeometry(r, 22, 14), mat(c)); m.position.set(x, y, z); g.add(m); };
    ball(-0.72, 0.42, 0.1, 0.5, 0x2f9c9c); ball(0.72, 0.4, 0.05, 0.48, YELLOW); ball(0, 0.6, -0.1, 0.56, 0xe8652d);
    g.rotation.set(0.25, 0.5, 0);
  };
  SCENES.rad_race = (g) => { const gate = new T.Mesh(gateGeometry(true, 0xd9482c), vertex); gate.scale.setScalar(0.3); gate.rotation.y = 0.45; g.add(gate); };
  SCENES.rad_signal = (g) => {
    // Rakete mit Sternen
    const rocket = new T.Group(); g.add(rocket); rocket.rotation.z = -0.5;
    round(rocket, 0, 0, 0, 0.42, 0.42, 1.7, RED, 16); round(rocket, 0, 0.1, 0, 0.43, 0.43, 0.36, WHITE, 16); round(rocket, 0, 1.2, 0, 0.02, 0.56, 0.8, YELLOW, 16); round(rocket, 0.3, -1.6, 0, 0.06, 0.06, 2.4, WOOD, 8);
    const star = (x: number, y: number, r: number, c: number) => { const s = new T.Shape(); for (let i = 0; i < 10; i += 1) { const a = i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; i ? s.lineTo(Math.sin(a) * q, Math.cos(a) * q) : s.moveTo(0, r); } const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }), mat(c)); m.position.set(x, y, 0); m.rotation.y = 0.5; g.add(m); };
    star(-0.7, 1.5, 0.5, YELLOW); star(1.6, 0.5, 0.42, 0x2f9c9c); star(-1.2, -0.2, 0.32, 0xe8652d);
  };
  SCENES.rad_place = (g) => {
    // Schild am Pfosten
    round(g, 0, -0.5, 0, 0.13, 0.13, 3.6, PLUM, 12); round(g, 0, 1.4, 0, 0.2, 0.2, 0.2, YELLOW, 12);
    box(g, 0.25, 0.7, 0.16, 2.3, 0.8, 0.16, WHITE); box(g, 0.25, 0.7, 0.2, 2.05, 0.58, 0.16, 0x2f9c9c);
    box(g, -0.2, -0.3, 0.16, 1.9, 0.66, 0.16, WHITE); box(g, -0.2, -0.3, 0.2, 1.68, 0.44, 0.16, RED);
    g.rotation.y = -0.45;
  };
  SCENES.rad_tour = (g) => {
    // Open double-decker
    box(g, 0, 0.1, 0, 1.5, 1.1, 3.6, RED); box(g, 0, 0.86, 0, 1.56, 0.1, 3.7, WHITE); box(g, 0, 1.12, 0, 1.5, 0.44, 3.6, RED);
    box(g, 0.76, 0.32, -0.1, 0.04, 0.5, 2.9, "#9fd4d6"); box(g, -0.76, 0.32, -0.1, 0.04, 0.5, 2.9, "#9fd4d6"); box(g, 0, 0.32, 1.81, 1.2, 0.52, 0.04, "#9fd4d6");
    for (const z of [-1.2, -0.4, 0.4]) box(g, 0, 1.5, z, 1.2, 0.36, 0.16, YELLOW);
    for (const x of [-0.72, 0.72]) for (const z of [-1.15, 1.15]) box(g, x, -0.5, z, 0.2, 0.52, 0.52, "#4a3b48");
  };
  SCENES.rad_photo = (g) => {
    box(g, 0, 0, 0, 2.7, 1.7, 0.95, RED); box(g, 0, 0.62, 0, 2.74, 0.5, 0.99, WHITE); box(g, -0.7, 1.02, 0, 0.8, 0.4, 0.7, PLUM); round(g, 0.85, 0.98, 0, 0.2, 0.2, 0.25, YELLOW, 16);
    const lens = new T.Group(); lens.rotation.x = Math.PI / 2; lens.position.set(0.05, -0.08, 0.6); g.add(lens);
    round(lens, 0, 0, 0, 0.72, 0.76, 0.5, PLUM, 28); round(lens, 0, 0.26, 0, 0.58, 0.58, 0.08, WHITE, 28); round(lens, 0, 0.3, 0, 0.48, 0.48, 0.08, 0x8fdde6, 28);
    g.rotation.set(0.12, 0.5, 0);
  };
  SCENES.rad_friend = (g) => {
    for (const [name, x, wave] of [["Mila", -0.42, -2.1], ["Jonas", 0.42, 2.1]] as const) { const rig = buildAvatarRig(defaultAvatarForSeed(name), { articulated: true }); const u = rig.userData as any; const arm = u[wave < 0 ? "rightArm" : "leftArm"]; if (arm) arm.rotation.z = wave; rig.position.x = x; g.add(rig); }
    g.rotation.y = 0.35;
  };
  SCENES.rad_fest = (g) => {
    // Kleine Buehne mit Wimpeln und Lampions
    box(g, 0, -1.1, 0, 3.4, 0.5, 2, PLUM); box(g, 0, 0.2, -0.85, 3.2, 2.4, 0.14, 0x2f9c9c);
    for (let i = 0; i < 3; i += 1) box(g, (i - 1) * 0.85, 0.05, -0.74, 0.42, 1.9 - Math.abs(i - 1) * 0.5, 0.08, [RED, YELLOW, 0xe8652d][i]!);
    for (const s of [-1, 1]) for (const d of [-0.85, 0.85]) box(g, s * 1.6, 0.25, d, 0.14, 2.6, 0.14, WHITE);
    box(g, 0, 1.6, 0, 3.8, 0.24, 2.3, RED);
    for (let i = 0; i < 6; i += 1) round(g, (i - 2.5) * 0.62, 1.22, 1.12, 0.16, 0.16, 0.3, i % 2 ? YELLOW : 0xe8652d, 12);
    round(g, 0.1, -0.35, 0.4, 0.04, 0.04, 1, WHITE, 8); round(g, 0.1, 0.24, 0.4, 0.14, 0.14, 0.22, PLUM, 12); round(g, -0.95, -0.6, 0, 0.34, 0.34, 0.5, YELLOW, 18); round(g, 0.95, -0.45, 0.1, 0.3, 0.3, 0.8, PLUM, 4);
    g.rotation.y = 0.4;
  };
  SCENES.rad_search = (g) => {
    const ring = new T.Mesh(new T.TorusGeometry(1, 0.2, 14, 36), mat(RED)); g.add(ring);
    const glass = new T.Mesh(new T.SphereGeometry(0.95, 28, 14), new T.MeshStandardMaterial({ color: 0xa9dfe6, roughness: 0.1 })); glass.scale.z = 0.18; g.add(glass);
    const grip = new T.Group(); grip.rotation.z = Math.PI / 4; g.add(grip);
    round(grip, 0, -1.4, 0, 0.13, 0.13, 0.5, YELLOW, 14); round(grip, 0, -2.2, 0, 0.24, 0.2, 1.3, PLUM, 14);
  };

  const out: Record<string, string> = {};
  const missing: string[] = [];
  for (const tool of tools) {
    const group = new T.Group();
    const geometry = SCENES[tool] ? null : models.get(MODEL[tool] ?? tool);
    if (SCENES[tool]) SCENES[tool](group);
    else if (geometry) group.add(new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
    else { missing.push(tool); continue; }
    if (tool === "wheel" && geometry) {
      // Das Rad selbst dreht sich im Spiel als eigenes Teil
      geometry.computeBoundingBox();
      const hub = geometry.boundingBox.max.y - 0.5, r = hub * 0.74;
      const ring = new T.Mesh(new T.TorusGeometry(r, 0.16, 6, 28), mat(RED)); ring.position.set(0, hub, 0); group.add(ring);
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        box(group, Math.cos(a) * r / 2, hub + Math.sin(a) * r / 2, 0, r, 0.1, 0.1, WHITE, a);
        box(group, Math.cos(a) * r, hub + Math.sin(a) * r - 0.5, 0, 0.8, 0.8, 0.8, [RED, YELLOW, 0x2f9c9c][i % 3]!);
      }
    }
    scene.add(group);
    const sphere = new T.Box3().setFromObject(group).getBoundingSphere(new T.Sphere());
    const camera = new T.PerspectiveCamera(24, 1, 0.1, 900);
    const far = sphere.radius / Math.sin((12 * Math.PI) / 180) * 0.92;
    camera.position.set(sphere.center.x + far * 0.5, sphere.center.y + far * 0.42, sphere.center.z + far * 0.76);
    camera.lookAt(sphere.center);
    renderer.render(scene, camera);
    pen.clearRect(0, 0, 160, 160);
    if (tool.startsWith("tier_")) {
      // Tierfoto: eng beschnitten, bei hohen Tieren nur Kopf und Oberkörper
      const full = document.createElement("canvas"); full.width = full.height = renderer.domElement.width;
      const read = full.getContext("2d", { willReadFrequently: true })!; read.drawImage(renderer.domElement, 0, 0);
      const px = read.getImageData(0, 0, full.width, full.height).data;
      let x0 = full.width, x1 = 0, y0 = full.width, y1 = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i]! > 40) { const at = i >> 2, x = at % full.width, y = Math.floor(at / full.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const w = x1 - x0, h = y1 - y0, side = Math.max(w * 1.1, Math.min(h * 1.08, w * 1.55));
      const top = h * 1.08 > side ? y0 - side * 0.07 : (y0 + y1) / 2 - side / 2;
      pen.drawImage(full, (x0 + x1) / 2 - side / 2, top, side, side, 0, 0, 160, 160);
    } else if (tool.startsWith("rad_")) {
      const full = document.createElement("canvas"); full.width = full.height = renderer.domElement.width;
      const read = full.getContext("2d", { willReadFrequently: true })!; read.drawImage(renderer.domElement, 0, 0);
      const px = read.getImageData(0, 0, full.width, full.height).data;
      let x0 = full.width, x1 = 0, y0 = full.width, y1 = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i]! > 40) { const at = i >> 2, x = at % full.width, y = Math.floor(at / full.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const side = Math.max(x1 - x0, y1 - y0) * 1.06;
      pen.drawImage(full, (x0 + x1 - side) / 2, (y0 + y1 - side) / 2, side, side, 0, 0, 160, 160);
    } else pen.drawImage(renderer.domElement, 0, 0, 160, 160);
    out[tool] = small.toDataURL("image/webp", 0.86);
    scene.remove(group);
  }
  return { out, missing };
}, { tools, MODEL, COATS, WAKE_LIST: [...WAKE_KINDS], SNOW_KITS: SNOW_KITS as any });
await browser.close();
await server.close();
if (images.missing.length > 0) throw new Error(`Ohne Modell: ${images.missing.join(", ")}`);
mkdirSync(OUT, { recursive: true });
let bytes = 0;
for (const [tool, url] of Object.entries(images.out)) {
  const data = Buffer.from(url.split(",")[1]!, "base64");
  bytes += data.length;
  writeFileSync(path.join(OUT, `${tool}.webp`), data);
}
console.log(`${Object.keys(images.out).length} Karten, ${Math.round(bytes / 1024)} KB`);
