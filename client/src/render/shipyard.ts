/**
 * Werft: Bausteine für Boote und Laster im Stil „Modellbau“.
 *
 * Alles landet in einem einzigen Netz mit Eckfarben und harten Kanten. `aWindow = 1` markiert Scheiben,
 * die nachts leuchten (siehe `nightWindowCompile`). +Z ist vorn, y = 0 die Wasserlinie.
 */
import * as THREE from "three";
import { moveShape } from "./fastGeometry.ts";

export type P3 = readonly [number, number, number];

/** Farben aus docs/STYLE.md, dunkle und helle Nachbarn für Fugen und Planken. */
export const HUE = {
  brick: 0xd9482c, brickDark: 0xa93a28, orange: 0xe8652d, yellow: 0xf5b83a, ochre: 0xf0a83c,
  cream: 0xf6ebd9, white: 0xfaf6ee, plum: 0x5b4c58, plumDark: 0x41343f, teal: 0x2f9c9c, tealDark: 0x24737a,
  wood: 0xc98f56, woodDark: 0xa86c3e, rope: 0xe0c894, steel: 0xcfc6bf, stone: 0xa59a96, glass: 0x9fd4dc, leaf: 0x5c9a42,
} as const;

export interface HullLines {
  /** Heck und Bugspitze auf Deckshöhe. */
  stern: number;
  bow: number;
  beam: number;
  /** Kiel; darüber die Farbbänder [Oberkante, Farbe], zuletzt bis zur Bordkante. */
  keel: number;
  bands: readonly (readonly [number, number])[];
  side: number;
  /** Bordkante mittschiffs, Anstieg zum Bug und zum Heck. */
  edge: number;
  rise: number;
  riseStern?: number;
  /** Heckbreite im Verhältnis zur größten Breite. */
  transom: number;
  /** Ab welchem Anteil der Länge der Bug zuläuft, und wie bauchig (größer = voller). */
  shoulder?: number;
  full?: number;
  /** Überhang des Bugs über den Kiel. */
  rake: number;
  /** Breite des Bodens im Verhältnis zum Deck. */
  floor?: number;
  rail: number;
  deck: number;
  planks: readonly [number, number];
  plankCount?: number;
  wall?: number;
  stations?: number;
}

export interface Hull {
  /** Punkt an der Bordkante; side −1 links, 1 rechts, `inset` nach innen. */
  edgeAt(z: number, side: number, inset?: number): THREE.Vector3;
  /** Punkt außen am Rumpf auf Höhe y. */
  sideAt(z: number, side: number, y: number, out?: number): THREE.Vector3;
  half(z: number): number;
  deck: number;
}

const A = new THREE.Vector3();
const B = new THREE.Vector3();
const N = new THREE.Vector3();

export class Yard {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly nor: number[] = [];
  private readonly win: number[] = [];
  private readonly tint = new THREE.Color();

