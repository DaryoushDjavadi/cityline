/**
 * Low-poly models for the Tierpark level: stands, benches, bins, toilets, trees, flower beds and the
 * entrance gate. One tile is 2 × 2 world units; every model faces +z (toward its path).
 */
import * as THREE from "three";
import type { ParkObject } from "../../../shared/src/index.ts";
import { ballPart as ball, box, buildTreeModels, compose as merge, cylPart as cyl, pitch, type Part } from "./models.ts";
import { parkStyle, STYLE } from "./modelStyle.ts";

const compose = (parts: Part[]): THREE.BufferGeometry => merge(parkStyle(parts));

const WOOD = 0x8a5a34;
const WOOD_LIGHT = 0xb07c4c;
const CREAM = 0xf4ead2;

/** Striped awning along x at height y, front edge at z. */
function awning(width: number, y: number, z: number, a: number, b: number, depth = 0.7): Part[] {
  const parts: Part[] = [];
  const n = 6;
  for (let i = 0; i < n; i += 1) {
    parts.push(box(-width / 2 + (i + 0.5) * (width / n), y, z, width / n + 0.005, 0.07, depth, i % 2 ? b : a, { rx: 0.32 }));
  }
  // scalloped edge
  for (let i = 0; i < n; i += 1) parts.push(ball(-width / 2 + (i + 0.5) * (width / n), y - 0.16, z + depth / 2 - 0.02, width / n / 2.1, i % 2 ? b : a, 0.1));
  return parts;
}

/** 0.151: Burger & Pommes Imbiss — giant 3D stylized burger roof topper, red/cream scalloped awning, menu board & warm counter lamps. */
function foodStand(): Part[] {
  const forest = 0x26543e;
  const brass = 0xe2b15a;
  return [
    // Flagstone terrace plinth
    box(0, 0.08, 0.05, 1.96, 0.16, 1.84, 0xcabfa8),
    // Warm timber & terracotta kiosk body
    box(0, 0.68, -0.18, 1.66, 1.08, 1.18, 0xe8a43e),
    box(0, 0.34, -0.18, 1.7, 0.38, 1.22, 0x8a5430),
    // Dark interior counter alcove
    box(0, 1.56, -0.18, 1.46, 0.72, 1.06, 0x3a2a20),
    // Corner timber posts & brass collar trim
    box(-0.74, 1.62, 0.36, 0.1, 1.14, 0.1, WOOD),
    box(0.74, 1.62, 0.36, 0.1, 1.14, 0.1, WOOD),
    box(-0.74, 1.62, -0.7, 0.1, 1.14, 0.1, WOOD),
    box(0.74, 1.62, -0.7, 0.1, 1.14, 0.1, WOOD),
    // Serving counter ledge with trays, fries & ketchup bottle
    box(0, 1.16, 0.44, 1.76, 0.1, 0.44, CREAM),
    box(-0.48, 1.28, 0.48, 0.16, 0.18, 0.14, 0xd94530),
    box(-0.48, 1.4, 0.48, 0.12, 0.09, 0.1, 0xf6d050),
    box(0.06, 1.24, 0.48, 0.34, 0.04, 0.24, 0x3a4248),
    box(0.06, 1.31, 0.48, 0.18, 0.1, 0.18, 0xe2a854),
    box(0.48, 1.28, 0.48, 0.07, 0.18, 0.07, 0xd93a2b),
    box(0.6, 1.27, 0.48, 0.07, 0.16, 0.07, 0xf0c238),
    // Side chalkboard menu board (Parkschild frame)
    box(-0.9, 0.92, 0.56, 0.08, 0.86, 0.56, WOOD, { ry: 0.28 }),
    box(-0.88, 0.95, 0.56, 0.09, 0.68, 0.44, 0x24302a, { ry: 0.28 }),
    box(-0.86, 1.12, 0.56, 0.1, 0.06, 0.32, CREAM, { ry: 0.28 }),
    box(-0.86, 0.96, 0.56, 0.1, 0.04, 0.26, brass, { ry: 0.28 }),
    box(-0.86, 0.82, 0.56, 0.1, 0.04, 0.28, CREAM, { ry: 0.28 }),
    // Roof deck & Parkschild fascia
    box(0, 2.24, -0.16, 1.84, 0.16, 1.42, CREAM),
    box(0, 2.34, -0.16, 1.72, 0.08, 1.3, forest),
    // Red & cream striped scalloped awning
    ...awning(1.88, 2.06, 0.56, 0xd94530, 0xfdf6ea, 0.78),
    // Warm under-awning counter pendant lamps
    ball(-0.46, 1.94, 0.52, 0.075, 0xffe8a6),
    ball(0.46, 1.94, 0.52, 0.075, 0xffe8a6),
    // SIGNATURE 3D ROOF TOPPER: Giant stylized 3D Burger on a brass pedestal!
    cyl(0, 2.46, -0.06, 0.34, 0.16, brass),
    // Bottom bun
    cyl(0, 2.62, -0.06, 0.56, 0.18, 0xe4a852),
    // Juicy burger patty
    cyl(0, 2.78, -0.06, 0.6, 0.18, 0x6b3a22),
    // Melted cheddar cheese slab (angled square overhanging patty)
    box(0, 2.9, -0.06, 0.94, 0.07, 0.94, 0xf7c234, { ry: Math.PI / 4 }),
    // Crisp lettuce ruff & tomato slice
    cyl(0, 2.97, -0.06, 0.62, 0.08, 0x5ca844),
    cyl(0, 3.04, -0.06, 0.52, 0.08, 0xde4432),
    // Domed sesame top bun
    ball(0, 3.16, -0.06, 0.58, 0xe6a64c, 0.36),
    ball(-0.2, 3.44, 0.1, 0.045, CREAM, 0.025),
    ball(0.18, 3.45, 0.08, 0.045, CREAM, 0.025),
    ball(0.0, 3.48, -0.16, 0.045, CREAM, 0.025),
    ball(-0.18, 3.42, -0.18, 0.045, CREAM, 0.025),
    ball(0.22, 3.41, -0.14, 0.045, CREAM, 0.025),
  ];
}

