/** Stickers and patterns for painting: everything is drawn, no picture files. */

export const PAINTS = ["#d9482c", "#e8652d", "#f5b83a", "#f7dd72", "#f6ebd9", "#ffffff", "#f29bb2", "#c23b78", "#7a4b9c", "#2b4c8c", "#4fa8d8", "#2f9c9c", "#8fd0b0", "#5c9a45", "#8a5a35", "#8b8389", "#5b4c58", "#2c2430"] as const;

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const at = (r: number, a: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
const shape = (points: readonly (readonly [number, number])[]): Path2D => {
  const path = new Path2D();
  points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return path;
};
const disc = (x: number, y: number, r: number, ry = r, turn = 0): Path2D => {
  const path = new Path2D();
  path.ellipse(x, y, r, ry, turn, 0, TAU);
  return path;
};
const join = (...parts: Path2D[]): Path2D => {
  const path = new Path2D();
  for (const part of parts) path.addPath(part);
  return path;
};
const dark = "#2c2430";
const cream = "#f6ebd9";

export interface Sticker {
  name: string;
  /** Outline within a square from -50 to 50. */
  body: Path2D;
  /** What stands on it, in its own colours. */
  more?: (g: G, color: string) => void;
}
const fill = (g: G, color: string, ...paths: Path2D[]): void => {
  g.fillStyle = color;
  for (const path of paths) g.fill(path);
};
const line = (g: G, color: string, width: number, d: string): void => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = "round";
  g.stroke(new Path2D(d));
};

