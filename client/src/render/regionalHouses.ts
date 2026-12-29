/**
 * Houses that suit the island: chalets in the Alps, thatched huts on stilts in the tropics, red wooden houses in the
 * north, adobe and domes in the south, half-timber in the old towns and glass in the modern quarters.
 * Everything here hangs on a Style of buildingVariants.ts, so paint, roofs, signs and balconies of the players work as well.
 */
import type { BuildingKit, Style } from "./buildingVariants.ts";
import type { Part } from "./models.ts";

export type Region = "alpine" | "tropical" | "archipelago" | "arid" | "old" | "new";
export const REGION_NAMES: Record<Region, string> = { alpine: "Alpin", tropical: "Tropisch", archipelago: "Nordisch", arid: "Südlich", old: "Altstadt", new: "Modern" };

const [CREAM, WHITE] = [0xf6ebd9, 0xfbf7ef];
const [LARCH, PINE, STONE, STRAW] = [0x9a5f3a, 0xb97f48, 0xcfc4b2, 0xd9b26a];
const [SAND, CLAY] = [0xf4dfba, 0xe2a97c];

/** Appended behind the general designs, so the numbers of designs in old towns stay what they were. */
export const REGIONAL: Record<string, readonly Style[]> = {
  cottage: [
    { region: "alpine", own: true, w: 5.6, d: 5.0, floors: 2, floorH: 2.25, wall: LARCH, trim: CREAM, roof: 0x6b4236, roofKind: "front", pitch: 0.44, eave: 0.85, stone: CREAM, gallery: true, shutters: 0x3f7d5a, chimneys: 1 },
    { region: "alpine", own: true, w: 6.0, d: 4.8, floors: 1, floorH: 2.8, wall: PINE, trim: CREAM, roof: 0x7d3a2c, roofKind: "front", pitch: 0.5, eave: 0.9, planks: true, flowers: true, shutters: 0xd9482c, chimneys: 1 },
    { region: "tropical", own: true, w: 5.2, d: 4.2, floors: 1, floorH: 2.6, wall: 0x55b8ae, trim: WHITE, roof: STRAW, roofKind: "thatch", lift: 1.0, porch: true, shutters: WHITE },
    { region: "tropical", own: true, w: 5.0, d: 4.2, floors: 1, floorH: 2.6, wall: 0xf08a70, trim: WHITE, roof: STRAW, roofKind: "thatch", lift: 0.7, porch: true, flowers: true },
    { region: "tropical", own: true, w: 5.4, d: 4.4, floors: 2, floorH: 2.3, wall: 0xf5c95c, trim: WHITE, roof: 0x2f9c9c, roofKind: "shed", porch: true, shutters: 0x2f9c9c },
    { region: "archipelago", own: true, w: 5.4, d: 4.6, floors: 2, floorH: 2.2, wall: 0xa63c2c, trim: WHITE, roof: 0x4c4048, roofKind: "front", pitch: 0.82, eave: 0.25, planks: true, corners: true, chimneys: 1 },
    { region: "archipelago", own: true, w: 5.8, d: 4.4, floors: 1, floorH: 2.8, wall: 0xdca43e, trim: WHITE, roof: 0x4c4048, roofKind: "gable", planks: true, corners: true, flowers: true, chimneys: 1 },
    { region: "archipelago", own: true, w: 5.2, d: 4.6, floors: 2, floorH: 2.2, wall: 0x5f93a4, trim: WHITE, roof: 0x7d3a2c, roofKind: "front", pitch: 0.82, eave: 0.25, planks: true, corners: true, chimneys: 1 },
    { region: "arid", own: true, w: 5.4, d: 4.8, floors: 1, floorH: 3.0, wall: SAND, trim: 0x8a5232, roof: 0xe0b47c, roofKind: "dome", cap: 0xf6ebd9, beams: true, arches: true },
    { region: "arid", own: true, w: 5.6, d: 4.8, floors: 2, floorH: 2.4, wall: 0xf3dfba, trim: 0x2f7f92, roof: 0xe0b47c, roofKind: "terrace", beams: true, arches: true, shutters: 0x2f7f92 },
    { region: "old", own: true, w: 5.2, d: 4.8, floors: 2, floorH: 2.25, wall: WHITE, trim: 0x6a4030, roof: 0xb5492f, roofKind: "front", pitch: 0.85, eave: 0.3, timber: true, flowers: true, chimneys: 1 },
    { region: "new", own: true, w: 5.8, d: 4.8, floors: 2, floorH: 2.5, wall: WHITE, trim: 0x5b4c58, roof: 0x5b4c58, roofKind: "terrace", glass: true, clad: PINE },
    { region: "old", own: true, w: 5.4, d: 4.8, floors: 2, floorH: 2.25, wall: 0xf2c46a, trim: WHITE, roof: 0x7d3a2c, roofKind: "steps", pitch: 0.8, eave: 0.1, shutters: 0x3f7d5a },
    { region: "new", own: true, w: 5.6, d: 5.0, floors: 2, floorH: 2.5, wall: 0x5b4c58, trim: WHITE, roof: 0x46606c, roofKind: "front", pitch: 0.62, eave: 0.12, glass: true, clad: 0xe8652d },
    { region: "new", own: true, w: 6.0, d: 4.8, floors: 1, floorH: 3.0, wall: 0xf0dcc0, trim: 0x2f9c9c, roof: 0x2f9c9c, roofKind: "shed", clad: LARCH, porch: true },
  ],
  apartments: [
    { region: "alpine", own: true, w: 7.2, d: 5.6, floors: 4, floorH: 2.45, wall: LARCH, trim: CREAM, roof: 0x6b4236, roofKind: "front", pitch: 0.42, eave: 0.8, stone: CREAM, gallery: true, chimneys: 1 },
    { region: "alpine", own: true, w: 7.0, d: 5.6, floors: 3, floorH: 2.6, wall: CREAM, trim: LARCH, roof: 0x7d3a2c, roofKind: "front", pitch: 0.46, eave: 0.8, stone: STONE, gallery: true, shutters: 0x3f7d5a, chimneys: 1 },
    { region: "tropical", own: true, w: 7.0, d: 5.4, floors: 3, floorH: 2.6, wall: 0xf4a78c, trim: WHITE, roof: STRAW, roofKind: "thatch", balconies: true, shutters: 0x2f9c9c },
    { region: "tropical", own: true, w: 7.0, d: 5.4, floors: 4, floorH: 2.5, wall: 0x9fd8c8, trim: WHITE, roof: 0xf4a78c, roofKind: "terrace", balconies: true, fins: 0xf5b83a },
    { region: "archipelago", own: true, w: 6.2, d: 5.4, floors: 3, floorH: 2.55, wall: 0xa63c2c, trim: WHITE, roof: 0x4c4048, roofKind: "front", pitch: 0.85, eave: 0.3, planks: true, corners: true, hoist: true },
    { region: "archipelago", own: true, w: 6.2, d: 5.4, floors: 3, floorH: 2.55, wall: 0xe0a548, trim: WHITE, roof: 0x7d3a2c, roofKind: "front", pitch: 0.85, eave: 0.3, planks: true, corners: true, hoist: true },
    { region: "arid", own: true, w: 7.0, d: 5.4, floors: 3, floorH: 2.6, wall: SAND, trim: 0x8a5232, roof: 0xe0b47c, roofKind: "terrace", beams: true, arches: true, balconies: true },
    { region: "arid", own: true, w: 6.8, d: 5.4, floors: 3, floorH: 2.7, wall: 0xf6e7ca, trim: 0x2f7f92, roof: 0xe0b47c, roofKind: "dome", cap: 0x2f9c9c, arches: true, shutters: 0x2f7f92 },
    { region: "old", own: true, w: 6.0, d: 5.4, floors: 3, floorH: 2.6, wall: 0xb5553c, trim: CREAM, roof: 0x7d3a2c, roofKind: "steps", pitch: 0.85, eave: 0.1, flowers: true },
    { region: "old", own: true, w: 6.0, d: 5.4, floors: 3, floorH: 2.6, wall: 0xf2c46a, trim: WHITE, roof: 0xb5492f, roofKind: "steps", pitch: 0.85, eave: 0.1, shutters: 0x3f7d5a },
    { region: "new", own: true, w: 7.0, d: 5.4, floors: 4, floorH: 2.6, wall: WHITE, trim: 0x5b4c58, roof: 0x5b4c58, roofKind: "terrace", glass: true, clad: LARCH, balconies: true },
    { region: "new", own: true, w: 6.8, d: 5.4, floors: 4, floorH: 2.6, wall: 0x46606c, trim: WHITE, roof: 0xe8652d, roofKind: "garden", glass: true, clad: 0xf5b83a },
  ],
  tower: [
    { region: "alpine", own: true, w: 6.2, d: 5.8, floors: 6, floorH: 2.45, wall: LARCH, trim: CREAM, roof: 0x6b4236, roofKind: "front", pitch: 0.42, eave: 0.7, stone: CREAM, gallery: true, chimneys: 1 },
    { region: "tropical", own: true, w: 5.8, d: 5.4, floors: 7, floorH: 2.45, wall: 0xfbe3c4, trim: WHITE, roof: 0xf08a70, roofKind: "garden", balconies: true, fins: 0x2f9c9c },
    { region: "archipelago", own: true, w: 5.4, d: 5.4, floors: 6, floorH: 2.55, wall: 0x8c4636, trim: WHITE, roof: 0x4f8f82, roofKind: "front", pitch: 0.95, eave: 0.15, corners: true },
    { region: "arid", own: true, w: 5.4, d: 5.4, floors: 6, floorH: 2.6, wall: SAND, trim: 0x8a5232, roof: 0xe0b47c, roofKind: "dome", cap: 0x2f9c9c, beams: true, arches: true, balconies: true },
    { region: "new", own: true, w: 5.6, d: 5.4, floors: 7, floorH: 2.55, wall: WHITE, trim: 0x46606c, roof: 0x46606c, roofKind: "terrace", glass: true, clad: 0x2f9c9c },
    { region: "new", own: true, w: 5.6, d: 5.4, floors: 6, floorH: 2.6, wall: 0x5b4c58, trim: CREAM, roof: 0x5b4c58, roofKind: "garden", glass: true, clad: PINE, balconies: true },
    { region: "old", own: true, w: 5.6, d: 5.4, floors: 5, floorH: 2.55, wall: 0xb5553c, trim: CREAM, roof: 0x4f8f82, roofKind: "steps", pitch: 0.95, eave: 0.1, flowers: true },
  ],
  shop: [
    { region: "alpine", own: true, w: 6.6, d: 4.8, floors: 2, floorH: 2.7, wall: LARCH, trim: CREAM, roof: 0x6b4236, roofKind: "front", pitch: 0.44, eave: 0.8, stone: CREAM, gallery: true, shopfront: true, awning: [0xd9482c, CREAM], sign: 0x6a4030 },
    { region: "tropical", own: true, w: 6.4, d: 4.4, floors: 1, floorH: 3.1, wall: 0x55b8ae, trim: WHITE, roof: STRAW, roofKind: "thatch", shopfront: true, awning: [0xf5b83a, WHITE], sign: 0xf08a70, boards: true },
    { region: "archipelago", own: true, w: 6.2, d: 4.8, floors: 2, floorH: 2.7, wall: 0xf3ead8, trim: 0x46606c, roof: 0x7d3a2c, roofKind: "front", pitch: 0.8, eave: 0.25, planks: true, corners: true, shopfront: true, awning: [0x46606c, WHITE], sign: 0x46606c },
    { region: "arid", own: true, w: 6.6, d: 4.6, floors: 1, floorH: 3.3, wall: CLAY, trim: 0x8a5232, roof: 0xe0b47c, roofKind: "terrace", beams: true, shopfront: true, awning: [0xd9482c, 0xf5b83a], sign: 0x2f7f92 },
    { region: "old", own: true, w: 6.0, d: 4.8, floors: 2, floorH: 2.8, wall: CREAM, trim: 0x6a4030, roof: 0xb5492f, roofKind: "front", pitch: 0.8, eave: 0.3, timber: true, flowers: true, shopfront: true, awning: [0x3f7d5a, CREAM], sign: 0x6a4030 },
    { region: "new", own: true, w: 6.8, d: 4.8, floors: 2, floorH: 2.8, wall: 0x5b4c58, trim: WHITE, roof: 0x5b4c58, roofKind: "terrace", glass: true, clad: PINE, shopfront: true, sign: 0xe8652d },
  ],
  office: [
    { region: "alpine", own: true, w: 7.0, d: 5.6, floors: 4, floorH: 2.55, wall: CREAM, trim: LARCH, roof: 0x6b4236, roofKind: "front", pitch: 0.42, eave: 0.75, stone: STONE, shutters: 0xd9482c, shopfront: true, awning: [0x3f7d5a, CREAM] },
    { region: "tropical", own: true, w: 6.8, d: 5.4, floors: 4, floorH: 2.6, wall: 0xf08a70, trim: WHITE, roof: 0x2f9c9c, roofKind: "terrace", fins: 0xfbe3c4, balconies: true, shopfront: true, sign: 0x2f9c9c },
    { region: "archipelago", own: true, w: 6.2, d: 5.4, floors: 4, floorH: 2.5, wall: 0x5f93a4, trim: WHITE, roof: 0x4c4048, roofKind: "front", pitch: 0.85, eave: 0.25, planks: true, corners: true, hoist: true, shopfront: true },
    { region: "arid", own: true, w: 6.8, d: 5.4, floors: 4, floorH: 2.6, wall: 0xf3dfba, trim: 0x8a5232, roof: 0xe0b47c, roofKind: "terrace", beams: true, arches: true, shopfront: true, awning: [0x2f7f92, CREAM] },
    { region: "old", own: true, w: 6.2, d: 5.4, floors: 4, floorH: 2.5, wall: 0x8fc4bb, trim: WHITE, roof: 0x7d3a2c, roofKind: "steps", pitch: 0.85, eave: 0.1, shopfront: true },
    { region: "new", own: true, w: 6.8, d: 5.4, floors: 5, floorH: 2.55, wall: 0x46606c, trim: WHITE, roof: 0x46606c, roofKind: "terrace", glass: true, clad: 0xe8652d, shopfront: true },
  ],
};

