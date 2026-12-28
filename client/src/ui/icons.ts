/**
 * Hand-drawn flat icons (inline SVG, RollerCoaster-Tycoon style: dark outline, two-tone fill) for the
 * park: visitor thought bubbles, build bar and animal lists. No emoji, so every platform looks the same.
 */
const OUT = "#3a2a1e";
const svg = (body: string, size = 20): string =>
  `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" stroke="${OUT}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

const face = (fill: string, mouth: string, extra = "", brows = ""): string =>
  `<circle cx="12" cy="12" r="9.2" fill="${fill}"/>${extra}<circle cx="8.6" cy="10" r="1.3" fill="${OUT}" stroke="none"/><circle cx="15.4" cy="10" r="1.3" fill="${OUT}" stroke="none"/>${brows}${mouth}`;

const MOOD: Record<string, string> = {
  happy: face("#ffd84a", `<path d="M7.5 14.2c1.2 3 7.8 3 9 0" fill="none"/>`),
  thrilled: face(
    "#ffc83a",
    `<path d="M7.2 14c0 4.2 9.6 4.2 9.6 0z" fill="#8a2a1a"/>`,
    "",
    `<path d="M6.6 6.8l3-1.2M17.4 6.8l-3-1.2" fill="none"/>`,
  ),
  queasy: face(
    "#9ed05a",
    `<path d="M7.5 16c1.5-2 2.5 1 4.5-1s3 1 4.5-0.5" fill="none"/>`,
    `<path d="M4.5 8.5c1-3 4-4 6-3.7" fill="none" stroke="#5f9c2a"/>`,
  ),
  sad: face("#ffd84a", `<path d="M7.8 16.4c1.2-2.6 7.2-2.6 8.4 0" fill="none"/>`),
  heart: `<path d="M12 21C4 15 2.6 10.6 4.4 7.4 6.2 4.4 10 4.8 12 8c2-3.2 5.8-3.6 7.6-0.6 1.8 3.2 0.4 7.6-7.6 13.6z" fill="#e8365d"/><path d="M7.2 8.2c.6-1 1.8-1.3 2.8-.7" fill="none" stroke="#ff9db5"/>`,
  pricey: `<circle cx="12" cy="12" r="9" fill="#f2c22e"/><circle cx="12" cy="12" r="6" fill="none" stroke="#b8860b"/><path d="M14.6 8.6c-2.4-1.6-5 .2-5 3.4s2.6 5 5 3.4M8.2 11h5M8.2 13h4.4" fill="none" stroke="${OUT}"/><path d="M4 4l16 16" stroke="#d6321f" stroke-width="2.4"/>`,
  think: `<circle cx="12" cy="11" r="8" fill="#fff"/><circle cx="8.6" cy="11.6" r="1.1" fill="${OUT}" stroke="none"/><circle cx="12" cy="11.6" r="1.1" fill="${OUT}" stroke="none"/><circle cx="15.4" cy="11.6" r="1.1" fill="${OUT}" stroke="none"/>`,
  paw: `<ellipse cx="12" cy="16" rx="5" ry="4" fill="#b98557"/><circle cx="6.6" cy="10.4" r="2" fill="#b98557"/><circle cx="10" cy="6.8" r="2" fill="#b98557"/><circle cx="14" cy="6.8" r="2" fill="#b98557"/><circle cx="17.4" cy="10.4" r="2" fill="#b98557"/>`,
};

/** Park tools and tabs. */
const TOOL: Record<string, string> = {
  staff: `<circle cx="12" cy="8" r="3.4" fill="#f0cfa6"/><path d="M4.4 21.6c0-6 3.4-8.6 7.6-8.6s7.6 2.6 7.6 8.6z" fill="#3f9d6a"/><path d="M8.2 6.6c0-2.6 1.6-3.8 3.8-3.8s3.8 1.2 3.8 3.8z" fill="#f0b43c"/>`,
  janitor: `<circle cx="9.4" cy="7.4" r="3" fill="#f0cfa6"/><path d="M3 21c0-5.4 2.8-7.6 6.4-7.6s6.4 2.2 6.4 7.6z" fill="#3f9d6a"/><path d="M6.2 6.2c0-2.4 1.4-3.4 3.2-3.4s3.2 1 3.2 3.4z" fill="#f0b43c"/><path d="M19 8.4v11.6" fill="none" stroke="#8a6a46" stroke-width="1.8"/><path d="M16.4 20h5.2l.8 2.2h-6.8z" fill="#d8b050"/>`,
  "act:artist": `<circle cx="12" cy="8.4" r="3" fill="#f0cfa6"/><path d="M5 21.6c0-5.6 3-8.2 7-8.2s7 2.6 7 8.2z" fill="#9a5ad0"/><path d="M8.2 6.4h7.6L12 2z" fill="#d2503f"/><path d="M19.4 4.4v5" fill="none" stroke="#2c2420" stroke-width="1.6"/><circle cx="18.2" cy="9.6" r="1.6" fill="#2c2420"/>`,
  "act:mascot": `<circle cx="6.2" cy="6.2" r="3" fill="#b07a4a"/><circle cx="17.8" cy="6.2" r="3" fill="#b07a4a"/><circle cx="12" cy="13.2" r="8" fill="#b07a4a"/><ellipse cx="12" cy="15.8" rx="3.6" ry="2.8" fill="#e9cfa6"/><circle cx="8.8" cy="11.2" r="1.1" fill="#2c2420" stroke="none"/><circle cx="15.2" cy="11.2" r="1.1" fill="#2c2420" stroke="none"/><circle cx="12" cy="14.8" r="1.1" fill="#2c2420" stroke="none"/>`,
  path: `<path d="M2 17l8-10h12l-6 10z" fill="#d9c08a"/><path d="M8 14h8M10 11h8" fill="none" stroke="#a88a52"/>`,
  entrance: `<path d="M4 21V8l8-5 8 5v13" fill="#c4713a"/><path d="M9 21v-8h6v8" fill="#3a2a1e"/><path d="M2 9l10-6 10 6" fill="none"/>`,
  food: `<path d="M6 9h12l-1.4 12H7.4z" fill="#e8523a"/><path d="M8 9l.8-5M11 9l.3-5M14 9l-.3-5M16.4 9l-1-5" fill="none" stroke="#f2c22e" stroke-width="2"/><path d="M6.4 9h11.2" fill="none"/>`,
  drink: `<path d="M7 7h10l-1.4 14H8.4z" fill="#58b8e8"/><path d="M12 7l2-5h3" fill="none"/><path d="M7 7h10" fill="none"/><path d="M8 11h8" fill="none" stroke="#d6f0fb"/>`,
  souvenir: `<circle cx="12" cy="8" r="4.4" fill="#b98557"/><circle cx="8" cy="4.8" r="2" fill="#b98557"/><circle cx="16" cy="4.8" r="2" fill="#b98557"/><ellipse cx="12" cy="17" rx="5.6" ry="5" fill="#b98557"/><ellipse cx="12" cy="9" rx="2" ry="1.4" fill="#f0d3b0" stroke="none"/>`,
  toilet: `<rect x="5" y="3" width="14" height="18" rx="2" fill="#6fb2d8"/><circle cx="12" cy="8" r="2" fill="#fff"/><path d="M9.4 21v-8h5.2v8" fill="#fff"/>`,
  bench: `<path d="M3 11h18v3H3z" fill="#b87a3c"/><path d="M4 7h16v3H4z" fill="#d49a58"/><path d="M5 14v6M19 14v6" fill="none"/>`,
  bin: `<path d="M6 7h12l-1.4 14H7.4z" fill="#4f9a5a"/><path d="M4.4 7h15.2M9 4h6" fill="none"/><path d="M10 11v6M14 11v6" fill="none" stroke="#2f6a3a"/>`,
  tree: `<rect x="10.4" y="14" width="3.2" height="8" fill="#8a5a2c"/><circle cx="12" cy="9" r="7" fill="#4fa04a"/><circle cx="9" cy="8" r="2.4" fill="#78c26a" stroke="none"/>`,
  flowers: `<path d="M12 21v-9" fill="none" stroke="#3f8a3a"/><circle cx="12" cy="8" r="2" fill="#f2c22e"/><circle cx="12" cy="4.6" r="2.4" fill="#e8365d"/><circle cx="15.4" cy="8" r="2.4" fill="#e8365d"/><circle cx="8.6" cy="8" r="2.4" fill="#e8365d"/><circle cx="12" cy="11.4" r="2.4" fill="#e8365d"/><circle cx="12" cy="8" r="1.8" fill="#f2c22e" stroke="none"/>`,
  clear: `<path d="M6 8l12 12M18 8L6 20" fill="none" stroke="#d6321f" stroke-width="3"/><path d="M5 5h14" fill="none"/>`,
  select: `<path d="M6 3l12 10-5.4.8 3 6-2.6 1.2-3-6-3.6 4z" fill="#fff"/>`,
  coaster: `<path d="M2 20c2-12 6-16 9-12s3 9 5 9 4-6 6-6" fill="none" stroke="#2e6fd0" stroke-width="2.6"/><path d="M2 20c2-12 6-16 9-12s3 9 5 9 4-6 6-6" fill="none" stroke="#9cc4f2" stroke-width=".8"/><path d="M6 20v-3M11 20v-9M16 20v-3" stroke="#a88a52"/>`,
  pitbike: `<circle cx="6.2" cy="17.2" r="3.4" fill="none" stroke="#1e2228" stroke-width="2.2"/><circle cx="17.8" cy="17.2" r="3.4" fill="none" stroke="#1e2228" stroke-width="2.2"/><path d="M6.2 17.2l4.4-5.4h4.4l2.8 5.4M10.6 11.8L9 8.2h4.2l2.6-2.4M15.8 5.8h2.6" fill="none" stroke="#d94b26" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  rafting: `<path d="M2 18c2-2 4-2 6 0s4 2 6 0 4-2 8 0" fill="none" stroke="#2596be" stroke-width="2.4"/><path d="M3 21c2.5-1.4 4.5-1.4 7 0s4.5 1.4 7 0 2.5-.8 4 0" fill="none" stroke="#7ad6ec" stroke-width="1.6"/><ellipse cx="12" cy="12.5" rx="6.6" ry="3.8" fill="#e87a24" stroke="#2a221b" stroke-width="1.3"/><ellipse cx="12" cy="12.5" rx="3.4" ry="1.8" fill="#2b3744" stroke="none"/><path d="M7 9.5c.8-2 2-3.2 3-3.5M17 9.5c-.8-2-2-3.2-3-3.5" fill="none" stroke="#d8f5ff" stroke-width="1.4"/>`,
  carousel: `<ellipse cx="12" cy="19" rx="8" ry="1.6" fill="#c9a06a"/><path d="M12 18V5" fill="none" stroke="#f2c22e" stroke-width="1.8"/><path d="M4 9c2.4-4 5.2-5.4 8-5.4S17.6 5 20 9" fill="none" stroke="#e24a32" stroke-width="2"/><path d="M5.4 14c.4-2.2 1.2-3.4 2.4-4.2M18.6 14c-.4-2.2-1.2-3.4-2.4-4.2" fill="none" stroke="#2e6fd0"/><circle cx="7.4" cy="15.2" r="1.5" fill="#e8523a"/><circle cx="16.6" cy="15.2" r="1.5" fill="#58b8e8"/>`,
  wheel: `<circle cx="12" cy="11" r="8" fill="none" stroke="#2e6fd0" stroke-width="1.8"/><circle cx="12" cy="11" r="2" fill="#f2c22e"/><path d="M12 3v16M4 11h16M6.4 5.4l11.2 11.2M17.6 5.4L6.4 16.6" fill="none" stroke="#4a6aa0" stroke-width="1.2"/><rect x="9.4" y="17.6" width="5.2" height="3.2" fill="#8a5a34"/><rect x="3.2" y="8.6" width="2.4" height="2.2" fill="#e24a32"/><rect x="18.4" y="8.6" width="2.4" height="2.2" fill="#fdf6ea"/>`,
  bumper: `<ellipse cx="12" cy="14" rx="9" ry="6.2" fill="#3a4a5a"/><ellipse cx="12" cy="14" rx="7.2" ry="4.6" fill="#2a2e36"/><ellipse cx="8.4" cy="14.2" rx="2.4" ry="1.6" fill="#e24a32"/><ellipse cx="15.4" cy="13.4" rx="2.4" ry="1.6" fill="#2e6fd0"/><circle cx="8.4" cy="13.6" r=".7" fill="#f0cfa6" stroke="none"/><circle cx="15.4" cy="12.8" r=".7" fill="#f0cfa6" stroke="none"/>`,
  tower: `<ellipse cx="12" cy="21" rx="6" ry="1.4" fill="#c9a06a"/><path d="M10.6 20.4l.7-11h1.4l.7 11z" fill="#d8d2c2"/><rect x="7.2" y="6.4" width="9.6" height="2.8" rx="1" fill="#e8e2d2"/><path d="M8 6.4L12 2.6l4 3.8z" fill="#e24a32"/><rect x="9.6" y="13.4" width="4.8" height="2.6" rx="1" fill="#8ec8ea"/>`,
  photo: `<rect x="3" y="7" width="18" height="12.4" rx="2.4" fill="#4a5360"/><path d="M8 7l1.4-2.4h5.2L16 7z" fill="#6c7684"/><circle cx="12" cy="13" r="4.2" fill="#c9d8e6"/><circle cx="12" cy="13" r="2.4" fill="#2e6fd0"/><circle cx="18" cy="9.6" r="1" fill="#f2c22e" stroke="none"/>`,
  mechanic: `<circle cx="9.4" cy="7.4" r="3" fill="#f0cfa6"/><path d="M6.2 5.8c0-3 6.4-3 6.4 0z" fill="#f08a2a"/><path d="M3 21c0-5.4 2.8-7.6 6.4-7.6s6.4 2.2 6.4 7.6z" fill="#e8742a"/><path d="M15.6 15.2l5-5M19.4 8.4a2.4 2.4 0 11-3.4 3.4" fill="none" stroke="#8e9aa6" stroke-width="2"/>`,
  show: `<ellipse cx="12" cy="19" rx="9" ry="2.6" fill="#7bbf5a"/><path d="M5.6 15.4c.4-4 3-6.4 6.4-6.4s6 2.4 6.4 6.4z" fill="#c98a52"/><circle cx="12" cy="7.4" r="3.4" fill="#c98a52"/><circle cx="12" cy="8.4" r="1.4" fill="#f0cfa6"/><path d="M19.6 4.4l.8 1.6 1.8.2-1.3 1.2.4 1.8-1.7-.9-1.6.9.3-1.8-1.3-1.2 1.8-.2z" fill="#f2c22e" stroke="none"/>`,
  guest: `<circle cx="12" cy="7.6" r="3.6" fill="#f0cfa6"/><path d="M4.6 21.6c0-6 3.2-8.8 7.4-8.8s7.4 2.8 7.4 8.8z" fill="#58b8e8"/>`,
  wide: `<path d="M2 18l8-12h12l-8 12z" fill="#d9c08a"/><path d="M6 12h14" fill="none" stroke="#a88a52"/><path d="M4 21h16M6.4 19l-2.4 2 2.4 2M17.6 19l2.4 2-2.4 2" fill="none" stroke="#2e6fd0" stroke-width="1.3"/>`,
  ticket: `<path d="M2 7h20v3.4a2 2 0 000 3.2V17H2v-3.4a2 2 0 000-3.2z" fill="#f2c22e"/><path d="M15 7v10" stroke-dasharray="1.6 1.8" fill="none"/><path d="M6 11h6M6 13.4h4" fill="none"/>`,
  queue: `<path d="M3 20V6M21 20V6M3 9h18M3 14h18" fill="none" stroke="#a88a52" stroke-width="1.6"/><circle cx="8" cy="12" r="2" fill="#e8523a"/><circle cx="14" cy="12" r="2" fill="#58b8e8"/>`,
  coin: `<circle cx="12" cy="12" r="9" fill="#f2c22e"/><circle cx="12" cy="12" r="5.8" fill="none" stroke="#b8860b"/><path d="M14.6 8.8c-2.4-1.6-5 .2-5 3.2s2.6 5 5 3.2M8.2 11h5M8.2 13h4.4" fill="none"/>`,
};