/** 0.151: Eis- & Getränke-Pavillon — turquoise/cream striped roof, wrap counter, giant 3D ice cream cone & drink cup with straw. */
function drinkStand(): Part[] {
  const teal = 0x2f8fb8;
  const aqua = 0x5ac4d8;
  const brass = 0xe2b15a;
  return [
    // Octagonal stone base pad
    cyl(0, 0.08, 0, 1.0, 0.16, 0xcabfa8),
    // Coastal-blue kiosk drum with cream vertical wainscoting band
    cyl(0, 0.64, -0.08, 0.78, 1.02, teal),
    cyl(0, 0.34, -0.08, 0.81, 0.34, CREAM),
    // Wrap-around serving counter with colourful cups & juice dispenser
    box(0, 1.16, 0.42, 1.56, 0.1, 0.46, CREAM),
    cyl(-0.42, 1.32, 0.44, 0.11, 0.24, 0xf2943c),
    cyl(-0.42, 1.46, 0.44, 0.12, 0.04, CREAM),
    cyl(0.02, 1.29, 0.46, 0.08, 0.18, 0x6cc070),
    cyl(0.22, 1.29, 0.46, 0.08, 0.18, 0xf6a0c0),
    cyl(0.46, 1.31, 0.44, 0.09, 0.22, aqua),
    // Support posts + menu sign
    cyl(-0.62, 1.66, 0.28, 0.055, 1.04, CREAM),
    cyl(0.62, 1.66, 0.28, 0.055, 1.04, CREAM),
    cyl(0, 1.66, -0.68, 0.06, 1.04, CREAM),
    box(0.84, 0.9, 0.46, 0.08, 0.8, 0.5, WOOD, { ry: -0.3 }),
    box(0.82, 0.92, 0.46, 0.09, 0.62, 0.38, 0x1e3848, { ry: -0.3 }),
    box(0.8, 1.05, 0.46, 0.1, 0.05, 0.26, aqua, { ry: -0.3 }),
    box(0.8, 0.88, 0.46, 0.1, 0.05, 0.28, CREAM, { ry: -0.3 }),
    // Striped parasol pavilion roof + scalloped turquoise fringe
    { shape: "cone", x: 0, y: 2.48, z: -0.06, sx: 1.18, sy: 0.58, sz: 1.18, color: 0xfdf6ea },
    { shape: "cone", x: 0, y: 2.5, z: -0.06, sx: 1.1, sy: 0.54, sz: 1.1, color: aqua, ry: Math.PI / 6 },
    cyl(0, 2.18, -0.06, 1.16, 0.1, teal),
    // Warm under-eave counter lamps
    ball(-0.42, 2.06, 0.46, 0.075, 0xffe8a6),
    ball(0.42, 2.06, 0.46, 0.075, 0xffe8a6),
    // SIGNATURE 3D ROOF TOPPER: Giant stylized Ice Cream Cone + Striped Drink Cup with Red Straw!
    // Giant waffle cone & twin scoops
    { shape: "cone", x: -0.22, y: 2.94, z: 0.04, sx: 0.26, sy: 0.66, sz: 0.26, color: 0xd99e4c, rx: Math.PI, rz: 0.14 },
    ball(-0.28, 3.36, 0.04, 0.32, 0xf696ba),
    ball(-0.14, 3.6, 0.08, 0.23, 0xfdf3df),
    ball(-0.12, 3.82, 0.09, 0.075, 0xd93a2b),
    // Giant cup with lid & bent red straw beside it
    cyl(0.32, 3.06, -0.08, 0.22, 0.54, 0xf8f3e8, { rz: -0.1 }),
    cyl(0.32, 3.06, -0.08, 0.23, 0.14, aqua, { rz: -0.1 }),
    cyl(0.36, 3.36, -0.08, 0.25, 0.07, brass, { rz: -0.1 }),
    cyl(0.44, 3.62, -0.08, 0.032, 0.48, 0xe24a32, { rz: -0.28 }),
  ];
}