/** How high the roof rises above the walls, without its thickness. */
export const roofPitch = (s: Style): number => s.pitch ?? (s.roofKind === "thatch" ? 0.7 : 0.58);

const BLOOM = [0xd9482c, 0xf5b83a, 0xf08a90, 0xfbf7ef];
const LEAF = 0x5c9a42;
const deep = (c: number, by = 0.82): number => (Math.round((c >> 16) * by) << 16) | (Math.round(((c >> 8) & 255) * by) << 8) | Math.round((c & 255) * by);

/** Everything below the eaves. `base` is the floor of the first storey, `fh` the height of one. */
export function regionalWalls({ box, win }: BuildingKit, s: Style, base: number, fh: number): Part[] {
  const parts: Part[] = [];
  const front = s.d / 2;
  const top = base + s.floors * fh;
  if (s.lift) {
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) parts.push(box(x * (s.w / 2 - 0.25), base / 2, z * (s.d / 2 - 0.25), 0.28, base, 0.28, 0x8a5a3a));
    parts.push(box(0, base - 0.1, 0, s.w + 0.5, 0.2, s.d + 0.5, 0xb98650));
  }
  if (s.porch) {
    const deck = 1.35;
    const y = s.lift ? base : 0.4;
    parts.push(box(0, y - 0.1, front + deck / 2, s.w + 0.3, 0.2, deck, 0xb98650));
    for (const side of [-1, 1]) {
      parts.push(box(side * (s.w / 2), y + 1.1, front + deck - 0.12, 0.16, 2.3, 0.16, s.trim));
      const long = s.w / 2 - 0.75;
      parts.push(box(side * (s.w / 2 - long / 2), y + 0.75, front + deck - 0.12, long, 0.1, 0.1, s.trim), box(side * (s.w / 2 - long / 2), y + 0.42, front + deck - 0.12, long, 0.08, 0.08, s.trim));
    }
    if (s.roofKind !== "thatch") parts.push(box(0, y + 2.32, front + deck / 2 + 0.05, s.w + 0.5, 0.14, deck + 0.3, s.roof, { rx: 0.12 }));
    if (s.lift) for (let k = 0; k < 3; k += 1) parts.push(box(0, (base * (2.6 - k)) / 3.4, front + deck + 0.16 + k * 0.28, 1.2, 0.12, 0.3, 0xb98650));
  }
  if (s.stone) {
    parts.push(box(0, base + fh / 2, 0, s.w + 0.04, fh, s.d + 0.04, s.stone));
    for (let i = 0; i < 9; i += 1) parts.push(box(-s.w / 2 + 0.45 + ((i * 2.37) % (s.w - 0.9)), base + 0.25 + ((i * 0.77) % (fh - 0.6)), front + 0.03, 0.5, 0.22, 0.05, deep(s.stone, 0.9)));
  }
  if (s.planks) {
    const from = s.stone ? base + fh : base;
    for (let y = from + 0.42; y < top - 0.1; y += 0.5) parts.push(box(0, y, 0, s.w + 0.05, 0.05, s.d + 0.05, deep(s.wall)));
  }
  if (s.corners) for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(box((x * s.w) / 2, base + (top - base) / 2, (z * s.d) / 2, 0.26, top - base, 0.26, s.trim));
  if (s.gallery) {
    for (let floor = 1; floor < s.floors; floor += 1) {
      const y = base + floor * fh;
      parts.push(box(0, y + 0.02, front + 0.45, s.w + 0.3, 0.14, 0.95, deep(LARCH)));
      parts.push(box(0, y + 0.42, front + 0.88, s.w + 0.3, 0.42, 0.07, 0x7d4c30), box(0, y + 0.78, front + 0.88, s.w + 0.36, 0.1, 0.14, deep(LARCH, 0.7)));
      const n = Math.round(s.w * 1.5);
      for (let i = 0; i < n; i += 1) parts.push({ shape: "blob", x: -s.w / 2 + (s.w * (i + 0.5)) / n, y: y + 0.92 + (i % 2) * 0.05, z: front + 0.95, sx: 0.27, sy: 0.19, sz: 0.2, color: i % 3 === 2 ? LEAF : BLOOM[floor % 2 ? 0 : 2]! });
    }
  }
  if (s.beams) for (let i = 0; i < 6; i += 1) parts.push(box(-s.w / 2 + (s.w * (i + 0.5)) / 6, top - 0.42, front + 0.16, 0.17, 0.17, 0.5, 0x8a5232));
  if (s.arches) {
    const y = base + 1.86;
    parts.push({ shape: "cyl", x: s.shopfront ? s.w / 2 - 1.0 : 0, y, z: front + 0.02, sx: 0.66, sy: 0.12, sz: 0.66, color: s.trim, rx: Math.PI / 2 }, { shape: "cyl", x: s.shopfront ? s.w / 2 - 1.0 : 0, y, z: front + 0.06, sx: 0.48, sy: 0.12, sz: 0.48, color: win, rx: Math.PI / 2 });
  }
  if (s.fins !== undefined) for (const x of [-1, 1]) parts.push(box(x * (s.w / 2 - 0.1), base + (top - base) / 2 + 0.5, front + 0.1, 0.42, top - base + 1.4, 0.5, s.fins));
  if (s.glass) {
    for (let floor = 1; floor < s.floors; floor += 1) {
      const y = base + floor * fh;
      // One corner in cladding, the rest is window from floor to ceiling
      const side = floor % 2 ? 1 : -1;
      const wide = s.w * 0.62;
      parts.push(box(-side * (s.w * 0.19 - 0.1), y + fh * 0.52, front + 0.05, wide, fh - 0.55, 0.1, win));
      parts.push(box(side * s.w * 0.34, y + fh / 2, front + 0.04, s.w * 0.28, fh - 0.16, 0.12, s.clad ?? s.trim));
      parts.push(box(0, y + 0.02, 0.12, s.w + 0.5, 0.18, s.d + 0.5, s.trim));
    }
  }
  if (s.hoist) parts.push(box(0, top + 1.55, front + 0.5, 0.2, 0.2, 1.2, 0x6a4030), box(0, top + 1.0, front + 0.95, 0.05, 1.0, 0.05, 0x5b4c58), box(0, top + 0.45, front + 0.95, 0.42, 0.36, 0.42, PINE));
  // Surfboards leaning at the wall
  if (s.boards) for (const [i, color] of [0xe8652d, 0xf5b83a, 0xfbf7ef].entries()) parts.push({ shape: "sphere", x: s.w / 2 + 0.12, y: base + 1.05, z: front - 0.7 - i * 0.62, sx: 0.07, sy: 1.1, sz: 0.27, color, rz: 0.12 });
  return parts;
}