type Look = { base: string; belly?: string; ears?: "round" | "point" | "long" | "big" | "none"; ear?: string; stripes?: boolean; spots?: boolean; trunk?: boolean; beak?: string; mane?: string; horns?: boolean; mask?: string };
const SPECIES: Record<string, Look> = {
  lion: { base: "#e8b04a", belly: "#f6d594", ears: "round", mane: "#a8641e" },
  elephant: { base: "#9aa4ae", ears: "big", ear: "#b9c2ca", trunk: true },
  giraffe: { base: "#f0c860", ears: "point", ear: "#d49a3a", spots: true, horns: true, belly: "#fbe3a0" },
  zebra: { base: "#f4f4f0", ears: "point", ear: "#3a2a1e", stripes: true, belly: "#d8d8d2" },
  kangaroo: { base: "#c98a52", ears: "long", ear: "#c98a52", belly: "#ecc89c" },
  bear: { base: "#8a5a2c", ears: "round", belly: "#c99a62" },
  monkey: { base: "#8a5a2c", ears: "round", ear: "#e8b890", belly: "#f0cfa6", mask: "#f0cfa6" },
  redpanda: { base: "#d9602a", ears: "point", ear: "#f6efe4", belly: "#f6efe4", mask: "#f6efe4" },
  wolf: { base: "#8d949c", ears: "point", ear: "#6a7078", belly: "#d4d8dc" },
  seal: { base: "#7d8896", ears: "none", belly: "#c4ccd6" },
  flamingo: { base: "#f08aa8", ears: "none", beak: "#3a2a1e", belly: "#f6b4c6" },
  otter: { base: "#8a5e3a", ears: "round", belly: "#d8b890" },
  penguin: { base: "#3a3f4a", ears: "none", belly: "#f6f6f2", beak: "#f2a22e" },
  polarbear: { base: "#f2f4f6", ears: "round", ear: "#cfd8e0", belly: "#dfe6ec" },
  rabbit: { base: "#e9e3d9", ears: "long", ear: "#f0b8c4", belly: "#fff" },
  goat: { base: "#e8e2d4", ears: "point", ear: "#c8bda4", belly: "#fbf7ee", horns: true },
  alpaca: { base: "#d9b88a", ears: "long", ear: "#d9b88a", belly: "#f3e3c6" },
  tiger: { base: "#e8842c", ears: "round", ear: "#3a2618", belly: "#f8ecd4", stripes: true },
  panda: { base: "#f6f4ee", ears: "round", ear: "#2a262c", mask: "#dcd8d2" },
  hippo: { base: "#8c7a86", ears: "round", belly: "#c49aa0", mask: "#a88c96" },
  rhino: { base: "#8e8e88", ears: "point", horns: true, belly: "#a8a8a2" },
  camel: { base: "#cfa468", ears: "point", ear: "#bc9258", belly: "#e0bc84" },
  arcticfox: { base: "#f2f4f6", ears: "point", ear: "#cfd8e0", belly: "#fff" },
  deer: { base: "#a86c3c", ears: "long", ear: "#a86c3c", belly: "#e8d4ac", horns: true },
  tortoise: { base: "#8a9a54", ears: "none", belly: "#c8b878" },
};