/** 0.151: Parkschild Souvenir-Boutique — giant 3D wrapped gift box on roof, striped awning, plush display & balloons. */
function souvenirShop(): Part[] {
  const forest = 0x26543e;
  const roofGreen = 0x3b7a44;
  const brass = 0xe2b15a;
  return [
    // Flagstone terrace plinth
    box(0, 0.08, 0.05, 1.98, 0.16, 1.92, 0xcabfa8),
    // Timber-framed cream boutique walls
    box(0, 0.9, -0.22, 1.72, 1.48, 1.32, 0xf4e4c8),
    // Corner timber half-timbering posts
    box(-0.84, 0.9, 0.42, 0.1, 1.48, 0.1, WOOD),
    box(0.84, 0.9, 0.42, 0.1, 1.48, 0.1, WOOD),
    box(-0.84, 0.9, -0.86, 0.1, 1.48, 0.1, WOOD),
    box(0.84, 0.9, -0.86, 0.1, 1.48, 0.1, WOOD),
    // Warm wooden shop door + glowing display windows
    box(0, 0.78, 0.45, 0.52, 1.06, 0.06, 0x6f4324),
    ball(0.16, 0.76, 0.49, 0.035, brass),
    box(-0.56, 1.04, 0.45, 0.44, 0.56, 0.06, 0x9ad4ee),
    box(0.56, 1.04, 0.45, 0.44, 0.56, 0.06, 0x9ad4ee),
    // Green & gold striped boutique awning over the front
    ...awning(1.82, 1.66, 0.64, forest, brass, 0.56),
    // Pitched Parkschild roof
    ...pitch(roofGreen, { x: 0, z: -0.22, width: 1.98, half: 0.68, wallTop: 1.66, eave: 0.18, angle: 0.56 }),
    // Outdoor wooden plush toy display counter
    box(0, 0.36, 0.74, 1.44, 0.38, 0.38, WOOD_LIGHT),
    ball(-0.46, 0.68, 0.74, 0.16, 0xd99e4c),
    ball(-0.46, 0.88, 0.74, 0.11, 0xd99e4c),
    ball(-0.04, 0.66, 0.75, 0.15, 0x2a2e36),
    ball(-0.04, 0.66, 0.85, 0.09, 0xf2efe8),
    ball(0.4, 0.68, 0.74, 0.16, 0xc85830),
    ball(0.4, 0.88, 0.74, 0.11, 0xc85830),
    // Festive balloon cluster
    cyl(0.86, 1.48, 0.64, 0.014, 1.56, 0xf6f0e4),
    ball(0.86, 2.3, 0.64, 0.2, 0xe24a32, 0.24),
    ball(1.02, 2.12, 0.54, 0.17, 0xf0b43c, 0.21),
    ball(0.74, 2.14, 0.5, 0.16, 0x5aa6d8, 0.19),
    // SIGNATURE 3D ROOF TOPPER: Giant stylized 3D Wrapped Gift Box with Ribbon & Bow!
    box(0, 2.58, -0.18, 0.78, 0.68, 0.78, CREAM),
    box(0, 2.96, -0.18, 0.86, 0.14, 0.86, 0xfdf6ea),
    // Crossed ribbon bands
    box(0, 2.6, -0.18, 0.82, 0.72, 0.16, 0xd94530),
    box(0, 2.6, -0.18, 0.16, 0.72, 0.82, 0xd94530),
    box(0, 2.97, -0.18, 0.9, 0.16, 0.16, 0xd94530),
    box(0, 2.97, -0.18, 0.16, 0.16, 0.9, 0xd94530),
    // Sculpted ribbon bow loops on top
    ball(-0.18, 3.16, -0.18, 0.16, 0xe85a44, 0.12),
    ball(0.18, 3.16, -0.18, 0.16, 0xe85a44, 0.12),
    ball(0, 3.14, -0.18, 0.1, brass, 0.1),
  ];
}

function bench(): Part[] {
  const iron = 0x283630;
  return [
    // Flagstone plinth under bench
    box(0, 0.04, 0.22, 1.76, 0.08, 0.72, 0xcabfa8),
    // Slatted warm timber seat (3 planks)
    box(0, 0.44, 0.14, 1.56, 0.055, 0.13, WOOD_LIGHT),
    box(0, 0.44, 0.29, 1.56, 0.055, 0.13, 0xc08a56),
    box(0, 0.44, 0.44, 1.56, 0.055, 0.12, WOOD_LIGHT),
    // Slatted backrest (2 planks, gently reclined)
    box(0, 0.68, 0.02, 1.56, 0.11, 0.05, WOOD_LIGHT, { rx: -0.18 }),
    box(0, 0.84, -0.01, 1.56, 0.11, 0.05, 0xc08a56, { rx: -0.18 }),
    // Ornate forest-iron side frames, legs & curved armrests
    box(-0.66, 0.24, 0.27, 0.07, 0.4, 0.44, iron),
    box(0.66, 0.24, 0.27, 0.07, 0.4, 0.44, iron),
    box(-0.66, 0.62, 0.04, 0.06, 0.56, 0.07, iron, { rx: -0.16 }),
    box(0.66, 0.62, 0.04, 0.06, 0.56, 0.07, iron, { rx: -0.16 }),
    box(-0.66, 0.61, 0.28, 0.07, 0.06, 0.44, iron),
    box(0.66, 0.61, 0.28, 0.07, 0.06, 0.44, iron),
    box(-0.66, 0.52, 0.46, 0.06, 0.2, 0.06, iron),
    box(0.66, 0.52, 0.46, 0.06, 0.2, 0.06, iron),
    // Flowering park shrub behind
    ball(-0.5, 0.34, -0.52, 0.42, 0x5c9646, 0.35),
    ball(0.42, 0.32, -0.56, 0.38, 0x6ba850, 0.32),
    ball(-0.35, 0.56, -0.42, 0.11, 0xf2c85b, 0.1),
    ball(0.32, 0.52, -0.45, 0.1, 0xe87b68, 0.1),
  ];
}

