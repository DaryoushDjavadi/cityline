/**
 * The small round map while walking and riding, and the whole island on a card. The island is painted into one picture
 * when something was built; the round map only turns that picture.
 */
import "./miniMap.css";
import {
  AVENUE_FLAG, ServiceKind, Zone, cellCoords, cellHeight, cellToWorld, isAvenue, isBeach, isRoad, isWater, localSnowDepthMeters, withStillTerrain,
  type CityState,
} from "../../../shared/src/index.ts";
import type { SeasonId } from "../../../shared/src/season.ts";
import { escapeText, Sheet } from "./sheet.ts";
import { PLACE_COLORS } from "./placesCard.ts";
import { PLACE_KINDS } from "../../../shared/src/places.ts";

/** Pixels of the picture for one field. */
const PX = 6;
const KEY = "cityline-minikarte";

export interface MapDot { x: number; z: number; name: string; color: string }

export interface MapHooks {
  city: () => CityState | null;
  season: () => SeasonId;
  /** Where the player is and where they look (0 = north, clockwise). */
  me: () => { x: number; z: number; view: number } | null;
  mates: () => MapDot[];
  homes: () => { x: number; z: number; name: string }[];
  /** The goal changed. */
  goal: (at: { x: number; z: number } | null) => void;
}

const SIGHTS: readonly [number, string, string][] = [
  [ServiceKind.CityHall, "cityhall", "Rathaus"], [ServiceKind.SkiLift, "ski_lift", "Lift"], [ServiceKind.Harbor, "harbor", "Hafen"], [ServiceKind.Airport, "airport", "Flughafen"],
  [ServiceKind.Tierpark, "tierpark", "Erlebnispark"], [ServiceKind.Seaworld, "seaworld", "Meereswelt"], [ServiceKind.Skatepark, "skatepark", "Skatepark"], [ServiceKind.Wheel, "wheel", "Riesenrad"], [ServiceKind.Tower, "tvtower", "Fernsehturm"],
];