function animal(species: string): string {
  const l = SPECIES[species];
  if (!l) return MOOD.paw;
  let s = "";
  if (l.mane) s += `<circle cx="12" cy="13" r="10" fill="${l.mane}"/>`;
  if (l.ears === "round") s += `<circle cx="5.6" cy="6.2" r="3" fill="${l.ear ?? l.base}"/><circle cx="18.4" cy="6.2" r="3" fill="${l.ear ?? l.base}"/>`;
  if (l.ears === "point") s += `<path d="M4.4 11L5 2.6l6 4.4zM19.6 11L19 2.6l-6 4.4z" fill="${l.ear ?? l.base}"/>`;
  if (l.ears === "long") s += `<ellipse cx="8" cy="5" rx="2.2" ry="5" fill="${l.ear ?? l.base}"/><ellipse cx="16" cy="5" rx="2.2" ry="5" fill="${l.ear ?? l.base}"/>`;
  if (l.ears === "big") s += `<ellipse cx="3.6" cy="11" rx="3.4" ry="5.4" fill="${l.ear ?? l.base}"/><ellipse cx="20.4" cy="11" rx="3.4" ry="5.4" fill="${l.ear ?? l.base}"/>`;
  if (l.horns) s += `<path d="M8 4V1.4M16 4V1.4" stroke-width="1.8" fill="none"/><circle cx="8" cy="1.6" r="1.1" fill="${OUT}" stroke="none"/><circle cx="16" cy="1.6" r="1.1" fill="${OUT}" stroke="none"/>`;
  s += `<ellipse cx="12" cy="13" rx="8.2" ry="8.4" fill="${l.base}"/>`;
  if (l.mask) s += `<ellipse cx="12" cy="15" rx="5.4" ry="4.4" fill="${l.mask}" stroke="none"/>`;
  if (l.stripes) s += `<path d="M7 6.6l2.4 3.4M12 5v4M17 6.6l-2.4 3.4M5 12.6h3M19 12.6h-3" fill="none" stroke-width="1.8"/>`;
  if (l.spots) s += `<circle cx="6.4" cy="12" r="1.4" fill="#a8641e" stroke="none"/><circle cx="17.6" cy="12" r="1.4" fill="#a8641e" stroke="none"/><circle cx="12" cy="6.8" r="1.2" fill="#a8641e" stroke="none"/>`;
  if (l.belly && !l.mask) s += `<ellipse cx="12" cy="16.4" rx="4.4" ry="3.4" fill="${l.belly}" stroke="none"/>`;
  s += `<circle cx="8.8" cy="11" r="1.2" fill="${species === "penguin" || species === "wolf" ? "#fff" : OUT}" stroke="none"/><circle cx="15.2" cy="11" r="1.2" fill="${species === "penguin" || species === "wolf" ? "#fff" : OUT}" stroke="none"/>`;
  if (l.beak) s += `<path d="M9.4 14.4h5.2L12 19.6z" fill="${l.beak}"/>`;
  else if (l.trunk) s += `<path d="M10 14.4c-.2 4 .4 6 2 7.2 1-1 .4-2.4.6-4.4l1.4-2.8z" fill="${l.base}"/>`;
  else s += `<ellipse cx="12" cy="15.6" rx="1.6" ry="1.1" fill="${OUT}" stroke="none"/>`;
  return s;
}