function bin(): Part[] {
  return [
    // Stone base pad
    box(0, 0.04, 0.2, 0.72, 0.08, 0.72, 0xcabfa8),
    // Pedestal foot
    cyl(0, 0.14, 0.2, 0.24, 0.14, 0x263830),
    // Forest-green slatted Parkschild bin body
    cyl(0, 0.46, 0.2, 0.27, 0.56, 0x2a5c44),
    // Ochre brass band & cream crest plaque
    cyl(0, 0.66, 0.2, 0.285, 0.06, 0xe2b15a),
    box(0, 0.46, 0.47, 0.18, 0.18, 0.03, CREAM),
    // Dark disposal opening collar
    cyl(0, 0.8, 0.2, 0.22, 0.16, 0x1e2b26),
    // Domed Parkschild rain hood with finial
    { shape: "cone", x: 0, y: 0.96, z: 0.2, sx: 0.33, sy: 0.2, sz: 0.33, color: 0x214936 },
    ball(0, 1.07, 0.2, 0.055, 0xe2b15a, 0.055),
    // Small greenery tuft beside
    ball(0.55, 0.26, -0.28, 0.3, 0x6aa850, 0.25),
    ball(0.45, 0.42, -0.24, 0.09, 0xf4d06f, 0.09),
  ];
}

/** 0.151: Parkschild WC-Pavillon — slate-blue pitched roof with cupola vent, blue/coral doors, crest plaques & planters. */
function toilet(): Part[] {
  const brass = 0xe2b15a;
  return [
    box(0, 0.08, 0.04, 1.98, 0.16, 1.88, 0xcabfa8),
    box(0, 0.88, -0.16, 1.78, 1.46, 1.38, 0xf0ece2),
    box(0, 0.34, -0.16, 1.82, 0.38, 1.42, 0xbab1a0),
    // Dual doors (blue & coral) with brass handles & crisp circular crest signs
    box(-0.44, 0.78, 0.54, 0.52, 1.12, 0.06, 0x3b72ba),
    box(0.44, 0.78, 0.54, 0.52, 1.12, 0.06, 0xc85072),
    ball(-0.26, 0.76, 0.58, 0.032, brass),
    ball(0.26, 0.76, 0.58, 0.032, brass),
    box(-0.44, 1.46, 0.55, 0.3, 0.24, 0.04, 0x3b72ba),
    ball(-0.44, 1.46, 0.58, 0.08, 0xffffff),
    box(0.44, 1.46, 0.55, 0.3, 0.24, 0.04, 0xc85072),
    ball(0.44, 1.46, 0.58, 0.08, 0xffffff),
    // Slate-blue pitched roof + central ventilation cupola & brass finial
    ...pitch(0x4b6276, { x: 0, z: -0.16, width: 2.02, half: 0.72, wallTop: 1.62, eave: 0.18, angle: 0.48 }),
    box(0, 2.26, -0.16, 0.52, 0.36, 0.52, CREAM),
    { shape: "cone", x: 0, y: 2.6, z: -0.16, sx: 0.42, sy: 0.34, sz: 0.42, color: 0x3c5264 },
    ball(0, 2.8, -0.16, 0.06, brass),
    // Porch awning & warm porch sconce
    box(0, 1.64, 0.68, 1.72, 0.08, 0.4, 0x4b6276, { rx: 0.22 }),
    ball(0, 1.54, 0.66, 0.075, 0xffe8a6),
    // Planter boxes flanking the entrance
    box(-0.82, 0.28, 0.7, 0.32, 0.26, 0.32, WOOD),
    ball(-0.82, 0.52, 0.7, 0.22, 0x5c9646, 0.18),
    box(0.82, 0.28, 0.7, 0.32, 0.26, 0.32, WOOD),
    ball(0.82, 0.52, 0.7, 0.22, 0x5c9646, 0.18),
  ];
}