/** Shutters and flower boxes of one window in the front. */
export function windowDress({ box }: BuildingKit, s: Style, x: number, y: number, front: number, nth: number): Part[] {
  const parts: Part[] = [];
  if (s.shutters !== undefined) for (const side of [-1, 1]) parts.push(box(x + side * 0.7, y, front + 0.06, 0.34, 1.06, 0.07, s.shutters));
  if (s.flowers) {
    parts.push(box(x, y - 0.66, front + 0.22, 1.1, 0.2, 0.28, LARCH));
    for (const k of [-1, 0, 1]) parts.push({ shape: "blob", x: x + k * 0.34, y: y - 0.48, z: front + 0.24, sx: 0.22, sy: 0.17, sz: 0.19, color: k ? BLOOM[(nth + k + 1) % 3]! : LEAF });
  }
  return parts;
}

/** The roofs that only these houses have; null for all others. */
export function regionalRoof({ box, pitch, win }: BuildingKit, s: Style, top: number): { parts: Part[]; top: number } | null {
  const angle = roofPitch(s);
  if (s.roofKind === "thatch") {
    const half = s.d / 2 + 0.05;
    const eave = s.porch ? 1.0 : 0.65;
    const parts = pitch(s.roof, { width: s.w + 1.1, half, wallTop: top, eave, angle, ridgeColor: deep(s.roof, 0.78), gableColor: s.wall, gableWidth: s.w - 0.05 });
    // Ragged lower edge and crossed poles over the ends
    const y = top - eave * Math.tan(angle) + 0.02;
    for (const side of [-1, 1]) for (let i = 0; i < 9; i += 1) parts.push(box(-s.w / 2 - 0.3 + ((s.w + 0.6) * i) / 8, y - (i % 3) * 0.06, side * (half + eave - 0.04), 0.62, 0.34, 0.16, deep(s.roof, i % 2 ? 0.86 : 0.94), { rx: side * angle }));
    const ridge = top + half * Math.tan(angle);
    for (const x of [-1, 1]) for (const lean of [-1, 1]) parts.push(box(x * (s.w / 2 + 0.45), ridge + 0.42, lean * 0.16, 0.12, 1.1, 0.12, 0x8a5a3a, { rx: lean * 0.6 }));
    return { parts, top: ridge + 0.75 };
  }
  if (s.roofKind === "front" || s.roofKind === "steps") {
    // Ridge from front to back, the gable looks at the street
    const half = s.w / 2 + 0.05;
    const eave = s.eave ?? 0.3;
    const t = 0.24;
    const [tan, cos] = [Math.tan(angle), Math.cos(angle)];
    const run = half + eave;
    const len = run / cos + t * tan;
    const mid = run / 2 - (t * tan * cos) / 2;
    const yAt = (x: number): number => top + t / (2 * cos) + (half - x) * tan;
    const long = s.d + (s.roofKind === "steps" ? 0 : Math.min(1.5, eave * 1.6 + 0.3) + (s.gallery ? 0.5 : 0));
    const z = s.gallery ? 0.25 : 0;
    const rise = half * tan;
    const parts: Part[] = [
      { shape: "gable", x: 0, y: top - 0.04, z: 0, sx: s.d - 0.04, sy: rise + t / (2 * cos) + 0.04, sz: half * 2 - 0.04, color: s.wall, ry: Math.PI / 2 },
      ...[-1, 1].map((side) => box(side * mid, yAt(mid), z, len, t, long, s.roof, { rz: -side * angle })),
      box(0, yAt(0) + t / (2 * cos), z, 0.36, 0.16, long + 0.05, deep(s.roof)),
    ];
    // Rows of tiles, and the boards along the edge of the gable
    const rows = Math.max(3, Math.round(len / 0.62));
    for (const side of [-1, 1]) {
      for (let i = 1; i < rows; i += 1) {
        const x = (run * i) / rows;
        parts.push(box(side * x, yAt(x) + t / (2 * cos) + 0.02, z, 0.1, 0.07, long, deep(s.roof, i % 2 ? 0.8 : 0.9), { rz: -side * angle }));
      }
      parts.push(box(side * mid, yAt(mid) - 0.08, z + long / 2 + 0.02, len, t + 0.1, 0.1, s.gallery ? deep(LARCH) : s.trim, { rz: -side * angle }));
    }
    if (rise > 1.1) parts.push(box(0, top + rise * 0.36, s.d / 2 + 0.03, 0.92, 0.98, 0.08, s.trim), box(0, top + rise * 0.36, s.d / 2 + 0.07, 0.72, 0.78, 0.08, win));
    let high = top + rise + 0.4;
    if (s.roofKind === "steps") {
      const n = 5;
      for (const face of [1, -1]) for (let i = 0; i < n; i += 1) {
        const wide = (s.w + 0.5) * (1 - i / n);
        const tall = (rise + 0.7) / n;
        // The front wall with its white caps, behind it the roof
        parts.push(box(0, top + tall * (i + 0.5), face * (s.d / 2 - 0.12), wide, tall, 0.3, s.wall), box(0, top + tall * (i + 1), face * (s.d / 2 - 0.12), wide + 0.14, 0.12, 0.42, s.trim));
      }
      parts.push(box(0, top + rise * 0.36, s.d / 2 + 0.06, 0.92, 0.98, 0.08, s.trim), box(0, top + rise * 0.36, s.d / 2 + 0.1, 0.72, 0.78, 0.08, win));
      high = top + rise + 0.8;
    }
    return { parts, top: high };
  }
  if (s.roofKind === "dome" || s.roofKind === "terrace") {
    const parts: Part[] = [box(0, top + 0.08, 0, s.w - 0.1, 0.16, s.d - 0.1, s.roof)];
    for (const side of [-1, 1]) parts.push(box(0, top + 0.32, side * (s.d / 2), s.w + 0.2, 0.5, 0.24, s.wall), box(side * (s.w / 2), top + 0.32, 0, 0.24, 0.5, s.d + 0.2, s.wall));
    if (s.roofKind === "dome") {
      const r = Math.min(s.w, s.d) * 0.3;
      const cap = s.cap ?? CREAM;
      parts.push({ shape: "cyl", x: 0, y: top + 0.5, z: -0.2, sx: r + 0.12, sy: 0.8, sz: r + 0.12, color: s.wall }, { shape: "sphere", x: 0, y: top + 0.88, z: -0.2, sx: r, sy: r * 0.95, sz: r, color: cap });
      parts.push({ shape: "cone", x: 0, y: top + 0.88 + r * 0.95 + 0.25, z: -0.2, sx: 0.12, sy: 0.6, sz: 0.12, color: 0xf5b83a });
      return { parts, top: top + 0.88 + r * 0.95 + 0.6 };
    }
    // A room on the roof, a sun sail over four posts, plants
    const [rx, rz] = [-s.w * 0.24, -s.d * 0.18];
    parts.push(box(rx, top + 1.1, rz, s.w * 0.4, 1.9, s.d * 0.5, s.wall), box(rx, top + 2.12, rz, s.w * 0.4 + 0.3, 0.16, s.d * 0.5 + 0.3, s.trim), box(rx, top + 1.02, rz + s.d * 0.25 + 0.04, s.w * 0.26, 1.2, 0.08, win));
    const [px, pw, pd] = [s.w * 0.24, s.w * 0.36, s.d * 0.5];
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(box(px + (x * pw) / 2, top + 1.0, rz + (z * pd) / 2, 0.11, 1.8, 0.11, 0x8a5a3a));
    parts.push(box(px, top + 1.95, rz, pw + 0.4, 0.08, pd + 0.4, s.awning?.[0] ?? 0xf5b83a, { rx: 0.08 }), box(px, top + 0.5, rz, pw * 0.7, 0.3, 0.6, s.trim));
    for (const [i, x] of [-0.4, 0.05, 0.4].entries()) parts.push(box(s.w * x, top + 0.42, s.d * 0.38, 0.5, 0.42, 0.5, 0xb5553c), { shape: "blob", x: s.w * x, y: top + 0.9, z: s.d * 0.38, sx: 0.36, sy: 0.42, sz: 0.36, color: i === 1 ? 0x6fae4c : LEAF });
    return { parts, top: top + 2.3 };
  }
  return null;
}