/** Mood bubbles over visitors: happy, thrilled, queasy, sad, heart, pricey, think, paw. */
export const moodIcon = (name: string, size = 20): string => svg(MOOD[name] ?? MOOD.think, size);
/** Park build bar and panels. */
const HABITAT_ICON: Record<string, string> = {
  wald: `<path d="M12 2l6 8h-3l5 7H4l5-7H6z" fill="#3f8a4a"/><rect x="10.6" y="17" width="2.8" height="4.6" fill="#8a5a2c"/>`,
  wasser: `<path d="M12 2.4C8 8 5.6 11 5.6 14.6a6.4 6.4 0 0012.8 0C18.4 11 16 8 12 2.4z" fill="#58b8e8"/><path d="M9 15c0 1.6 1 2.8 2.6 3" fill="none" stroke="#d6f0fb"/>`,
  polar: `<path d="M12 2v20M3.4 7l17.2 10M20.6 7L3.4 17M9 3.6l3 2.4 3-2.4M9 20.4l3-2.4 3 2.4" fill="none" stroke="#6fb2e8" stroke-width="1.8"/>`,
};
export const toolIcon = (name: string, size = 22): string => {
  if (name === "savanne") return speciesIcon("giraffe", size);
  if (name === "wiese") return speciesIcon("goat", size);
  const key = name.startsWith("flat:") ? name.slice(5) : name;
  return svg(HABITAT_ICON[key] ?? TOOL[key] ?? TOOL[name] ?? TOOL.select, size);
};
/** Animal face by species id. */
export const speciesIcon = (species: string, size = 22): string => svg(animal(species), size);