function flowers(): Part[] {
  const parts: Part[] = [
    box(0, 0.1, 0, 1.6, 0.2, 1.6, 0x7a5a3c),
    box(0, 0.06, 0, 1.75, 0.12, 1.75, 0xb8aa94),
    // 0.181: low sandstone edging with timber corner posts and a trimmed hedge ribbon inside.
    box(0, 0.17, -0.86, 1.84, 0.14, 0.1, 0xd8ccb4),
    box(0, 0.17, 0.86, 1.84, 0.14, 0.1, 0xd8ccb4),
    box(-0.86, 0.17, 0, 0.1, 0.14, 1.84, 0xd8ccb4),
    box(0.86, 0.17, 0, 0.1, 0.14, 1.84, 0xd8ccb4),
    box(-0.86, 0.2, -0.86, 0.14, 0.26, 0.14, WOOD),
    box(0.86, 0.2, -0.86, 0.14, 0.26, 0.14, WOOD),
    box(-0.86, 0.2, 0.86, 0.14, 0.26, 0.14, WOOD),
    box(0.86, 0.2, 0.86, 0.14, 0.26, 0.14, WOOD),
    ball(-0.62, 0.24, -0.62, 0.16, 0x4f8a40, 0.12),
    ball(0.62, 0.24, 0.62, 0.16, 0x5a9446, 0.12),
    ball(0.62, 0.24, -0.62, 0.15, 0x4a8240, 0.12),
    ball(-0.62, 0.24, 0.62, 0.15, 0x569148, 0.12),
  ];
  const tones = [0xf4d04a, 0xf28aa8, 0xffffff, 0xb59ae4, 0xe24a32, 0xf2a03c];
  for (let i = 0; i < 16; i += 1) {
    const x = -0.6 + (i % 4) * 0.4 + ((i * 7) % 3) * 0.04;
    const z = -0.6 + Math.floor(i / 4) * 0.4 + ((i * 5) % 3) * 0.04;
    parts.push(cyl(x, 0.3, z, 0.02, 0.2, 0x4f8e3c), ball(x, 0.42, z, 0.12, tones[i % tones.length], 0.08));
  }
  return parts;
}

/**
 * Entrance gate on the park edge: two towers with pointed roofs, a scalloped arch with a star between
 * them, bunting and turnstiles. The path runs along z, the arch spans the neighbouring verges.
 */
function gate(): Part[] {
  const parts: Part[] = [box(0, 0.05, 0, 2.0, 0.1, 2.0, STYLE.stone)];
  for (const s of [-1, 1]) {
    const x = s * 1.42;
    parts.push(
      box(x, 0.16, 0, 1.08, 0.32, 1.08, 0xcabfa8),
      box(x, 1.5, 0, 0.86, 2.4, 0.86, STYLE.cream),
      box(x, 0.62, 0, 0.92, 0.6, 0.92, STYLE.brick),
      box(x, 0.95, 0, 0.98, 0.07, 0.98, 0xfdf6ea),
      box(x, 2.62, 0, 1.0, 0.1, 1.0, 0xfdf6ea),
      box(x, 2.98, 0, 0.8, 0.62, 0.8, STYLE.teal),
      box(x, 3.32, 0, 1.0, 0.1, 1.0, 0xfdf6ea),
      // pointed roof in two rings of tiles, gold ball, pennant
      { shape: "cone", x, y: 3.72, z: 0, sx: 0.78, sy: 0.72, sz: 0.78, color: STYLE.brick, ry: Math.PI / 6 },
      { shape: "cone", x, y: 4.22, z: 0, sx: 0.44, sy: 0.9, sz: 0.44, color: STYLE.tile, ry: Math.PI / 6 },
      cyl(x, 4.86, 0, 0.025, 0.6, WOOD),
      ball(x, 4.68, 0, 0.09, STYLE.yellow),
    );
    for (const f of [-1, 1]) {
      // round-topped window with a flower box, stripes on the lantern room
      parts.push(
        box(x, 1.78, f * 0.44, 0.42, 0.62, 0.05, 0xfdf6ea),
        box(x, 1.78, f * 0.47, 0.3, 0.5, 0.04, STYLE.lamp),
        box(x, 1.78, f * 0.495, 0.035, 0.5, 0.02, 0xfdf6ea),
        box(x, 1.4, f * 0.53, 0.5, 0.13, 0.16, WOOD),
        ball(x - 0.13, 1.5, f * 0.54, 0.15, 0x5c9646, 0.1),
        ball(x + 0.13, 1.5, f * 0.54, 0.15, 0x6ba850, 0.1),
        ball(x - 0.12, 1.59, f * 0.6, 0.055, 0xe85a44),
        ball(x + 0.02, 1.6, f * 0.6, 0.055, STYLE.yellow),
        ball(x + 0.15, 1.58, f * 0.6, 0.055, 0xf28aa8),
      );
      for (const c of [-0.26, 0, 0.26]) parts.push(box(x + c, 2.98, f * 0.41, 0.13, 0.56, 0.03, 0xfdf6ea));
      // lamp on the inner side
      parts.push(box(x - s * 0.52, 2.2, f * 0.34, 0.16, 0.05, 0.05, STYLE.plum), box(x - s * 0.6, 2.05, f * 0.34, 0.14, 0.2, 0.14, STYLE.lamp), box(x - s * 0.6, 2.18, f * 0.34, 0.18, 0.05, 0.18, STYLE.plum));
    }
    // turnstile post with three arms
    parts.push(cyl(s * 0.66, 0.42, 0.1, 0.07, 0.72, STYLE.plum), ball(s * 0.66, 0.82, 0.1, 0.09, STYLE.yellow));
    for (const a of [0, 2.1, 4.2]) parts.push(box(s * (0.5), 0.56 + Math.sin(a) * 0.12, 0.1 + Math.cos(a) * 0.12, 0.34, 0.04, 0.04, STYLE.stone));
  }
  // arch: segments along a half circle, striped, with bulbs on both faces
  const n = 9;
  for (let i = 0; i < n; i += 1) {
    const a = Math.PI * ((i + 0.5) / n);
    const x = -Math.cos(a) * 1.06;
    const y = 2.62 + Math.sin(a) * 0.98;
    parts.push(box(x, y, 0, 0.42, 0.36, 0.5, i % 2 ? 0xfdf6ea : STYLE.brick, { rz: Math.PI / 2 - a }));
    for (const f of [-1, 1]) parts.push(ball(-Math.cos(a) * 1.08, 2.62 + Math.sin(a) * 1.0, f * 0.27, 0.06, STYLE.lamp));
  }
  // round shield with a ferris wheel star on top of the arch, readable from both sides
  parts.push(cyl(0, 3.98, 0, 0.52, 0.3, STYLE.yellow, { rx: Math.PI / 2 }), cyl(0, 3.98, 0, 0.44, 0.36, STYLE.teal, { rx: Math.PI / 2 }), cyl(0, 3.98, 0, 0.13, 0.44, STYLE.yellow, { rx: Math.PI / 2 }));
  for (let i = 0; i < 4; i += 1) parts.push(box(0, 3.98, 0, 0.8, 0.055, 0.4, 0xfdf6ea, { rz: (i / 4) * Math.PI }));
  for (let i = 0; i < 8; i += 1) parts.push(box(Math.cos((i / 8) * Math.PI * 2) * 0.38, 3.98 + Math.sin((i / 8) * Math.PI * 2) * 0.38, 0, 0.1, 0.1, 0.42, i % 2 ? STYLE.yellow : STYLE.brick));
  return parts;
}