export const STICKERS: readonly Sticker[] = [
  { name: "Stern", body: shape(Array.from({ length: 10 }, (_, k) => at(k % 2 ? 20 : 46, (k / 10) * TAU - Math.PI / 2))) },
  { name: "Herz", body: new Path2D("M0 42C-62 2 -46 -40 -20 -38C-8 -37 0 -26 0 -20C0 -26 8 -37 20 -38C46 -40 62 2 0 42Z") },
  { name: "Blitz", body: shape([[8, -48], [-30, 8], [-4, 8], [-12, 48], [30, -12], [4, -12]]) },
  { name: "Flamme", body: new Path2D("M2 -48C10 -22 38 -14 34 16C31 38 14 46 0 46C-18 46 -34 34 -34 12C-34 -4 -22 -12 -20 -26C-10 -20 -6 -12 -6 -6C4 -18 6 -32 2 -48Z"), more: (g) => fill(g, "#f7dd72", new Path2D("M2 -4C6 8 20 14 17 28C15 38 7 41 0 41C-9 41 -17 36 -17 25C-17 17 -9 13 -7 6C-3 9 -2 12 -1 14C2 8 4 2 2 -4Z")) },
  { name: "Totenkopf", body: new Path2D("M0 -44C30 -44 42 -24 42 -4C42 12 32 18 26 22L26 38C26 44 20 44 -0 44C-20 44 -26 44 -26 38L-26 22C-32 18 -42 12 -42 -4C-42 -24 -30 -44 0 -44Z"), more: (g) => {
    fill(g, dark, disc(-17, -4, 11, 12), disc(17, -4, 11, 12), shape([[0, 8], [-6, 20], [6, 20]]));
    line(g, dark, 3.5, "M-11 30V43M0 30V43M11 30V43");
  } },
  { name: "Welle", body: new Path2D("M-48 34C-44 -6 -20 -40 16 -36C40 -33 48 -12 40 0C34 -14 18 -14 12 -2C6 14 24 28 48 26L48 42L-48 42Z"), more: (g) => line(g, "#ffffff", 5, "M-32 30C-28 6 -14 -18 10 -22M-14 34C-14 24 -10 14 -4 8") },
  { name: "Palme", body: join(new Path2D("M-6 46C-2 22 -2 4 -8 -12L4 -14C10 6 10 26 8 46Z"), new Path2D("M-2 -14C-20 -34 -40 -28 -46 -8C-34 -16 -22 -14 -2 -10C-20 -6 -30 6 -30 20C-20 6 -10 -2 0 -8C6 0 16 8 32 10C28 -2 20 -8 8 -12C24 -18 36 -14 46 -4C44 -26 22 -36 2 -18C2 -30 -4 -42 -16 -46C-10 -34 -8 -26 -2 -14Z")) },
  { name: "Sonne", body: join(disc(0, 0, 25), ...Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * TAU; return shape([at(30, a - 0.2), at(48, a), at(30, a + 0.2)]); })), more: (g) => { fill(g, dark, disc(-9, -4, 3.4), disc(9, -4, 3.4)); line(g, dark, 3.4, "M-10 7C-5 14 5 14 10 7"); } },
  { name: "Lachen", body: disc(0, 0, 44), more: (g) => { fill(g, dark, disc(-15, -11, 5.5, 8), disc(15, -11, 5.5, 8)); line(g, dark, 6, "M-24 9C-14 30 14 30 24 9"); } },
  { name: "Blume", body: join(...Array.from({ length: 6 }, (_, k) => { const [x, y] = at(26, (k / 6) * TAU); return disc(x, y, 18); })), more: (g, color) => fill(g, color === "#f7dd72" || color === "#f5b83a" ? "#8a5a35" : "#f5b83a", disc(0, 0, 14)) },
  { name: "Krone", body: shape([[-44, 34], [-48, -24], [-24, 0], [0, -40], [24, 0], [48, -24], [44, 34]]), more: (g) => fill(g, cream, disc(-24, 20, 5), disc(0, 20, 6), disc(24, 20, 5)) },
  { name: "Pfote", body: join(disc(0, 18, 25, 21), disc(-32, -6, 10, 14, -0.4), disc(-13, -27, 11, 15), disc(13, -27, 11, 15), disc(32, -6, 10, 14, 0.4)) },
  { name: "Fisch", body: new Path2D("M-46 0C-28 -30 8 -30 24 -6L46 -26C42 -10 42 10 46 26L24 6C8 30 -28 30 -46 0Z"), more: (g) => { fill(g, "#ffffff", disc(-24, -6, 7)); fill(g, dark, disc(-25, -6, 3.4)); line(g, dark, 3, "M-8 -14C-2 -6 -2 6 -8 14"); } },
  { name: "Auge", body: new Path2D("M-48 0C-28 -36 28 -36 48 0C28 36 -28 36 -48 0Z"), more: (g) => { fill(g, "#ffffff", new Path2D("M-38 0C-22 -26 22 -26 38 0C22 26 -22 26 -38 0Z")); fill(g, "#2f9c9c", disc(0, 0, 17)); fill(g, dark, disc(0, 0, 8)); fill(g, "#ffffff", disc(5, -6, 4)); } },
  { name: "Berg", body: shape([[-48, 40], [-12, -36], [6, -6], [18, -20], [48, 40]]), more: (g) => fill(g, "#ffffff", shape([[-12, -36], [-26, -6], [-16, -12], [-9, -2], [-2, -10], [4, -8]])) },
  { name: "Note", body: join(disc(-20, 30, 16, 12, -0.3), disc(28, 22, 16, 12, -0.3), new Path2D("M-12 -34L44 -46L44 22L35 22L35 -20L-4 -12L-4 30L-12 30Z")) },
  { name: "Schmetterling", body: join(new Path2D("M0 -6C-14 -44 -52 -40 -46 -10C-43 4 -24 8 -10 6C-32 12 -34 34 -20 38C-8 41 -2 22 0 10C2 22 8 41 20 38C34 34 32 12 10 6C24 8 43 4 46 -10C52 -40 14 -44 0 -6Z")), more: (g) => { line(g, dark, 6, "M0 -10V22"); line(g, dark, 3, "M0 -12L-9 -28M0 -12L9 -28"); fill(g, cream, disc(-28, -14, 7), disc(28, -14, 7)); } },
  { name: "Rakete", body: join(new Path2D("M0 -48C20 -30 22 0 16 22L-16 22C-22 0 -20 -30 0 -48Z"), shape([[-17, 0], [-34, 26], [-15, 22]]), shape([[17, 0], [34, 26], [15, 22]])), more: (g) => { fill(g, cream, disc(0, -12, 9)); fill(g, "#2f9c9c", disc(0, -12, 5.5)); fill(g, "#f5b83a", shape([[-11, 24], [0, 48], [11, 24]])); } },
];

