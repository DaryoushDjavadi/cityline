/**
 * How strong the wind blows at every place, as a small picture for the graphics card: trees bend by it, the wind view
 * is coloured by it. Everybody works out the same wind from the time of the city, so nothing has to be sent.
 */
import * as THREE from "three";
import { CELL_SIZE, windAt, windDirAt, occupancyStamp, windShare, type CityState } from "../../../shared/src/index.ts";

/** Rows of cells that are worked out per frame: a new building never costs a frame. */
const ROWS = 4;

export class WindField {
  readonly uniforms = {
    uWindMap: { value: blank() },
    /** Half size of the island in metres, to find the cell of a place. */
    uWindSize: { value: new THREE.Vector2(1, 1) },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uWindPower: { value: 0.7 },
    uWindShow: { value: 0 },
    uWindClock: { value: 0 },
  };
  private data = new Uint8Array(0);
  private row = -1;
  private seen = -1;
  private ground = NaN;
  private rest = 0;
  private city: CityState | null = null;
  private side = 0;

  update(dt: number, city: CityState, show: boolean): void {
    const u = this.uniforms;
    const angle = windDirAt(city.tick);
    u.uWindDir.value.set(Math.cos(angle), Math.sin(angle));
    u.uWindPower.value += (windAt(city.tick) - u.uWindPower.value) * Math.min(1, dt * 0.8);
    u.uWindShow.value += ((show ? 1 : 0) - u.uWindShow.value) * Math.min(1, dt * 6);
    u.uWindClock.value += dt * (0.5 + u.uWindPower.value);
    this.rest -= dt;
    if (this.city !== city || this.side !== city.width * 1000 + city.height) {
      this.city = city;
      this.side = city.width * 1000 + city.height;
      this.data = new Uint8Array(city.width * city.height).fill(128);
      u.uWindMap.value.dispose();
      const map = new THREE.DataTexture(this.data, city.width, city.height, THREE.RedFormat);
      map.magFilter = map.minFilter = THREE.LinearFilter;
      map.unpackAlignment = 1;
      map.needsUpdate = true;
      u.uWindMap.value = map;
      u.uWindSize.value.set((city.width * CELL_SIZE) / 2, (city.height * CELL_SIZE) / 2);
      this.row = 0;
      this.seen = city.revision;
      this.ground = groundOf(city);
    } else if (this.row < 0 && this.seen !== city.revision && this.rest <= 0) {
      // The revision also moves with every step of the city: only hills and houses change the wind
      this.seen = city.revision;
      const ground = groundOf(city);
      if (ground === this.ground) this.rest = 6;
      else {
        this.ground = ground;
        this.row = 0;
      }
    }
    if (this.row < 0) return;
    const end = Math.min(city.height, this.row + ROWS);
    for (; this.row < end; this.row += 1) for (let x = 0; x < city.width; x += 1) {
      const i = this.row * city.width + x;
      this.data[i] = Math.round(((windShare(city, i) - 0.4) / 0.95) * 255);
    }
    if (this.row >= city.height) {
      this.row = -1;
      this.rest = 6;
      u.uWindMap.value.needsUpdate = true;
    }
  }
}

/** Everything `windShare` looks at: the ground with what levels it, and houses high enough to stand in the way. */
function groundOf(city: CityState): number {
  let hash = occupancyStamp(city) ^ Math.imul(city.terrainDeltas?.rev ?? 0, 31) ^ Math.imul(city.gen?.seed ?? 0, 131);
  for (let i = 0; i < city.levels.length; i += 1) hash = Math.imul(hash, 31) + (city.levels[i]! > 2 ? 1 : 0) | 0;
  return hash;
}

function blank(): THREE.DataTexture {
  const map = new THREE.DataTexture(new Uint8Array([128]), 1, 1, THREE.RedFormat);
  map.needsUpdate = true;
  return map;
}

/** 0.4 … 1.35 at a place, times the wind right now. */
export const WIND_GLSL = `
  uniform sampler2D uWindMap;
  uniform vec2 uWindSize;
  uniform vec2 uWindDir;
  uniform float uWindPower;
  float windOver(vec2 xz) { return (0.4 + 0.95 * texture2D(uWindMap, xz / uWindSize * 0.5 + 0.5).r) * uWindPower; }`;

/** The wind view on the ground: calm hollows in plum blue, over petrol to yellow and brick red ridges, with gusts running through. */
export const WIND_VIEW_GLSL = `
  if (uWindShow > 0.01) {
    float blow = clamp((windOver(vWindXZ) - 0.2) / 1.05, 0.0, 1.0);
    vec3 calm = vec3(0.36, 0.42, 0.58);
    vec3 fresh = vec3(0.20, 0.66, 0.62);
    vec3 strong = vec3(0.97, 0.73, 0.24);
    vec3 storm = vec3(0.86, 0.29, 0.18);
    vec3 tint = blow < 0.34 ? mix(calm, fresh, blow / 0.34) : blow < 0.68 ? mix(fresh, strong, (blow - 0.34) / 0.34) : mix(strong, storm, (blow - 0.68) / 0.32);
    float ahead = dot(vWindXZ, uWindDir);
    float side = dot(vWindXZ, vec2(-uWindDir.y, uWindDir.x));
    float lane = floor(side / 3.4);
    float off = fract(sin(lane * 91.7) * 437.5);
    float bend = (fract(side / 3.4 + 0.06 * sin(ahead * 0.09 + off * 6.28)) - 0.5) * 2.0;
    float run = fract(ahead / 46.0 - uWindClock * (0.16 + 0.12 * off) + off * 7.0);
    float streak = smoothstep(0.0, 0.55, run) * (1.0 - smoothstep(0.92, 1.0, run)) * (1.0 - smoothstep(0.1, 0.42, abs(bend)));
    float grey = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));
    vec3 seen = mix(vec3(grey), gl_FragColor.rgb, 0.25) * 0.55 + tint * (0.32 + 0.36 * grey);
    seen = mix(seen, vec3(1.0, 0.97, 0.88), streak * (0.12 + 0.6 * blow));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, seen, uWindShow * 0.94);
  }`;