/** The square of the island that has land in it, in fields. */
function landSquare(city: CityState): { x: number; y: number; size: number } {
  let [x0, y0, x1, y1] = [city.width, city.height, 0, 0];
  for (let i = 0; i < city.terrain.length; i += 1) {
    if (isWater(city, i)) continue;
    const x = i % city.width;
    const y = Math.floor(i / city.width);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  if (x1 < x0) return { x: 0, y: 0, size: city.width };
  const size = Math.min(city.width, city.height, Math.max(x1 - x0, y1 - y0) + 9);
  const fit = (mid: number, all: number): number => Math.max(0, Math.min(all - size, mid - size / 2));
  return { x: fit((x0 + x1 + 1) / 2, city.width), y: fit((y0 + y1 + 1) / 2, city.height), size };
}

const mix = (a: readonly number[], b: readonly number[], t: number): number[] => a.map((v, i) => v + (b[i]! - v) * t);

function meadow(biome: string | undefined, season: SeasonId): number[] {
  if (biome === "arid") return [222, 184, 122];
  if (biome === "tropical") return [126, 186, 92];
  return season === "winter" ? [232, 240, 246] : season === "autumn" ? [206, 176, 88] : season === "spring" ? [160, 204, 104] : [146, 190, 92];
}

/** The island from above, north on top. */
export function paintIsland(city: CityState, season: SeasonId, into: HTMLCanvasElement, depths: Float32Array): void {
  const { width, height } = city;
  into.width = width * PX;
  into.height = height * PX;
  const g = into.getContext("2d")!;
  const land = document.createElement("canvas");
  land.width = width;
  land.height = height;
  const lg = land.getContext("2d")!;
  const image = lg.createImageData(width, height);
  const grass = meadow(city.gen?.biome, season);
  const tall = new Float32Array(width * height);
  withStillTerrain(city, () => {
    for (let i = 0; i < tall.length; i += 1) tall[i] = isWater(city, i) ? -1 : cellHeight(city, i % width, Math.floor(i / width));
  });
  for (let i = 0; i < tall.length; i += 1) {
    const x = i % width;
    let color: number[];
    if (tall[i]! < 0) {
      let near = false;
      for (const d of [1, -1, width, -width, 2, -2, 2 * width, -2 * width]) if ((tall[i + d] ?? -1) >= 0) near = true;
      color = near ? [74, 178, 176] : [47, 146, 152];
    } else {
      const slope = x > 0 && i >= width && tall[i - 1]! >= 0 && tall[i - width]! >= 0 ? (tall[i]! - tall[i - 1]! + tall[i]! - tall[i - width]!) * 0.06 : 0;
      color = isBeach(city, i) ? [240, 220, 172] : mix(grass, [142, 128, 112], Math.max(0, Math.min(0.75, (tall[i]! - 9) / 16)));
      if (depths[i]! > 0.04) color = mix(color, [250, 251, 250], Math.min(1, depths[i]! * 5));
      const light = 1 + Math.max(-0.26, Math.min(0.2, slope));
      color = color.map((v) => v * light);
    }
    image.data.set([color[0]!, color[1]!, color[2]!, 255], i * 4);
  }
  lg.putImageData(image, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(land, 0, 0, into.width, into.height);
  // Streets as bands with a pale rim, all rims first
  const streets: [number, number, number][] = [];
  for (let i = 0; i < tall.length; i += 1) if (isRoad(city, i)) streets.push([(i % width + 0.5) * PX, (Math.floor(i / width) + 0.5) * PX, city.roads[i]!]);
  for (const rim of [true, false]) {
    for (const [cx, cy, bits] of streets) {
      const wide = rim ? PX * 0.88 : PX * 0.56;
      g.fillStyle = rim ? "#f6ebd9" : bits & AVENUE_FLAG ? "#c9764f" : "#7a6877";
      g.fillRect(cx - wide / 2, cy - wide / 2, wide, wide);
      const far = PX / 2;
      if (bits & 1) g.fillRect(cx - wide / 2, cy - far, wide, far);
      if (bits & 2) g.fillRect(cx, cy - wide / 2, far, wide);
      if (bits & 4) g.fillRect(cx - wide / 2, cy, wide, far);
      if (bits & 8) g.fillRect(cx - far, cy - wide / 2, far, wide);
    }
  }
  for (let i = 0; i < tall.length; i += 1) {
    const service = city.services[i]!;
    const left = (i % width) * PX;
    const top = Math.floor(i / width) * PX;
    let color = "";
    if (city.levels[i]! > 0) color = city.zones[i] === Zone.Residential ? "#d9482c" : city.zones[i] === Zone.Commercial ? "#2f9c9c" : "#c08a3c";
    else if (service === ServiceKind.Park) color = "#5f9a48";
    else if (service !== ServiceKind.None && service !== ServiceKind.Lamp && !isRoad(city, i) && !isAvenue(city, i)) color = "#5b4c58";
    if (!color) continue;
    g.fillStyle = "rgba(60,44,56,.28)";
    g.fillRect(left + 1.6, top + 1.6, PX - 1, PX - 1);
    g.fillStyle = color;
    g.fillRect(left + 0.8, top + 0.8, PX - 1.6, PX - 1.6);
  }
}

/** Snow on every field, a few rows at a time: that is the slow part. */
function* measureSnow(city: CityState, into: Float32Array): Generator<void> {
  for (let y = 0; y < city.height; y += 1) {
    withStillTerrain(city, () => {
      for (let x = 0; x < city.width; x += 1) {
        const i = y * city.width + x;
        into[i] = isWater(city, i) || isBeach(city, i) ? 0 : localSnowDepthMeters(city, (x - city.width / 2 + 0.5) * 10, (y - city.height / 2 + 0.5) * 10);
      }
    });
    yield;
  }
}

class BigMap extends Sheet {
  constructor(private readonly owner: MiniMap) {
    super("Karte");
    this.root.classList.add("bm");
  }

  protected act(name: string): void {
    if (name === "clear") this.owner.setGoal(null);
    else if (name === "small") this.owner.shrink();
    else return;
    this.show();
  }

  show(): void {
    const { hooks, picture, goal } = this.owner;
    const city = hooks.city();
    if (!city) return;
    const crop = landSquare(city);
    const place = (x: number, z: number): string => {
      const at = [(x / 10 + city.width / 2 - crop.x) / crop.size, (z / 10 + city.height / 2 - crop.y) / crop.size].map((v) => (Math.max(0.03, Math.min(0.97, v)) * 100).toFixed(2));
      return `left:${at[0]}%;top:${at[1]}%`;
    };
    const icons: string[] = [];
    const seen: { x: number; z: number }[] = [];
    for (const [kind, image, label] of SIGHTS) {
      for (let i = city.services.indexOf(kind as never), n = 0; i >= 0 && n < 6; i = city.services.indexOf(kind as never, i + 1), n += 1) {
        const at = cellToWorld(city, cellCoords(city, i).x, cellCoords(city, i).y);
        // Neighbours do not lie on top of each other
        if (seen.some((other) => Math.hypot(other.x - at.x, other.z - at.z) < 62)) continue;
        seen.push(at);
        icons.push(`<img class="bm-icon" src="${import.meta.env.BASE_URL}karten/${image}.webp" alt="${label}" title="${label}" style="${place(at.x, at.z)}">`);
      }
    }
    for (const home of hooks.homes()) icons.push(`<span class="bm-home" title="${escapeText(home.name)}" style="${place(home.x, home.z)}"><svg viewBox="0 0 24 24"><path d="M3 11.500 12 4l9 7.500V21h-6v-6H9v6H3Z"/></svg></span>`);
    for (const spot of city.progress?.places ?? []) icons.push(`<span class="bm-name" style="${place(spot.x, spot.z)};--name:${PLACE_COLORS[spot.kind]}" title="${PLACE_KINDS[spot.kind]}">${escapeText(spot.name)}</span>`);
    for (const mate of hooks.mates()) icons.push(`<span class="bm-mate" style="${place(mate.x, mate.z)};--mate:${mate.color}"><i></i>${escapeText(mate.name)}</span>`);
    const me = hooks.me();
    if (me) icons.push(`<span class="bm-me" style="${place(me.x, me.z)};rotate:${me.view.toFixed(3)}rad"><svg viewBox="0 0 24 24"><path d="M12 2 20 21l-8-5-8 5Z"/></svg></span>`);
    if (goal) icons.push(`<span class="bm-goal" style="${place(goal.x, goal.z)}"><svg viewBox="0 0 24 32"><path d="M12 31C5 21 2 16 2 11.500a10 10 0 0 1 20 0C22 16 19 21 12 31Z"/><circle cx="12" cy="11.500" r="3.800"/></svg></span>`);
    this.reveal();
    const body = this.fill("Karte", false, `<div class="bm-land">${icons.join("")}</div>
      <div class="bm-foot"><p>${goal ? `Ziel gesetzt${me ? `, noch ${Math.round(Math.hypot(goal.x - me.x, goal.z - me.z))} m` : ""}. Ein Pfeil zeigt dir den Weg.` : "Tippe auf die Karte, um ein Ziel zu setzen."}</p>${goal ? '<button type="button" class="tc-small" data-act="clear">Ziel löschen</button>' : ""}<button type="button" class="tc-small" data-act="small">${this.owner.small ? "Runde Karte zeigen" : "Nur Symbol zeigen"}</button></div>`);
    const land = body.querySelector<HTMLElement>(".bm-land")!;
    picture.style.cssText = `width:${(city.width / crop.size) * 100}%;height:${(city.height / crop.size) * 100}%;left:${(-crop.x / crop.size) * 100}%;top:${(-crop.y / crop.size) * 100}%`;
    land.prepend(picture);
    land.addEventListener("click", (event) => {
      const box = land.getBoundingClientRect();
      this.owner.setGoal({ x: (((event.clientX - box.left) / box.width) * crop.size + crop.x - city.width / 2) * 10, z: (((event.clientY - box.top) / box.height) * crop.size + crop.y - city.height / 2) * 10 });
      this.show();
    });
  }
}

export class MiniMap {
  readonly picture = document.createElement("canvas");
  goal: { x: number; z: number } | null = null;
  small: boolean;
  private readonly root = document.createElement("button");
  private readonly disc = document.createElement("canvas");
  /** On the rim of the round map: folds it into a small button. */
  private readonly fold = document.createElement("button");
  private readonly big: BigMap;
  private stamp = "";
  private paintedAt = -1e9;
  private depths = new Float32Array(0);
  private depthStamp = "";
  private job: Generator<void> | null = null;
  private frame = 0;
  private shown = false;

  constructor(readonly hooks: MapHooks) {
    const kept = localStorage.getItem(KEY);
    this.small = kept ? kept === "klein" : window.matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 380;
    this.root.type = "button";
    this.root.id = "mini-map";
    this.root.hidden = true;
    this.root.setAttribute("aria-label", "Karte öffnen");
    this.root.title = "Karte (M)";
    this.root.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 6-2.500 6 2.500 6-2.500V18l-6 2.500L9 18l-6 2.500Z"/><path d="M9 3.500V18M15 6v14.500"/></svg>';
    this.root.prepend(this.disc);
    this.root.classList.toggle("small", this.small);
    this.fold.type = "button";
    this.fold.id = "map-fold";
    this.fold.hidden = true;
    this.fold.innerHTML = "<i>–</i>";
    this.fold.setAttribute("aria-label", "Karte kleiner machen");
    this.fold.title = "Kleiner machen";
    document.body.append(this.root, this.fold);
    this.name();
    this.big = new BigMap(this);
    this.fold.addEventListener("pointerdown", (event) => event.stopPropagation());
    this.fold.addEventListener("click", (event) => {
      event.stopPropagation();
      this.fold.blur();
      this.shrink();
    });
    this.root.addEventListener("pointerdown", (event) => event.stopPropagation());
    this.root.addEventListener("click", (event) => {
      event.stopPropagation();
      this.root.blur();
      if (this.small) this.shrink();
      else this.open();
    });
  }

  /** On screen, so the key works. */
  get active(): boolean { return this.shown; }

  shrink(): void {
    this.small = !this.small;
    localStorage.setItem(KEY, this.small ? "klein" : "rund");
    this.root.classList.toggle("small", this.small);
    this.name();
  }
  private name(): void {
    this.root.setAttribute("aria-label", this.small ? "Karte zeigen" : "Karte öffnen");
    this.root.title = this.small ? "Karte zeigen" : "Karte (M)";
    this.fold.hidden = this.small || !this.shown;
  }

  setGoal(at: { x: number; z: number } | null): void {
    this.goal = at;
    this.hooks.goal(at);
  }

  open(): void {
    if (this.big.open) return this.big.close();
    this.refresh(true);
    if (this.job) this.refresh(true);
    this.big.show();
  }

  get opened(): boolean {
    return this.big.open;
  }

  /** A new city: the old goal means nothing there. */
  reset(): void {
    this.goal = null;
    this.stamp = this.depthStamp = "";
    this.job = null;
    this.big.close();
  }

  private refresh(now: boolean): void {
    const city = this.hooks.city();
    if (!city) return;
    const time = performance.now();
    if (this.job) {
      // A little in every picture, all of it when the card opens
      let done = false;
      do done = this.job.next().done === true; while (!done && (now || performance.now() - time < 2));
      if (!done) return;
      this.job = null;
      this.stamp = "";
    } else if (!now && time - this.paintedAt < 4000) return;
    const season = this.hooks.season();
    let built = 17;
    for (let i = 0; i < city.roads.length; i += 1) built = (Math.imul(built, 31) + city.roads[i]! + city.services[i]! * 131 + (city.levels[i]! > 0 ? 7 + city.zones[i]! : 0) + city.terrain[i]! * 977 + city.sculpt[i]! * 53) | 0;
    const stamp = `${season}:${city.gen?.seed}:${city.terrainDeltas ? Object.keys(city.terrainDeltas).length : 0}:${built}`;
    this.paintedAt = time;
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    if (this.depths.length !== city.terrain.length) this.depths = new Float32Array(city.terrain.length);
    paintIsland(city, season, this.picture, this.depths);
    let lifts = 0;
    for (let i = 0; i < city.services.length; i += 1) if (city.services[i] === ServiceKind.SkiLift || city.services[i] === ServiceKind.SnowCannon) lifts = (Math.imul(lifts, 31) + i) | 0;
    const under = `${city.gen?.seed}:${lifts}:${city.terrainDeltas ? Object.keys(city.terrainDeltas).length : 0}`;
    if (under === this.depthStamp) return;
    this.depthStamp = under;
    this.job = measureSnow(city, this.depths);
  }

  /** Once per picture. `on`: the player walks or rides. */
  private wide = 0;
  step(on: boolean): void {
    if (on !== this.shown) {
      this.shown = on;
      this.wide = 0;
      if (!on) this.big.close();
      this.root.hidden = !on;
      this.fold.hidden = !on || this.small;
      document.body.classList.toggle("has-map", on);
    }
    if (!on || this.small || (this.frame++ & 1) === 1) return;
    const me = this.hooks.me();
    const city = this.hooks.city();
    if (!me || !city) return;
    this.refresh(false);
    // Asking for the size lays out the whole page again: now and then is enough
    if (this.wide < 8 || this.frame % 90 < 2) this.wide = this.root.clientWidth;
    const size = Math.round(this.wide * Math.min(2, devicePixelRatio));
    if (size < 8) return;
    if (this.disc.width !== size) this.disc.width = this.disc.height = size;
    const g = this.disc.getContext("2d")!;
    const half = size / 2;
    /** Pixels per metre: 150 m to each side. */
    const scale = half / 150;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#2f9298";
    g.fillRect(0, 0, size, size);
    g.translate(half, half);
    g.rotate(-me.view);
    g.scale(scale, scale);
    g.translate(-me.x, -me.z);
    g.drawImage(this.picture, -city.width * 5, -city.height * 5, city.width * 10, city.height * 10);
    g.setTransform(1, 0, 0, 1, half, half);
    const sin = Math.sin(-me.view);
    const cos = Math.cos(-me.view);
    const dot = (x: number, z: number, color: string, r: number): void => {
      let dx = (x - me.x) * scale;
      let dz = (z - me.z) * scale;
      const far = Math.hypot(dx, dz);
      const edge = half - r - size * 0.05;
      if (far > edge) {
        dx *= edge / far;
        dz *= edge / far;
      }
      g.beginPath();
      g.arc(dx * cos - dz * sin, dx * sin + dz * cos, r, 0, 7);
      g.fillStyle = color;
      g.fill();
      g.lineWidth = r * 0.45;
      g.strokeStyle = "#fbf4e4";
      g.stroke();
    };
    for (const home of this.hooks.homes()) if (Math.hypot(home.x - me.x, home.z - me.z) < 140) dot(home.x, home.z, "#5b4c58", size * 0.038);
    if (this.goal) dot(this.goal.x, this.goal.z, "#d9482c", size * 0.055);
    for (const mate of this.hooks.mates()) dot(mate.x, mate.z, mate.color, size * 0.05);
    // North on the rim, the player in the middle
    g.font = `700 ${Math.round(size * 0.12)}px "Barlow Semi Condensed", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#3b2f3a";
    g.strokeStyle = "#fbf4e4";
    g.lineWidth = size * 0.035;
    const [nx, nz] = [sin * (half * 0.84), -cos * (half * 0.84)];
    g.strokeText("N", nx, nz);
    g.fillText("N", nx, nz);
    const s = size * 0.075;
    g.beginPath();
    g.moveTo(0, -s * 1.25);
    g.lineTo(s * 0.9, s);
    g.lineTo(0, s * 0.5);
    g.lineTo(-s * 0.9, s);
    g.closePath();
    g.fillStyle = "#f5b83a";
    g.strokeStyle = "#3b2f3a";
    g.lineWidth = size * 0.022;
    g.lineJoin = "round";
    g.stroke();
    g.fill();
  }
}