const MORE: Record<string, string> = {
  people: `<circle cx="8" cy="7.4" r="3.2" fill="#f0cfa6"/><path d="M2.6 20c0-5 2.4-7 5.4-7s5.4 2 5.4 7z" fill="#58b8e8"/><circle cx="17" cy="8.6" r="2.7" fill="#f0cfa6"/><path d="M13.6 20c0-3.6 1.4-5.6 3.6-5.6s4.2 2 4.2 5.6z" fill="#e8523a"/>`,
  stats: `<rect x="3" y="12" width="4.4" height="9" fill="#58b8e8"/><rect x="9.8" y="6" width="4.4" height="15" fill="#4fa04a"/><rect x="16.6" y="9" width="4.4" height="12" fill="#f2c22e"/>`,
  bank: `<path d="M2.6 9L12 3l9.4 6z" fill="#d9c08a"/><path d="M5 10v8M9.6 10v8M14.4 10v8M19 10v8" stroke-width="2.4" fill="none" stroke="#b8a070"/><path d="M2.6 20.4h18.8" fill="none" stroke-width="2"/>`,
  receipt: `<path d="M5 2h14v20l-2.3-1.6L14.3 22 12 20.4 9.7 22l-2.4-1.6L5 22z" fill="#fff"/><path d="M8 7h8M8 11h8M8 15h5" fill="none"/>`,
  refresh: `<path d="M19.4 12a7.4 7.4 0 11-2.2-5.3" fill="none" stroke="#f0cd7d" stroke-width="2.4"/><path d="M19.6 3.6v5h-5z" fill="#f0cd7d" stroke="#f0cd7d"/>`,
  walk: `<circle cx="12" cy="4.6" r="2.4" fill="#f0cfa6"/><path d="M12 7.6v6.4M12 9.6l-4 2.6M12 9.6l3.6 2.4M12 14l-3.6 7M12 14l3.4 7" fill="none" stroke-width="2"/>`,
  speed: `<path d="M3.6 18a9 9 0 1116.8 0z" fill="#f4e4b0"/><path d="M12 17.4l4-7" fill="none" stroke="#d6321f" stroke-width="2"/>`,
  ruler: `<rect x="2.4" y="8" width="19.2" height="8" rx="1" fill="#f2c22e"/><path d="M6 8v3.4M10 8v4.4M14 8v3.4M18 8v4.4" fill="none"/>`,
  peak: `<path d="M2 20L9.4 6l4 7 2.6-4L22 20z" fill="#8a9a78"/><path d="M9.4 6l1.8 3.4-2 1-1.6-.8z" fill="#fff" stroke="none"/>`,
  clock: `<circle cx="12" cy="12" r="9" fill="#fff"/><path d="M12 6.6V12l3.6 2.2" fill="none" stroke-width="1.8"/>`,
  camera: `<rect x="2.6" y="7" width="18.8" height="12.6" rx="2.4" fill="#8e9aa6"/><path d="M8 7l1.4-3h5.2L16 7" fill="#8e9aa6"/><circle cx="12" cy="13.4" r="3.8" fill="#bfe3f6"/>`,
  pencil: `<path d="M4 20l1-5L16.6 3.4a2 2 0 013 0l1 1a2 2 0 010 3L9 19z" fill="#f2c22e"/><path d="M14.6 5.4l4 4M4 20l1-5 4 4z" fill="#f0cfa6"/>`,
  stop: `<circle cx="12" cy="12" r="9" fill="#e8523a"/><path d="M6.2 12h11.6" stroke="#fff" stroke-width="3"/>`,
  flask: `<path d="M9.4 3h5.2M10 3v6L4.6 19.4a1.4 1.4 0 001.2 2h12.4a1.4 1.4 0 001.2-2L14 9V3" fill="#bfe3f6"/><path d="M7 15.6h10l2 4.4H5z" fill="#4fa04a" stroke="none"/>`,
  check: `<circle cx="12" cy="12" r="9" fill="#58b84a"/><path d="M7 12.4l3.4 3.4L17 9" fill="none" stroke="#fff" stroke-width="2.4"/>`,
  cart: `<path d="M2 4h3.4l2.2 11h10.6l2-8H6.4" fill="#f4e4b0"/><circle cx="9" cy="19.4" r="1.7" fill="${OUT}"/><circle cx="17" cy="19.4" r="1.7" fill="${OUT}"/>`,
  rocket: `<path d="M12 2c4 2.4 5.4 7 4.6 12H7.4C6.6 9 8 4.4 12 2z" fill="#f4f4f0"/><circle cx="12" cy="9" r="2" fill="#58b8e8"/><path d="M7.4 14l-3 4 4-1zM16.6 14l3 4-4-1z" fill="#e8523a"/><path d="M10 17l2 4 2-4z" fill="#f2c22e"/>`,
};