/** Notice board (Feedback-Tafel) beside the gate: wooden frame and roof, notes pinned on it, concept-art style. Faces +z. */
export function noticeBoardGeometry(): THREE.BufferGeometry {
  let geometry = cache.get("notice");
  if (!geometry) {
    const notes: [number, number, number, number, number, number][] = [
      // x, y, width, height, tilt, colour
      [-0.5, 1.5, 0.34, 0.4, 0.1, 0xfdf6ea], [-0.08, 1.55, 0.3, 0.34, -0.08, 0xf6d050], [0.36, 1.5, 0.34, 0.42, 0.06, 0xf4a8c0],
      [-0.42, 1.08, 0.3, 0.3, -0.06, 0x9ad0ea], [0.02, 1.06, 0.36, 0.34, 0.1, 0xfdf6ea], [0.46, 1.1, 0.28, 0.3, -0.1, 0xb6e098],
    ];
    const parts: Part[] = [
      box(-0.78, 0.8, -0.05, 0.12, 1.6, 0.12, WOOD),
      box(0.78, 0.8, -0.05, 0.12, 1.6, 0.12, WOOD),
      // frame + board
      box(0, 1.3, -0.04, 1.72, 1.12, 0.1, WOOD),
      box(0, 1.3, 0.02, 1.52, 0.92, 0.06, 0xd8b078),
      // notes pinned on the board with red pins
      ...notes.flatMap(([x, y, w, h, tilt, color]): Part[] => [
        box(x, y, 0.07, w, h, 0.02, color, { rz: tilt }),
        ball(x, y + h / 2 - 0.04, 0.095, 0.035, 0xd6321f),
      ]),
      // little roof and a heart on top (visitors' feedback)
      ...pitch(0x9a4a2a, { x: 0, z: -0.02, width: 2.0, half: 0.4, wallTop: 1.98, eave: 0.12, angle: 0.5 }),
      ...[-1, 1].map((s) => ball(s * 0.11, 2.72, -0.02, 0.15, STYLE.brick)),
      box(0, 2.64, -0.02, 0.21, 0.21, 0.2, STYLE.brick, { rz: Math.PI / 4 }),
      box(0, 0.16, 0.12, 1.2, 0.12, 0.5, 0xcfc4ae),
    ];
    geometry = compose(parts);
    cache.set("notice", geometry);
  }
  return geometry;
}