/** Sticker around the origin, `size` = edge length, with a cut edge like a real one. */
export function drawSticker(g: G, index: number, size: number, color: string): void {
  const { body, more } = STICKERS[index]!;
  g.save();
  g.scale(size / 100, size / 100);
  g.lineJoin = "round";
  g.lineWidth = 11;
  g.strokeStyle = color === "#ffffff" || color === cream ? dark : "#fffaf0";
  g.stroke(body);
  fill(g, color, body);
  more?.(g, color);
  g.restore();
}

export const FONT = '"CL Sign", "Arial Black", Impact, sans-serif';
export function drawWord(g: G, text: string, size: number, color: string, font: string): void {
  g.save();
  g.font = `400 ${size}px ${font}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = size * 0.2;
  g.strokeStyle = color === "#ffffff" || color === cream || color === "#f7dd72" ? dark : "#fffaf0";
  g.strokeText(text, 0, 0);
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}

/** Fills the whole picture with two colours; `u` is a length that suits the picture. */
export const PATTERNS: readonly { name: string; paint: (g: G, w: number, h: number, u: number, a: string, b: string) => void }[] = [
  { name: "Streifen", paint: (g, w, h, u, _a, b) => {
    g.strokeStyle = b;
    g.lineWidth = u * 0.5;
    for (let x = -h; x < w + h; x += u) { g.beginPath(); g.moveTo(x, -u); g.lineTo(x + h + u * 2, h + u); g.stroke(); }
  } },
  { name: "Punkte", paint: (g, w, h, u, _a, b) => {
    for (let y = 0, k = 0; y < h + u; y += u * 0.62, k += 1) for (let x = (k % 2) * u * 0.6; x < w + u; x += u * 1.2) fill(g, b, disc(x, y, u * 0.24));
  } },
  { name: "Karos", paint: (g, w, h, u, _a, b) => {
    g.fillStyle = b;
    for (let y = 0; y * u < h; y += 1) for (let x = y % 2; x * u < w; x += 2) g.fillRect(x * u, y * u, u, u);
  } },
  { name: "Zickzack", paint: (g, w, h, u, _a, b) => {
    g.strokeStyle = b;
    g.lineWidth = u * 0.4;
    g.lineJoin = "miter";
    for (let y = 0; y < h + u * 2; y += u * 1.1) { g.beginPath(); for (let x = -u, k = 0; x < w + u * 2; x += u * 0.6, k += 1) g.lineTo(x, y + (k % 2) * u * 0.6); g.stroke(); }
  } },
  { name: "Strahlen", paint: (g, w, h, _u, _a, b) => {
    g.fillStyle = b;
    for (let k = 0; k < 16; k += 2) { const [p, q] = [(k / 16) * TAU, ((k + 1) / 16) * TAU]; const r = w + h; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(p) * r, h / 2 + Math.sin(p) * r); g.lineTo(w / 2 + Math.cos(q) * r, h / 2 + Math.sin(q) * r); g.fill(); }
  } },
  { name: "Wellen", paint: (g, w, h, u, _a, b) => {
    g.strokeStyle = b;
    g.lineWidth = u * 0.42;
    for (let y = -u; y < h + u; y += u) { g.beginPath(); for (let x = -4; x < w + 8; x += 4) g.lineTo(x, y + Math.sin((x / u) * 1.7 + y * 0.01) * u * 0.32); g.stroke(); }
  } },
  { name: "Flecken", paint: (g, w, h, u, _a, b) => {
    for (let y = 0, k = 0; y < h + u; y += u * 1.15, k += 1) for (let x = (k % 2) * u; x < w + u; x += u * 2) {
      const seed = Math.sin(x * 12.9 + y * 78.2) * 43758;
      const f = seed - Math.floor(seed);
      fill(g, b, disc(x, y, u * (0.5 + f * 0.4), u * (0.28 + f * 0.2), f * 6), disc(x + u * 0.5, y + u * 0.3 * (f - 0.5), u * 0.36, u * 0.3, f * 3));
    }
  } },
  { name: "Verlauf", paint: (g, w, h, _u, a, b) => {
    const blend = g.createLinearGradient(0, 0, w > h * 1.4 ? w : 0, w > h * 1.4 ? 0 : h);
    blend.addColorStop(0, a);
    blend.addColorStop(1, b);
    g.fillStyle = blend;
    g.fillRect(0, 0, w, h);
  } },
];
