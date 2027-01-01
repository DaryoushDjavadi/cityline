/**
 * Stylized Modellbau 3D parts for Hunting Stand ("Hochsitz") and Butcher ("Metzgerei").
 * Pure Part[] builders matching tackleShopParts.ts / skiParts.ts.
 */
import { box, type Part } from "./models.ts";

const timber = 0x8b623b;
const timberDark = 0x624328;
const plank = 0xa87c4f;
const roofGreen = 0x3b6944;
const camoDark = 0x4b5c3c;
const stone = 0x8f8a82;
const cream = 0xf4ead6;
const awningRed = 0xc9422b;
const awningWhite = 0xfaf6ee;
const roofTile = 0xa44b36;
const windowGlass = 0x89bfd0;
const goldSign = 0xe8b23b;

/** Hochsitz: 4 sturdy wooden stilts, ladder rungs, elevated timber cabin at y=4.6m, pitched green roof. */
export function huntingStandParts(): Part[] {
  const parts: Part[] = [
    // Subtle ground base pad
    box(0, -0.35, 0, 3.8, 0.8, 3.8, stone),
    // 4 tall corner posts
    box(-1.35, 2.35, -1.35, 0.28, 4.9, 0.28, timberDark),
    box(1.35, 2.35, -1.35, 0.28, 4.9, 0.28, timberDark),
    box(-1.35, 2.35, 1.35, 0.28, 4.9, 0.28, timberDark),
    box(1.35, 2.35, 1.35, 0.28, 4.9, 0.28, timberDark),
    // Cross-braces
    box(0, 1.5, -1.35, 2.7, 0.18, 0.16, timber),
    box(0, 3.1, -1.35, 2.7, 0.18, 0.16, timber),
    box(-1.35, 2.2, 0, 0.16, 0.18, 2.7, timber),
    box(1.35, 2.2, 0, 0.16, 0.18, 2.7, timber),
    // Front ladder rails + rungs (z = +1.48)
    box(-0.36, 2.3, 1.5, 0.12, 4.6, 0.12, plank),
    box(0.36, 2.3, 1.5, 0.12, 4.6, 0.12, plank),
    // Platform deck at y = 4.65
    box(0, 4.65, 0, 3.4, 0.26, 3.4, plank),
    // Waist-high lookout walls (open window band above)
    box(0, 5.3, -1.52, 3.2, 1.15, 0.2, timber),
    box(0, 5.3, 1.52, 3.2, 1.15, 0.2, timber),
    box(-1.52, 5.3, 0, 0.2, 1.15, 3.0, timber),
    box(1.52, 5.3, 0, 0.2, 1.15, 3.0, timber),
    // Camo rail trim
    box(0, 5.92, -1.55, 3.3, 0.14, 0.26, camoDark),
    box(0, 5.92, 1.55, 3.3, 0.14, 0.26, camoDark),
    // Upper corner pillars supporting roof
    box(-1.42, 6.4, -1.42, 0.2, 1.1, 0.2, timberDark),
    box(1.42, 6.4, -1.42, 0.2, 1.1, 0.2, timberDark),
    box(-1.42, 6.4, 1.42, 0.2, 1.1, 0.2, timberDark),
    box(1.42, 6.4, 1.42, 0.2, 1.1, 0.2, timberDark),
    // Sloped cabin roof
    box(0, 7.05, 0, 3.9, 0.28, 3.9, roofGreen),
    box(0, 7.3, 0, 3.1, 0.24, 3.1, roofGreen),
  ];
  for (let i = 0; i < 8; i += 1) {
    parts.push(box(0, 0.55 + i * 0.52, 1.55, 0.72, 0.1, 0.1, timber));
  }
  return parts;
}

/** Metzgerei: warm Modellbau timber-and-cream butcher shop with striped awning & sign. */
export function butcherParts(): Part[] {
  const parts: Part[] = [
    // Stone base
    box(0, -0.45, 0, 9.0, 1.3, 8.6, stone),
    // Main warm cream building body
    box(0, 1.9, -0.2, 7.8, 3.6, 6.8, cream),
    // Half-timbered brown framing beams
    box(-3.88, 1.9, -0.2, 0.22, 3.6, 7.0, timberDark),
    box(3.88, 1.9, -0.2, 0.22, 3.6, 7.0, timberDark),
    box(0, 3.62, 3.22, 7.9, 0.24, 0.2, timberDark),
    // Large shopfront display window + wooden door
    box(-1.4, 1.65, 3.24, 3.3, 1.6, 0.16, windowGlass),
    box(2.05, 1.4, 3.24, 1.4, 2.3, 0.18, timber),
    // Red-white striped awning across shopfront
    box(-2.4, 2.85, 3.75, 1.4, 0.22, 1.1, awningRed),
    box(-1.0, 2.85, 3.75, 1.4, 0.22, 1.1, awningWhite),
    box(0.4, 2.85, 3.75, 1.4, 0.22, 1.1, awningRed),
    box(1.8, 2.85, 3.75, 1.4, 0.22, 1.1, awningWhite),
    box(3.0, 2.85, 3.75, 1.0, 0.22, 1.1, awningRed),
    // Hanging golden game/butcher sign
    box(0, 3.95, 3.55, 3.2, 0.62, 0.18, goldSign),
    box(0, 3.95, 3.45, 3.4, 0.72, 0.12, timberDark),
    // Stepped terracotta roof + chimney
    box(0, 4.1, -0.2, 8.6, 0.55, 7.6, roofTile),
    box(0, 4.7, -0.2, 7.2, 0.65, 6.0, roofTile),
    box(0, 5.2, -0.2, 5.4, 0.5, 4.2, roofTile),
    box(2.4, 5.45, -1.6, 0.85, 1.3, 0.85, stone),
  ];
  return parts;
}