/** Ticket booth placed next to the gate (outside the park, on the left). */
export function boothGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.85, 0, 1.4, 1.5, 1.2, 0xf2e6cc),
    box(0, 0.95, 0.61, 0.8, 0.5, 0.04, 0x8ec8ea),
    box(0, 0.62, 0.7, 0.9, 0.08, 0.25, WOOD),
    ...pitch(0xc0503a, { x: 0, z: 0, width: 1.7, half: 0.66, wallTop: 1.6, eave: 0.15, angle: 0.55 }),
  ]);
}

const BUILDERS: Record<Exclude<ParkObject, "path" | "tree">, () => Part[]> = {
  food: foodStand,
  drink: drinkStand,
  souvenir: souvenirShop,
  bench,
  bin,
  toilet,
  flowers,
  entrance: gate,
};

const cache = new Map<string, THREE.BufferGeometry>();

export function parkObjectGeometry(kind: Exclude<ParkObject, "path">): THREE.BufferGeometry {
  if (kind === "tree") return parkTree(0);
  let geometry = cache.get(kind);
  if (!geometry) {
    geometry = compose(BUILDERS[kind]());
    cache.set(kind, geometry);
  }
  return geometry;
}

/** The trees of the city (models.ts), so the park grows the same ones. */
let trees: THREE.BufferGeometry[] | null = null;
function parkTree(species: number): THREE.BufferGeometry {
  trees ??= buildTreeModels().map((model) => model.geometry);
  return trees[species]!;
}

/** Trees outside the park fence and on unbuilt meadow: linden, spruce, birch. */
export function outerTreeGeometry(kind: number): THREE.BufferGeometry {
  return parkTree([2, 3, 1][kind] ?? 0);
}

/** 0.158: Parkschild timber flower planter for path junctions, plazas & park gate framing. */
export function planterGeometry(): THREE.BufferGeometry {
  let geometry = cache.get("planter");
  if (!geometry) {
    const forest = 0x26543e;
    const brass = 0xe2b15a;
    geometry = compose([
      // Warm flagstone base plinth
      box(0, 0.04, 0, 0.88, 0.08, 0.88, 0xcabfa8),
      // Forest-green slatted Parkschild planter box
      box(0, 0.28, 0, 0.72, 0.4, 0.72, forest),
      // Timber rim & brass accent band
      box(0, 0.49, 0, 0.8, 0.06, 0.8, WOOD_LIGHT),
      box(0, 0.34, 0, 0.75, 0.045, 0.75, brass),
      // Corner timber posts
      box(-0.35, 0.29, -0.35, 0.08, 0.46, 0.08, WOOD),
      box(0.35, 0.29, -0.35, 0.08, 0.46, 0.08, WOOD),
      box(-0.35, 0.29, 0.35, 0.08, 0.46, 0.08, WOOD),
      box(0.35, 0.29, 0.35, 0.08, 0.46, 0.08, WOOD),
      // Lush multi-tiered foliage mound
      ball(0, 0.64, 0, 0.34, 0x528f40, 0.26),
      ball(-0.18, 0.62, 0.14, 0.22, 0x62a04a, 0.18),
      ball(0.19, 0.61, -0.13, 0.22, 0x4b863a, 0.18),
      // Warm diorama blooms (marigold, coral, cream)
      ball(-0.16, 0.82, 0.12, 0.095, 0xf4c84a, 0.08),
      ball(0.15, 0.84, 0.08, 0.09, 0xe8705c, 0.08),
      ball(0.02, 0.87, -0.14, 0.09, CREAM, 0.08),
      ball(-0.22, 0.74, -0.14, 0.08, 0xf290a8, 0.07),
      ball(0.22, 0.75, 0.18, 0.08, 0xf4c84a, 0.07),
    ]);
    cache.set("planter", geometry);
  }
  return geometry;
}

/** 0.158: RCT3-style Parkschild attraction entrance sign & brass velvet-rope bollards (faces +z). */
export function rideSignPostGeometry(): THREE.BufferGeometry {
  let geometry = cache.get("rideSignPost");
  if (!geometry) {
    const forest = 0x214936;
    const brass = 0xe2b15a;
    const rope = 0xb83834;
    geometry = compose([
      // Stone pad under sign post
      box(0, 0.035, 0, 0.5, 0.07, 0.42, 0xcabfa8),
      // Main forest-green post with brass finial
      cyl(0, 0.76, 0, 0.065, 1.44, forest),
      ball(0, 1.52, 0, 0.09, brass),
      // Parkschild framed attraction sign plaque facing +z
      box(0, 1.18, 0.08, 0.86, 0.42, 0.06, brass),
      box(0, 1.18, 0.09, 0.78, 0.34, 0.06, forest),
      box(0, 1.21, 0.125, 0.62, 0.12, 0.02, CREAM),
      box(0, 1.07, 0.125, 0.42, 0.06, 0.02, brass),
      // Flanking queue rope stanchions
      cyl(-0.62, 0.34, 0.04, 0.045, 0.68, forest),
      ball(-0.62, 0.71, 0.04, 0.065, brass),
      cyl(0.62, 0.34, 0.04, 0.045, 0.68, forest),
      ball(0.62, 0.71, 0.04, 0.065, brass),
      // Gently sagging velvet ropes linking bollards to center post
      box(-0.31, 0.56, 0.04, 0.58, 0.045, 0.045, rope, { rz: 0.06 }),
      box(0.31, 0.56, 0.04, 0.58, 0.045, 0.045, rope, { rz: -0.06 }),
    ]);
    cache.set("rideSignPost", geometry);
  }
  return geometry;
}