const EMOJI: Record<string, () => string> = {
  "📊": () => svg(MORE.stats, 16), "👥": () => svg(MORE.people, 16), "😊": () => svg(MOOD.happy, 16), "💶": () => svg(TOOL.coin, 16),
  "🏦": () => svg(MORE.bank, 16), "🦒": () => speciesIcon("giraffe", 16), "🎢": () => svg(TOOL.coaster, 16), "🎟️": () => svg(TOOL.ticket, 16),
  "🍟": () => svg(TOOL.food, 16), "🥤": () => svg(TOOL.drink, 16), "🧸": () => svg(TOOL.souvenir, 16), "🧾": () => svg(MORE.receipt, 16),
  "🐾": () => svg(MOOD.paw, 16), "🚻": () => svg(TOOL.toilet, 16), "🪑": () => svg(TOOL.bench, 16), "🗑️": () => svg(TOOL.bin, 16),
  "🌳": () => svg(TOOL.tree, 16), "🟫": () => svg(TOOL.path, 16), "😀": () => svg(MOOD.happy, 16), "🙂": () => svg(MOOD.happy, 16),
  "😕": () => svg(MOOD.sad, 16), "😠": () => svg(MOOD.queasy.replace("#9ed05a", "#e8704a"), 16), "🔄": () => svg(MORE.refresh, 16), "🔁": () => svg(MORE.refresh, 16),
  "🚶": () => svg(MORE.walk, 16), "🚀": () => svg(MORE.speed, 16), "📏": () => svg(MORE.ruler, 16), "⛰️": () => svg(MORE.peak, 16),
  "⏱️": () => svg(MORE.clock, 16), "🤩": () => svg(MOOD.thrilled, 16), "🤢": () => svg(MOOD.queasy, 16), "💸": () => svg(MOOD.pricey, 16),
  "🛒": () => svg(MORE.cart, 16), "✏️": () => svg(MORE.pencil, 16), "🎥": () => svg(MORE.camera, 16), "⛔": () => svg(MORE.stop, 16),
  "🧪": () => svg(MORE.flask, 16), "✅": () => svg(MORE.check, 16), "✓": () => svg(MORE.check, 14), "🧹": () => svg(TOOL.clear, 16),
};
let emojiRe: RegExp | null = null;
/** Swap the park UI's remaining emoji for drawn icons (call on HTML strings built by the park panels). */
export const drawn = (html: string): string => {
  emojiRe ??= new RegExp(Object.keys(EMOJI).map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  return html.replace(emojiRe, (match) => EMOJI[match]?.() ?? match);
};

const HABITAT_UI: Record<string, string> = {
  food: `<path d="M3 11h18c0 5-3.6 8-9 8s-9-3-9-8z" fill="#c4713a"/><ellipse cx="12" cy="11" rx="9" ry="2.6" fill="#e8523a"/><path d="M8 10.4l1-2.4M12 10l.4-3M15.6 10.4l-.6-2.6" fill="none" stroke="#f2c22e" stroke-width="2"/>`,
  water: `<path d="M12 2.4C8 8 5.6 11 5.6 14.6a6.4 6.4 0 0012.8 0C18.4 11 16 8 12 2.4z" fill="#58b8e8"/><path d="M9 15c0 1.6 1 2.8 2.6 3" fill="none" stroke="#d6f0fb"/>`,
  toy: `<circle cx="12" cy="12" r="9" fill="#e8523a"/><path d="M3.6 9c5 1.6 11 1.6 16.8 0M3.6 15c5-1.6 11-1.6 16.8 0" fill="none" stroke="#fff" stroke-width="1.6"/>`,
  shelter: `<path d="M3 21V11l9-8 9 8v10z" fill="#c9a06a"/><path d="M2 12l10-9 10 9" fill="none" stroke-width="2"/><path d="M9 21v-6h6v6" fill="${OUT}"/>`,
  plant: `<path d="M12 21V11" fill="none" stroke="#3f8a3a" stroke-width="2"/><path d="M12 14C5 14 4 8 4 5c6 0 8 3 8 9zM12 12c0-6 3-8 8-8 0 4-1 8-8 8z" fill="#58b84a"/>`,
  rock: `<path d="M3 19l3-9 5-4 6 2 4 5-2 6z" fill="#9aa0a8"/><path d="M8 12l3 1 3-3" fill="none" stroke="#c9ced4"/>`,
  pool: `<ellipse cx="12" cy="13" rx="10" ry="6.4" fill="#58b8e8"/><ellipse cx="12" cy="12.4" rx="6.4" ry="3.4" fill="#bfe8fa" stroke="none"/>`,
  hay: `<path d="M4 20h16l-1.6-10H5.6z" fill="#e8c860"/><path d="M5.6 10L8 4M10 10l1-6M14 10l-1-6M18.4 10L16 4M6 15h12" fill="none" stroke="#b8942a"/>`,
  circus: `<path d="M3 21V12l9-8 9 8v9z" fill="#e8523a"/><path d="M12 4v17M7.4 8l.6 13M16.6 8L16 21" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M12 4V1.6h3.4" fill="none"/>`,
  rescue: `<rect x="2.6" y="8" width="18.8" height="8" rx="4" fill="#f0cfa6" transform="rotate(-35 12 12)"/><path d="M10 7l7 9M13.6 8l1.4 1.8M11 11.4l1.4 1.8" fill="none" stroke="#c4713a" transform="rotate(0)"/>`,
  medal: `<path d="M7 2l4 7M17 2l-4 7" fill="none" stroke="#e8365d" stroke-width="2.4"/><circle cx="12" cy="15" r="6.4" fill="#f2c22e"/><path d="M12 11.6l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" fill="#fff" stroke="none"/>`,
  globe: `<circle cx="12" cy="12" r="9.2" fill="#58b8e8"/><path d="M6 8c3-2 5 1 3 3s-1 4 1 5M14 5c3 1 5 3 5 6-3 0-4 2-3 4" fill="#58b84a" stroke="#2f7a3a"/>`,
  bottle: `<path d="M10 3h4v3a4 4 0 012 3.4V20a1.4 1.4 0 01-1.4 1.4H9.4A1.4 1.4 0 018 20V9.4A4 4 0 0110 6z" fill="#fff"/><path d="M8 12h8M8 15h8" fill="none" stroke="#58b8e8"/><path d="M10 3h4v2.6h-4z" fill="#f0a0b8"/>`,
  hand: `<path d="M6 12V6.4a1.4 1.4 0 012.8 0V11M8.8 11V4.6a1.4 1.4 0 012.8 0V11M11.6 11V5.4a1.4 1.4 0 012.8 0V12M14.4 12V8a1.4 1.4 0 012.8 0v7c0 4-2.4 6-6 6-3 0-5-1.6-6.4-4.4L3.2 13.4a1.4 1.4 0 012.4-1.4L7 14" fill="#f0cfa6"/>`,
  carrot: `<path d="M18 6L4 20c-.6-1 .2-5 3-9l4-3z" fill="#f08a2a" transform="rotate(0)"/><path d="M14 4l1.4-2.6M16.6 7.4L20 6M14.4 6.6l5-4" fill="none" stroke="#3f8a3a" stroke-width="2"/>`,
  steth: `<path d="M6 3v6a5 5 0 0010 0V3M11 14v1a4 4 0 008 0v-2" fill="none" stroke="#dfe6ec" stroke-width="2"/><circle cx="19" cy="11" r="2.4" fill="#f2c22e"/><circle cx="6" cy="3" r="1.4" fill="#dfe6ec" stroke="none"/><circle cx="16" cy="3" r="1.4" fill="#dfe6ec" stroke="none"/>`,
  sick: `<circle cx="12" cy="12" r="9.2" fill="#cfe5b0"/><path d="M5.4 7l3 1.6M18.6 7l-3 1.6" fill="none"/><circle cx="8.6" cy="11" r="1.2" fill="${OUT}" stroke="none"/><circle cx="15.4" cy="11" r="1.2" fill="${OUT}" stroke="none"/><path d="M8 16.4c1.4-1.4 2.6 1 4-.2s2.4 1 4-.4" fill="none"/><path d="M19 3v5M16.5 5.5h5" stroke="#e8365d" stroke-width="2"/>`,
  hammer: `<path d="M11 10l9 9-2 2-9-9" fill="#b98557"/><path d="M3 9l5-5 5 4-2 2-1-1-4 4z" fill="#8e9aa6"/>`,
  turn: `<path d="M19.4 12a7.4 7.4 0 11-2.2-5.3" fill="none" stroke="#f0cd7d" stroke-width="2.4"/><path d="M19.6 3.6v5h-5z" fill="#f0cd7d" stroke="#f0cd7d"/>`,
  remove: `<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#d6321f" stroke-width="3.2"/>`,
  overview: `<rect x="4" y="3" width="16" height="18" rx="2" fill="#fff"/><path d="M8 8h8M8 12h8M8 16h5" fill="none"/><circle cx="17" cy="17" r="3.6" fill="#58b84a"/><path d="M15.4 17l1.2 1.2 2-2.4" fill="none" stroke="#fff" stroke-width="1.4"/>`,
  care: `<path d="M12 21C4 15 2.6 10.6 4.4 7.4 6.2 4.4 10 4.8 12 8c2-3.2 5.8-3.6 7.6-.6 1.8 3.2.4 7.6-7.6 13.6z" fill="#e8365d"/><path d="M12 9v6M9 12h6" stroke="#fff" stroke-width="2"/>`,
};
/** Habitat panel: item, origin, care and tab icons. */
export const uiIcon = (name: string, size = 20): string => svg(HABITAT_UI[name] ?? MOOD.paw, size);

const EMOJI2: Record<string, string> = {
  "🥣": "food", "💧": "water", "⚽": "toy", "🛖": "shelter", "🌿": "plant", "🪨": "rock", "🫧": "pool", "🌾": "hay",
  "🎪": "circus", "🩹": "rescue", "🏅": "medal", "🌍": "globe", "🍼": "bottle", "🤚": "hand", "🥕": "carrot", "🩺": "steth",
  "🤒": "sick", "🔨": "hammer", "⟳": "turn", "✖": "remove",
};
for (const [emoji, name] of Object.entries(EMOJI2)) EMOJI[emoji] = () => svg(HABITAT_UI[name], 16);

/** Feedback board: new drawn icons (sign board, star for wishes, angry face for complaints). */
const FB_EXTRA: Record<string, string> = {
  parking: `<rect x="3.5" y="3.5" width="17" height="17" rx="3.4" fill="#2f6fd0"/><path d="M9.6 17V7.4h3.2a2.9 2.9 0 010 5.8H9.6" fill="none" stroke="#fff" stroke-width="2.2"/>`,
  board: `<path d="M4 4h16v11H4z" fill="#d9a85e"/><path d="M7 8h10M7 11.4h6.4" fill="none" stroke="#6a4a22" stroke-width="1.6"/><path d="M8 15v6M16 15v6" fill="none" stroke="#8a5a2c" stroke-width="2.2"/><circle cx="6" cy="6" r=".9" fill="${OUT}" stroke="none"/><circle cx="18" cy="6" r=".9" fill="${OUT}" stroke="none"/>`,
  star: `<path d="M12 2.6l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17l-5.7 3.1 1.1-6.3L2.8 9.3l6.4-.9z" fill="#f2c22e"/><path d="M9.6 8.8l2.4-4" fill="none" stroke="#fff3b8" stroke-width="1.2"/>`,
  angry: face("#e8704a", `<path d="M7.8 16.4c1.2-2.6 7.2-2.6 8.4 0" fill="none"/>`, "", `<path d="M6.4 6.4l3.6 1.8M17.6 6.4L14 8.2" fill="none" stroke-width="1.8"/>`),
};
const FB_SPECIES = new Set(["giraffe", "goat"]);
/** One drawn icon for a feedback topic or mood key (tool, mood or habitat icon). */
export const fbIcon = (key: string, size = 22): string => {
  if (FB_EXTRA[key]) return svg(FB_EXTRA[key], size);
  if (key === "people") return svg(MORE.people, size);
  if (key === "walk") return svg(MORE.walk, size);
  if (key === "camera") return svg(MORE.camera, size);
  if (key === "sick") return uiIcon("sick", size);
  if (FB_SPECIES.has(key)) return speciesIcon(key, size);
  if (MOOD[key]) return svg(MOOD[key], size);
  return toolIcon(key, size);
};
/** Category badge: heart (Lob), angry face (Beschwerde), star (Wunsch). */
export const fbCategoryIcon = (category: string, size = 16): string => svg(category === "lob" ? MOOD.heart : category === "beschwerde" ? FB_EXTRA.angry : FB_EXTRA.star, size);

/** 0.145: Unified Parkschild line-art SVGs (matching City HUD icons) for Park dock tabs & Staff modal. */
const DOCK_LINE: Record<string, string> = {
  path: '<path d="M5 19L9 5M19 19l-4-14M12 7v3M12 13v4"/>',
  coaster: '<path d="M3 18c2.5-9 5.5-12 8.5-9s3.5 7 5.5 7 3-4.5 4-4.5"/><path d="M6.5 18v-3.5M11.5 18v-8.5M17 18v-2"/>',
  food: '<path d="M5 10h14l-1.5 9h-11z"/><path d="M8 10l1-5M12 10V4M16 10l-1-5"/>',
  savanne: '<ellipse cx="12" cy="15.5" rx="4.2" ry="3.2"/><circle cx="7.2" cy="10.2" r="1.5"/><circle cx="10.2" cy="7.2" r="1.5"/><circle cx="13.8" cy="7.2" r="1.5"/><circle cx="16.8" cy="10.2" r="1.5"/>',
  tree: '<path d="M12 20v-7"/><circle cx="12" cy="9.5" r="5.5"/>',
  staff: '<circle cx="12" cy="8" r="3.2"/><path d="M5.5 19.5c0-3.8 2.8-6 6.5-6s6.5 2.2 6.5 6"/>',
  janitor: '<circle cx="9.5" cy="7.5" r="2.8"/><path d="M4 19.5c0-3.6 2.4-5.5 5.5-5.5s5.5 1.9 5.5 5.5"/><path d="M18.5 7v11M16 18h5"/>',
  "act:artist": '<circle cx="12" cy="8.5" r="2.8"/><path d="M6 19.5c0-3.5 2.6-5.5 6-5.5s6 2 6 5.5"/><path d="M9 5.5h6L12 2.5z"/>',
  "act:mascot": '<circle cx="7.5" cy="6.8" r="2"/><circle cx="16.5" cy="6.8" r="2"/><circle cx="12" cy="13" r="6"/><circle cx="10" cy="12" r=".7" fill="currentColor" stroke="none"/><circle cx="14" cy="12" r=".7" fill="currentColor" stroke="none"/><path d="M10.2 15.2c1 1 2.6 1 3.6 0"/>',
  mechanic: '<circle cx="9.5" cy="7.5" r="2.8"/><path d="M4 19.5c0-3.6 2.4-5.5 5.5-5.5s5.5 1.9 5.5 5.5"/><path d="M16 14.5l4-4M19.2 8.2a2 2 0 1 1-2.8 2.8"/>',
  ranger: '<circle cx="12" cy="8.5" r="2.8"/><path d="M6 19.5c0-3.5 2.6-5.5 6-5.5s6 2 6 5.5"/><path d="M7.5 6h9M9.5 6L12 3.2 14.5 6"/>',
};

export function parkDockIcon(kind: string, size = 20): string {
  const body = DOCK_LINE[kind];
  if (!body) return toolIcon(kind, size);
  return `<svg class="ic ic-line" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

/** 0.146: Parkschild two-tone cargo & logistics SVGs (zero emojis). */
const CARGO_ICONS: Record<string, string> = {
  wood: `<rect x="3.5" y="13.5" width="17" height="4.5" rx="2" fill="#a86f38"/><rect x="5" y="9" width="14" height="4.5" rx="2" fill="#c48a4c"/><circle cx="5.8" cy="15.8" r="1.4" fill="#e6c896"/><circle cx="7.2" cy="11.2" r="1.4" fill="#e6c896"/>`,
  steel: `<path d="M4 7h16v3H4zM7 10h10v4H7zM4 14h16v3H4z" fill="#7c96b0"/><path d="M6 8.5h12" fill="none" stroke="#c8d9e8" stroke-width="1.2"/>`,
  food: `<rect x="4" y="10" width="16" height="9.5" rx="1.8" fill="#c79553"/><path d="M4 14.5h16" fill="none"/><circle cx="9" cy="8.5" r="2.6" fill="#6fa442"/><circle cx="14.5" cy="8.8" r="2.4" fill="#e29838"/>`,
  goods: `<path d="M4.5 9 12 5l7.5 4v8.5L12 21l-7.5-3.5Z" fill="#c9683b"/><path d="M4.5 9 12 12.5 19.5 9M12 12.5V21" fill="none" stroke="#f2e8cf" stroke-width="1.5"/>`,
  truck: `<rect x="2.5" y="7" width="11.5" height="9" rx="1.4" fill="#e2b15a"/><path d="M14 9.5h4.2l2.3 3.2V16H14Z" fill="#265441"/><rect x="15.5" y="11" width="3.2" height="2.2" fill="#c8dde6" stroke="none"/><circle cx="7" cy="17.2" r="2.1" fill="#3a2a1e"/><circle cx="17.2" cy="17.2" r="2.1" fill="#3a2a1e"/>`,
};

/** 0.168: Parkschild two-tone SVGs for Baufirma & 5 Haus-Upgrades (zero emojis). */
const UPGRADE_ICONS: Record<string, string> = {
  construction: `<path d="M4 15h16v3H4z" fill="#e8b532"/><path d="M6 15a6 6 0 0112 0" fill="#f5c828"/><path d="M12 7v4" stroke="#c83e2b" stroke-width="2.2"/><path d="M3 18h18" stroke="#265441" stroke-width="1.6"/>`,
  pool: `<rect x="3" y="8" width="18" height="10" rx="2.5" fill="#e8dec8"/><rect x="4.8" y="9.8" width="14.4" height="6.4" rx="1.4" fill="#35b8e8"/><path d="M6.5 13c1.5-1.2 3 1.2 4.5 0s3 1.2 4.5 0" fill="none" stroke="#d8f6ff" stroke-width="1.4"/>`,
  solar: `<path d="M4 16l3-9h10l3 9z" fill="#1b3a6b"/><path d="M7 7h10M5.5 11.5h13M10 7l-1 9M14 7l1 9" fill="none" stroke="#8fb4dc" stroke-width="1.2"/><circle cx="19" cy="5.5" r="2.2" fill="#f5c828" stroke="none"/>`,
  pavilion: `<path d="M3 11l9-6 9 6z" fill="#2a5c46"/><path d="M5.5 11v8M18.5 11v8M4 19h16" fill="none" stroke="#8f663e" stroke-width="2"/><rect x="8.5" y="13.5" width="7" height="4.5" rx="0.8" fill="#9acae0"/>`,
  garage: `<path d="M3 9l9-4 9 4v10H3z" fill="#8f663e"/><rect x="6" y="11" width="12" height="8" rx="1" fill="#454e54"/><rect x="7.5" y="14" width="9" height="3.2" rx="1" fill="#c84b36"/>`,
  garden: `<path d="M3 20h18" stroke="#26543d" stroke-width="2" stroke-linecap="round"/><path d="M8 20v-7" stroke="#7d5a38" stroke-width="2.4"/><circle cx="8" cy="8.5" r="5" fill="#5a9c4a"/><circle cx="6.4" cy="8" r="1.1" fill="#e5533e"/><circle cx="9.8" cy="9.6" r="1.1" fill="#e5533e"/><path d="M14.5 20v-6M17.5 20v-6M20.5 20v-6M13.4 16h8" stroke="#8a6440" stroke-width="1.6" stroke-linecap="round"/>`,
  greenhouse: `<path d="M4 19v-8l8-5 8 5v8z" fill="#b6dfea"/><path d="M4 19v-8l8-5 8 5v8zM12 6v13M4 13h16" fill="none" stroke="#26543d" stroke-width="1.5"/><path d="M7 18c0-2 1.5-3 3-3M17 18c0-2-1.5-3-3-3" fill="none" stroke="#4e943c" stroke-width="1.8"/>`,
};

export function upgradeIcon(kind: string, size = 18): string {
  return svg(UPGRADE_ICONS[kind] ?? UPGRADE_ICONS.construction, size);
}

export function cargoIcon(kind: string, size = 18): string {
  return svg(CARGO_ICONS[kind] ?? CARGO_ICONS.goods, size);
}
