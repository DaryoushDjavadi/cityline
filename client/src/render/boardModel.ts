/** Real boards instead of boxes: rounded outline, lifted tips, printed top sheet. */
import * as THREE from "three";

export interface BoardShape {
  length: number;
  width: number;
  thickness: number;
  /** How far nose and tail are lifted. */
  rocker: number;
  /** 0 = same curve all along (wakeboard), 1 = flat middle with turned-up tips (snowboard). */
  flat: number;
  /** Waist: 0 = straight sides, 0.15 = strong side cut. */
  sidecut: number;
  colors: { base: string; a: string; b: string; ink: string };
  /** Which print is on the top sheet. */
  print: "waves" | "peaks";
}

function topSheet(c: BoardShape["colors"], print: BoardShape["print"]): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 512;
  const g = cv.getContext("2d");
  if (!g) return null;
  g.fillStyle = c.base;
  g.fillRect(0, 0, 128, 512);
  if (print === "waves") {
    [c.a, c.b, c.a].forEach((color, k) => {
      g.strokeStyle = color;
      g.lineWidth = k === 1 ? 9 : 22;
      g.beginPath();
      for (let y = -10; y <= 522; y += 6) g.lineTo(64 + (k - 1) * 30 + Math.sin(y * 0.021 + k * 0.5) * 26, y);
      g.stroke();
    });
  } else {
    // Two mountain ridges facing each other, sun in between
    for (const flip of [false, true]) {
      g.save();
      if (flip) {
        g.translate(128, 512);
        g.rotate(Math.PI);
      }
      g.fillStyle = c.a;
      g.beginPath();
      [[0, 0], [0, 150], [26, 104], [48, 168], [76, 92], [102, 150], [128, 112], [128, 0]].forEach(([x, y], i) => (i ? g.lineTo(x!, y!) : g.moveTo(x!, y!)));
      g.fill();
      g.restore();
    }
    g.fillStyle = c.b;
    g.beginPath();
    g.arc(64, 256, 40, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = c.base;
    for (let k = 0; k < 4; k += 1) g.fillRect(20, 258 + k * 10, 88, 2.4 + k);
  }
  g.strokeStyle = c.ink;
  g.lineWidth = 5;
  g.strokeRect(2, 2, 124, 508);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const sheets = new Map<string, THREE.CanvasTexture | null>();

/** Board along +Z, underside at y = 0 in the middle. */
export function buildBoardModel(s: BoardShape): THREE.Mesh {
  const NL = 28;
  const NW = 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const top: number[] = [];
  const rest: number[] = [];
  const half = s.length / 2;
  const point = (l: number, w: number, up: boolean): void => {
    const u = (l / NL) * 2 - 1;
    const au = Math.abs(u);
    // Round tips: the outline closes like half an ellipse over the last stretch
    const tip = Math.max(0, (au - 0.72) / 0.28);
    const wide = (s.width / 2) * (1 - s.sidecut * (1 - Math.min(1, au / 0.72) ** 2)) * Math.sqrt(Math.max(0, 1 - tip * tip * 0.985));
    const v = (w / NW) * 2 - 1;
    const bent = s.flat > 0 ? Math.max(0, (au - 0.62 * s.flat) / (1 - 0.62 * s.flat)) : au;
    const y = s.rocker * bent * bent;
    // Thin edges, thicker core
    const core = s.thickness * (0.45 + 0.55 * (1 - v * v)) * (1 - 0.35 * tip);
    pos.push(v * wide, y + (up ? core : 0), u * half);
    uv.push(w / NW, l / NL);
  };
  for (const up of [true, false]) for (let l = 0; l <= NL; l += 1) for (let w = 0; w <= NW; w += 1) point(l, w, up);
  const row = NW + 1;
  const off = (NL + 1) * row;
  for (let l = 0; l < NL; l += 1) {
    for (let w = 0; w < NW; w += 1) {
      const i = l * row + w;
      top.push(i, i + row, i + 1, i + 1, i + row, i + row + 1);
      const j = off + i;
      rest.push(j, j + 1, j + row, j + 1, j + row + 1, j + row);
    }
    // Side walls
    const a = l * row;
    const b = l * row + NW;
    rest.push(a, off + a, a + row, a + row, off + a, off + a + row);
    rest.push(b, b + row, off + b, b + row, off + b + row, off + b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex([...top, ...rest]);
  geo.addGroup(0, top.length, 0);
  geo.addGroup(top.length, rest.length, 1);
  geo.computeVertexNormals();
  const key = s.print + JSON.stringify(s.colors);
  if (!sheets.has(key)) sheets.set(key, topSheet(s.colors, s.print));
  const map = sheets.get(key) ?? null;
  const mesh = new THREE.Mesh(geo, [
    new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : s.colors.base, roughness: 0.32, metalness: 0.04 }),
    new THREE.MeshStandardMaterial({ color: s.colors.ink, roughness: 0.5 }),
  ]);
  mesh.castShadow = true;
  mesh.userData.sheet = true;
  return mesh;
}