/** Hedge + wooden fence segment along x, length 2 (one tile). */
export function borderGeometry(): THREE.BufferGeometry {
  let geometry = cache.get("border");
  if (!geometry) {
    geometry = compose([
      ball(0, 0.45, -0.35, 0.75, 0x4f8a40, 0.55),
      ball(0.8, 0.5, -0.4, 0.6, 0x5a9446, 0.6),
      ball(-0.8, 0.42, -0.3, 0.55, 0x4a8240, 0.5),
      cyl(-1, 0.55, 0.35, 0.08, 1.1, WOOD),
      box(0, 0.75, 0.35, 2.0, 0.1, 0.07, WOOD_LIGHT),
      box(0, 0.4, 0.35, 2.0, 0.1, 0.07, WOOD_LIGHT),
    ]);
    cache.set("border", geometry);
  }
  return geometry;
}

/** 0.166: Lush flowering shrub island for park path corners, entrance flanks and habitat edges. */
export function parkBushGeometry(): THREE.BufferGeometry {
  let geometry = cache.get("parkBush");
  if (!geometry) {
    geometry = compose([
      // Low sandstone mulch ring
      cyl(0, 0.06, 0, 0.58, 0.12, 0xcabfa8),
      // Layered sunlit greenery
      ball(0, 0.34, 0, 0.48, 0x457d3e, 0.38),
      ball(-0.26, 0.28, 0.14, 0.34, 0x569148, 0.26),
      ball(0.24, 0.3, -0.14, 0.36, 0x3d7237, 0.29),
      ball(0.06, 0.48, 0.06, 0.3, 0x67a354, 0.24),
      // Warm Parkschild blossoms
      ball(-0.26, 0.48, 0.26, 0.085, 0xf2b33d),
      ball(0.16, 0.66, 0.2, 0.085, 0xe4624c),
      ball(-0.1, 0.7, -0.04, 0.08, 0xf7eed8),
      ball(0.4, 0.5, -0.1, 0.085, 0xf2b33d),
    ]);
    cache.set("parkBush", geometry);
  }
  return geometry;
}

/** 0.181: Parkschild plaza fountain — round sandstone basin, brass-trimmed centre column & upper bowl. */
export function parkFountainGeometry(): THREE.BufferGeometry {
  let geometry = cache.get("parkFountain");
  if (!geometry) {
    const stone = 0xd6cbb2;
    const stoneDark = 0xb9ad93;
    const brass = 0xe2b15a;
    geometry = compose([
      cyl(0, 0.05, 0, 1.32, 0.1, stoneDark),
      cyl(0, 0.24, 0, 1.18, 0.36, stone),
      cyl(0, 0.43, 0, 1.24, 0.08, 0xe6dcc4),
      // water surface (tinted, sits just below the rim)
      cyl(0, 0.38, 0, 1.08, 0.03, 0x5fb4d8),
      // centre pedestal, brass ring, upper bowl
      cyl(0, 0.62, 0, 0.2, 0.5, stone),
      cyl(0, 0.86, 0, 0.24, 0.06, brass),
      cyl(0, 1.0, 0, 0.52, 0.16, stone),
      cyl(0, 1.09, 0, 0.44, 0.03, 0x6cc0e0),
      cyl(0, 1.26, 0, 0.1, 0.34, stone),
      ball(0, 1.48, 0, 0.12, brass, 0.12),
    ]);
    cache.set("parkFountain", geometry);
  }
  return geometry;
}

/** 0.166: Classic park-green wrought-iron pathside lantern with warm brass cap. */
export function parkLanternGeometry(): THREE.BufferGeometry {
  let geometry = cache.get("parkLantern");
  if (!geometry) {
    const post = STYLE.plum;
    const brass = STYLE.yellow;
    geometry = compose([
      cyl(0, 0.1, 0, 0.15, 0.2, post),
      cyl(0, 1.4, 0, 0.055, 2.55, post),
      cyl(0, 2.72, 0, 0.14, 0.07, brass),
      // 0.181: little wrought-iron scroll brackets and a warmer glass lantern.
      box(0.13, 2.62, 0, 0.2, 0.035, 0.035, post, { rz: 0.5 }),
      box(-0.13, 2.62, 0, 0.2, 0.035, 0.035, post, { rz: -0.5 }),
      box(0, 2.9, 0, 0.24, 0.3, 0.24, 0xffe2a0),
      { shape: "cone", x: 0, y: 3.16, z: 0, sx: 0.27, sy: 0.2, sz: 0.27, color: STYLE.brick },
      ball(0, 3.28, 0, 0.055, brass),
    ]);
    cache.set("parkLantern", geometry);
  }
  return geometry;
}
