/**
 * Stylized low-poly 3D models for storm protection buildables:
 * - Dike (Deich / Schutzwall): sloped stone-and-turf levee with timber flood markers
 * - LightningRod (Blitzableiter): copper-tipped lightning mast with grounding cable
 */
import * as THREE from "three";
import { HUE, Yard } from "./shipyard.ts";

/** Deich / Schutzwall: trapezoidal grass-and-stone levee spanning a full cell width. */
export function buildDikeGeometry(): THREE.BufferGeometry {
  const y = new Yard();
  const stone = 0x7e858c;
  const stoneDark = 0x626970;
  const grass = 0x5f9449;
  const grassTop = 0x73a858;
  const path = 0xcbb994;
  const wood = 0x7c5333;
  const red = 0xd64838;
  const sand = 0xd9c79e;

  // Wide stone foundation & riprap armor embankment (spans X = -4.9..+4.9 so adjacent dikes connect seamlessly)
  y.box([0, 0.25, 0], [9.8, 0.5, 7.8], stoneDark);
  // Sloped stepped levee core (grass + stone armor)
  y.box([0, 0.78, 0.1], [9.8, 0.62, 6.2], stone);
  y.box([0, 1.35, 0], [9.8, 0.62, 4.6], grass);
  y.box([0, 1.88, 0], [9.8, 0.52, 3.0], grassTop);
  // Inspection gravel crown path along the crest
  y.box([0, 2.18, 0], [9.8, 0.1, 1.5], path);

  // Riprap boulder accents along the water-facing slope (+Z)
  for (let i = -3; i <= 3; i += 1) {
    const x = i * 1.35 + (i % 2) * 0.22;
    const h = 0.42 + ((i * 7) & 3) * 0.12;
    y.box([x, 0.55 + h * 0.3, 2.75], [0.95, h, 0.85], i % 2 === 0 ? stone : stoneDark);
  }

  // Sandbag reinforcement cluster on crest edge
  for (let i = -2; i <= 2; i += 1) {
    y.box([i * 1.1, 2.26, 0.92], [0.85, 0.22, 0.42], sand);
    if (Math.abs(i) <= 1) {
      y.box([i * 1.1 + 0.3, 2.46, 0.92], [0.82, 0.2, 0.4], sand);
    }
  }

  // Wooden flood-level gauge posts at both ends with red/white markings
  for (const sx of [-3.9, 3.9]) {
    y.box([sx, 1.65, 2.15], [0.22, 2.2, 0.22], wood);
    y.box([sx, 2.45, 2.15], [0.25, 0.28, 0.25], red);
    y.box([sx, 2.15, 2.15], [0.25, 0.24, 0.25], HUE.cream);
  }

  return y.done();
}

/** Blitzableiter: sleek steel & copper lightning protection mast on concrete plinth. */
export function buildLightningRodGeometry(): THREE.BufferGeometry {
  const y = new Yard();
  const concrete = 0x9aa2a8;
  const concreteDark = 0x767f86;
  const steel = 0x5c6873;
  const steelLight = 0x8694a0;
  const copper = 0xd97b3e;
  const copperBright = 0xf2a359;
  const ceramic = 0xe8eff5;
  const yellow = 0xf2be38;

  // Octagonal/stepped concrete foundation pad
  y.cyl([0, 0.22, 0], 1.75, 0.44, concreteDark, [0, 0, 0], 8);
  y.cyl([0, 0.54, 0], 1.25, 0.32, concrete, [0, 0, 0], 8);

  // Caution bollards around the base
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    y.cyl([Math.cos(a) * 1.4, 0.72, Math.sin(a) * 1.4], 0.1, 0.65, yellow, [0, 0, 0], 6);
  }

  // Tapered main steel mast
  y.cyl([0, 2.3, 0], 0.34, 3.3, steel, [0, 0, 0], 8);
  y.cyl([0, 4.9, 0], 0.22, 2.4, steelLight, [0, 0, 0], 8);
  y.cyl([0, 6.7, 0], 0.12, 1.5, copper, [0, 0, 0], 8);

  // Ceramic insulator rings
  y.cyl([0, 3.85, 0], 0.42, 0.18, ceramic, [0, 0, 0], 8);
  y.cyl([0, 5.85, 0], 0.32, 0.16, ceramic, [0, 0, 0], 8);

  // Copper grounding strap running down the side into earth rod
  y.box([0.36, 3.4, 0], [0.09, 5.8, 0.09], copper);
  y.box([0.75, 0.42, 0], [0.85, 0.1, 0.1], copper);
  y.cyl([1.15, 0.25, 0], 0.14, 0.5, copperDark(copper), [0, 0, 0], 6);

  // Top copper capture crown & finial needle (y up to 8.2)
  y.cyl([0, 7.65, 0], 0.06, 1.1, copperBright, [0, 0, 0], 6);
  y.cyl([0, 7.15, 0], 0.36, 0.12, copperBright, [0, 0, 0], 8);
  // 4 angled lightning-catcher prongs
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    y.bar([0, 7.15, 0], [Math.cos(a) * 0.65, 7.75, Math.sin(a) * 0.65], 0.055, copperBright, 5);
  }

  return y.done();
}

function copperDark(hex: number): number {
  return (hex & 0xfefefe) >> 1;
}