  tri(a: P3, b: P3, c: P3, color: number, lit = false): this {
    N.subVectors(B.set(...b), A.set(...a)).cross(A.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]));
    if (N.lengthSq() < 1e-12) return this;
    N.normalize();
    this.tint.set(color);
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(N.x, N.y, N.z);
      this.col.push(this.tint.r, this.tint.g, this.tint.b);
      this.win.push(lit ? 1 : 0);
    }
    return this;
  }

  /** Viereck, von außen gesehen gegen den Uhrzeigersinn. */
  quad(a: P3, b: P3, c: P3, d: P3, color: number, lit = false): this {
    return this.tri(a, b, c, color, lit).tri(a, c, d, color, lit);
  }

  geo(source: THREE.BufferGeometry, color: number, at: P3 = [0, 0, 0], turn: P3 = [0, 0, 0], lit = false): this {
    const flat = source.index ? source.toNonIndexed() : source;
    moveShape(flat, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at));
    const p = flat.getAttribute("position").array;
    const n = flat.getAttribute("normal").array;
    this.tint.set(color);
    for (let i = 0; i < p.length; i += 3) {
      this.pos.push(p[i]!, p[i + 1]!, p[i + 2]!);
      this.nor.push(n[i]!, n[i + 1]!, n[i + 2]!);
      this.col.push(this.tint.r, this.tint.g, this.tint.b);
      this.win.push(lit ? 1 : 0);
    }
    source.dispose();
    return this;
  }

  box(at: P3, size: P3, color: number, turn?: P3, lit = false): this {
    return this.geo(new THREE.BoxGeometry(...size), color, at, turn, lit);
  }

  /** Kasten mit gebrochenen Ecken und Oberkanten; `at` ist die Mitte der Unterseite. */
  block(at: P3, size: P3, color: number, cut = 0.06, top = color): this {
    const [w, h, d] = [size[0] / 2, size[1], size[2] / 2];
    const ring = (y: number, k: number): P3[] =>
      ([[w - k, d - cut], [w - cut, d - k], [cut - w, d - k], [k - w, d - cut], [k - w, cut - d], [cut - w, k - d], [w - cut, k - d], [w - k, cut - d]] as const)
        .map(([x, z]) => [at[0] + x, at[1] + y, at[2] + z]);
    const [low, mid, high] = [ring(0, 0), ring(h - cut, 0), ring(h, cut * 0.9)];
    for (let i = 0; i < 8; i += 1) {
      const j = (i + 1) % 8;
      this.quad(low[j]!, low[i]!, mid[i]!, mid[j]!, color).quad(mid[j]!, mid[i]!, high[i]!, high[j]!, top);
      this.tri([at[0], at[1] + h, at[2]], high[j]!, high[i]!, top);
    }
    return this;
  }

  /**
   * Seitenriss (z, y; gegen den Uhrzeigersinn von rechts gesehen) quer ausgezogen, nach oben schmaler:
   * Führerhäuser, Kajüten, schräge Scheiben.
   */
  prism(profile: readonly (readonly [number, number])[], half: (y: number) => number, color: number, x = 0, lit = false): this {
    const right = profile.map(([z, y]): P3 => [x + half(y), y, z]);
    const left = profile.map(([z, y]): P3 => [x - half(y), y, z]);
    const n = profile.length;
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      this.quad(right[i]!, right[j]!, left[j]!, left[i]!, color, lit);
      if (i > 0 && i < n - 1) this.tri(right[0]!, right[i + 1]!, right[i]!, color, lit).tri(left[0]!, left[i]!, left[i + 1]!, color, lit);
    }
    return this;
  }

  cyl(at: P3, r: number, h: number, color: number, turn?: P3, seg = 8, rTop = r): this {
    return this.geo(new THREE.CylinderGeometry(rTop, r, h, seg), color, at, turn);
  }

  ball(at: P3, size: P3 | number, color: number): this {
    const g = new THREE.IcosahedronGeometry(1, 1);
    if (typeof size === "number") g.scale(size, size, size);
    else g.scale(...size);
    return this.geo(g, color, at);
  }

  /** Dünne Stange zwischen zwei Punkten. */
  bar(a: THREE.Vector3 | P3, b: THREE.Vector3 | P3, r: number, color: number, sides = 4): this {
    const from = a instanceof THREE.Vector3 ? a.clone() : new THREE.Vector3(...a);
    const to = b instanceof THREE.Vector3 ? b.clone() : new THREE.Vector3(...b);
    const len = from.distanceTo(to);
    const g = new THREE.CylinderGeometry(r, r, len, sides, 1, sides > 4);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    return this.geo(g, color, from.add(to).multiplyScalar(0.5).toArray() as [number, number, number]);
  }

  /** Rettungsring: vier rote und vier weiße Felder. */
  lifebuoy(at: P3, r: number, turn: P3 = [0, Math.PI / 2, 0]): this {
    for (let i = 0; i < 8; i += 1) {
      const g = new THREE.TorusGeometry(r, r * 0.3, 5, 1, Math.PI / 4 + 0.02);
      g.rotateZ((i * Math.PI) / 4);
      this.geo(g, i % 2 ? HUE.white : HUE.brick, at, turn);
    }
    return this;
  }

  /** Reifen als Fender an der Bordwand. */
  tyre(at: P3, r: number): this {
    return this.geo(new THREE.TorusGeometry(r, r * 0.38, 5, 9), HUE.plumDark, at, [0, Math.PI / 2, 0]);
  }

  /** Rundes Bullauge mit Messingrand, an der Seite `side`. */
  porthole(at: THREE.Vector3, side: number, r: number): this {
    return this.geo(new THREE.CylinderGeometry(r, r, 0.03, 8), HUE.yellow, [at.x, at.y, at.z], [0, 0, -side * Math.PI / 2])
      .geo(new THREE.CylinderGeometry(r * 0.68, r * 0.68, 0.02, 8), HUE.glass, [at.x + side * 0.012, at.y, at.z], [0, 0, -side * Math.PI / 2], true);
  }

  /** Reling auf Pfosten entlang der Punkte. */
  railing(points: readonly THREE.Vector3[], height: number, color: number, r = 0.018, rows = 2): this {
    points.forEach((p, i) => {
      this.bar(p, new THREE.Vector3(p.x, p.y + height, p.z), r, color);
      const next = points[i + 1];
      if (!next) return;
      for (let k = 1; k <= rows; k += 1) {
        const lift = (height * k) / rows;
        this.bar(new THREE.Vector3(p.x, p.y + lift, p.z), new THREE.Vector3(next.x, next.y + lift, next.z), k === rows ? r * 1.25 : r * 0.8, color);
      }
    });
    return this;
  }

  hull(lines: HullLines): Hull {
    const { stern, bow, beam, keel, edge, rise, riseStern = rise * 0.25, transom, shoulder = 0.42, full = 1.8, rake, floor = 0.62, deck, wall = beam * 0.045 } = lines;
    const count = lines.stations ?? 11;
    const length = bow - stern;
    const sheer = (t: number): number => edge + rise * Math.max(0, (t - 0.35) / 0.65) ** 2 + riseStern * Math.max(0, 1 - t / 0.35) ** 2;
    const half = (t: number): number => {
      const aft = transom + (1 - transom) * Math.sin(Math.min(1, t / shoulder) * Math.PI / 2);
      const fore = t <= shoulder ? 1 : 1 - ((t - shoulder) / (1 - shoulder)) ** full;
      return (beam / 2) * aft * fore;
    };
    /** Punkt der Außenhaut; v = 0 Kiel … 1 Bordkante. */
    const skin = (t: number, y: number, side: number, out = 0): P3 => {
      const top = sheer(t);
      const v = Math.min(1, Math.max(0, (y - keel) / (top - keel)));
      const w = half(t) * (floor + (1 - floor) * v ** 0.75) + (t < 0.995 ? out : 0);
      return [side * w, y, stern + t * (length - rake * (1 - v) ** 1.2) + (t > 0.995 ? out : 0)];
    };
    /** Rand des Decks, immer innerhalb der Außenhaut auf dieser Höhe. */
    const floorAt = (t: number, side: number): P3 => {
      const p = skin(t, deck, side);
      return [side * Math.max(0, Math.abs(p[0]) - wall), deck, p[2] - (t > 0.9 ? wall * 1.6 * (t - 0.9) * 10 : 0)];
    };
    // Bugstationen enger setzen, dort ist die Krümmung
    const ts = Array.from({ length: count }, (_, i) => 1 - (1 - i / (count - 1)) ** 1.35);
    const levels = [keel, ...lines.bands.map(([y]) => y)];
    const colors = [...lines.bands.map(([, color]) => color), lines.side];
    for (let i = 0; i < count - 1; i += 1) {
      const [t0, t1] = [ts[i]!, ts[i + 1]!];
      for (const side of [-1, 1]) {
        const strip = (a: P3, b: P3, c: P3, d: P3, color: number): void => void (side > 0 ? this.quad(a, b, c, d, color) : this.quad(b, a, d, c, color));
        colors.forEach((color, k) => {
          const y0 = levels[k]!;
          const y1 = (t: number): number => levels[k + 1] ?? sheer(t);
          strip(skin(t0, y0, side), skin(t0, y1(t0), side), skin(t1, y1(t1), side), skin(t1, y0, side), color);
        });
        // Scheuerleiste und Bordkante, dann innen hinunter aufs Deck
        const [h0, h1] = [sheer(t0), sheer(t1)];
        const lip = 0.022 * Math.max(1, beam);
        const o = (t: number, h: number, y: number): P3 => { const p = skin(t, h, side, lip); return [p[0], y, p[2]]; };
        const inner = (t: number, h: number, y: number): P3 => { const p = skin(t, h, side); return [side * Math.max(0, Math.abs(p[0]) - wall), y, Math.min(p[2], bow - wall * 1.6)]; };
        strip(skin(t0, h0 - lip * 3, side), o(t0, h0, h0 - lip * 2), o(t1, h1, h1 - lip * 2), skin(t1, h1 - lip * 3, side), lines.rail);
        strip(o(t0, h0, h0 - lip * 2), o(t0, h0, h0 + lip), o(t1, h1, h1 + lip), o(t1, h1, h1 - lip * 2), lines.rail);
        strip(o(t0, h0, h0 + lip), inner(t0, h0, h0 + lip), inner(t1, h1, h1 + lip), o(t1, h1, h1 + lip), lines.rail);
        if (deck < Math.max(h0, h1)) strip(inner(t0, h0, h0 + lip), floorAt(t0, side), floorAt(t1, side), inner(t1, h1, h1 + lip), HUE.cream);
      }
      const n = lines.plankCount ?? 8;
      const [wa, wb] = [floorAt(t0, 1)[0], floorAt(t1, 1)[0]];
      const zAt = (t: number): number => floorAt(t, 1)[2];
      for (let k = 0; k < n; k += 1) {
        const [a, b] = [(k / n) * 2 - 1, ((k + 1) / n) * 2 - 1];
        this.quad([a * wa, deck, zAt(t0)], [a * wb, deck, zAt(t1)], [b * wb, deck, zAt(t1)], [b * wa, deck, zAt(t0)], lines.planks[k % 2]!);
      }
    }
    // Heckspiegel, außen und innen
    colors.forEach((color, k) => {
      const [y0, y1] = [levels[k]!, levels[k + 1] ?? sheer(0)];
      this.quad(skin(0, y0, 1), skin(0, y0, -1), skin(0, y1, -1), skin(0, y1, 1), color);
    });
    const [w, top] = [half(0), sheer(0) + 0.022 * Math.max(1, beam)];
    if (deck < top) {
      this.quad([w, top - 0.1, stern - 0.02], [-w, top - 0.1, stern - 0.02], [-w, top, stern - 0.02], [w, top, stern - 0.02], lines.rail);
      this.quad([w, top, stern - 0.02], [-w, top, stern - 0.02], [-w, top, stern + wall], [w, top, stern + wall], lines.rail);
      this.quad([-w, deck, stern + wall], [w, deck, stern + wall], [w, top, stern + wall], [-w, top, stern + wall], HUE.cream);
    }
    const tOf = (z: number): number => Math.min(1, Math.max(0, (z - stern) / length));
    return {
      deck,
      half: (z) => half(tOf(z)),
      edgeAt: (z, side, inset = wall / 2) => {
        const t = tOf(z);
        return new THREE.Vector3(side * Math.max(0, half(t) - inset), sheer(t) + 0.02, z);
      },
      sideAt: (z, side, y, out = 0) => {
        const v = Math.min(1, Math.max(0, (y - keel) / (sheer(tOf(z)) - keel)));
        return new THREE.Vector3(...skin(Math.min(0.99, Math.max(0, (z - stern) / (length - rake * (1 - v) ** 1.2))), y, side, out));
      },
    };
  }

  /** Dreieckiges, vom Wind gewölbtes Tuch mit Bahnen; von beiden Seiten sichtbar. */
  sail(foot: P3, clew: P3, head: P3, belly: number, stripes: readonly number[], cols = 5): this {
    const rows = stripes.length;
    const at = (u: number, v: number): P3 => {
      const k = u * (1 - v);
      const bulge = belly * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.05)) * Math.sin(Math.PI * (0.15 + v * 0.8)) * (1 - v * 0.5);
      return [foot[0] + (clew[0] - foot[0]) * k + (head[0] - foot[0]) * v + bulge, foot[1] + (clew[1] - foot[1]) * k + (head[1] - foot[1]) * v, foot[2] + (clew[2] - foot[2]) * k + (head[2] - foot[2]) * v];
    };
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const [a, b, d, e] = [at(c / cols, r / rows), at((c + 1) / cols, r / rows), at((c + 1) / cols, (r + 1) / rows), at(c / cols, (r + 1) / rows)];
        this.quad(a, b, d, e, stripes[r]!).quad(b, a, e, d, stripes[r]!);
      }
    }
    return this;
  }

  done(): THREE.BufferGeometry {
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    out.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    out.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    out.setAttribute("aWindow", new THREE.Float32BufferAttribute(this.win, 1));
    return out;
  }
}

export const spread = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));
