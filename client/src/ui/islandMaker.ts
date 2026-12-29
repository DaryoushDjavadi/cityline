import type { SeasonPlan } from "../../../shared/src/season.ts";
import {
  BIOMES, biomePreset, createCity, normalizeSeed, randomSeed, reliefPlan, summitHeight, isWater, type BiomeId, type MapGenOptions,
} from "../../../shared/src/index.ts";
import type { IslandPreview } from "../render/islandPreview.ts";

const SLIDERS = ["mountains", "relief", "snow", "hills", "forest", "water", "lakes", "rivers"] as const;
type Slider = (typeof SLIDERS)[number];

export interface IslandMaker {
  open: () => void;
  close: () => void;
  /** What the screen is set to: the island that "Insel erstellen" makes. */
  options: () => MapGenOptions;
  season: () => SeasonPlan;
}

function need<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
}

/** Full-screen "Neue Insel": 3D model of the real island, sliders beside it, the create button always in sight. */
export function mountIslandMaker(): IslandMaker {
  const root = need<HTMLElement>("#island-maker");
  const canvas = need<HTMLCanvasElement>("#im-view");
  const facts = need<HTMLElement>("#im-facts");
  const blurb = need<HTMLElement>("#map-biome-blurb");
  const seed = need<HTMLInputElement>("#map-seed");
  const cards = [...document.querySelectorAll<HTMLButtonElement>("#map-biome-cards .biome-card")];
  const inputs = Object.fromEntries(SLIDERS.map((key) => [key, need<HTMLInputElement>(`#map-${key}`)])) as Record<Slider, HTMLInputElement>;
  let biome: BiomeId = "temperate";
  let view: IslandPreview | null = null;
  let timer = 0;
  /** Milliseconds the last island took: slow phones wait for the finger to rest, fast ones follow live. */
  let cost = 60;
  let shown = "";
  let backTo: HTMLElement | null = null;

  const paintLabel = (key: Slider) => {
    need<HTMLElement>(`#map-${key}-label`).textContent = key === "relief" ? `${Math.round(summitHeight(Number(inputs[key].value)))} m` : inputs[key].value;
    inputs[key].style.setProperty("--at", `${(Number(inputs[key].value) / Number(inputs[key].max)) * 100}%`);
  };

  const options = (): MapGenOptions => {
    if (!seed.value.trim()) seed.value = String(randomSeed());
    const out: MapGenOptions = { v: 2, seed: normalizeSeed(seed.value.trim()), biome };
    for (const key of SLIDERS) out[key] = Number(inputs[key].value);
    return out;
  };

  const chooseBiome = (id: BiomeId) => {
    const preset = biomePreset(id);
    biome = preset.id;
    blurb.textContent = preset.blurb;
    for (const card of cards) {
      const on = card.dataset.biome === biome;
      card.classList.toggle("is-active", on);
      card.setAttribute("aria-checked", String(on));
    }
    for (const key of SLIDERS) {
      inputs[key].value = String(preset.land[key]);
      paintLabel(key);
    }
  };

  const paint = () => {
    if (root.hidden || !view) return;
    const opts = options();
    const key = JSON.stringify(opts);
    if (key === shown) return;
    shown = key;
    const from = performance.now();
    const city = createCity(undefined, undefined, opts);
    view.show(city);
    const plan = reliefPlan(city.gen!, city.width, city.height);
    let flat = 0;
    let land = 0;
    for (let i = 0; i < plan.field.length; i += 1) {
      if (isWater(city, i)) continue;
      land += 1;
      if (plan.field[i]! < 5) flat += 1;
    }
    facts.textContent = `Höchster Punkt ${Math.round(plan.top)} m · flaches Bauland ${Math.round((flat / Math.max(1, land)) * 100)} %`;
    cost = performance.now() - from;
  };
  const later = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(paint, cost < 40 ? 0 : Math.min(260, cost));
  };

  for (const card of cards) {
    card.addEventListener("click", () => {
      const id = card.dataset.biome as BiomeId;
      if (!BIOMES.some((entry) => entry.id === id)) return;
      chooseBiome(id);
      later();
    });
  }
  for (const key of SLIDERS) {
    inputs[key].addEventListener("input", () => {
      paintLabel(key);
      later();
    });
  }
  seed.addEventListener("input", later);
  need<HTMLButtonElement>("#map-seed-roll").addEventListener("click", () => {
    seed.value = String(randomSeed());
    later();
  });

  // A whole new island: landscape and all sliders, giants among the mountains too
  need<HTMLButtonElement>("#map-roll-all").addEventListener("click", () => {
    const roll = (from: number, to: number) => Math.round(from + Math.random() * (to - from));
    chooseBiome(BIOMES[roll(0, BIOMES.length - 1)]!.id);
    for (const key of SLIDERS) {
      const usual = Number(inputs[key].value);
      inputs[key].value = String(key === "relief" ? roll(35, 200) : key === "snow" && usual === 0 ? 0 : Math.max(0, Math.min(100, usual + roll(-30, 30))));
      paintLabel(key);
    }
    seed.value = String(randomSeed());
    later();
  });

  const close = () => {
    if (root.hidden) return;
    root.hidden = true;
    window.clearTimeout(timer);
    // Free the graphics memory: the game needs it now
    view?.dispose();
    view = null;
    shown = "";
    backTo?.focus();
  };
  const open = () => {
    if (!root.hidden) return;
    backTo = document.activeElement as HTMLElement | null;
    root.hidden = false;
    facts.textContent = "Insel wird geformt …";
    void import("../render/islandPreview.ts").then(({ IslandPreview: Preview }) => {
      if (root.hidden || view) return;
      try {
        // A canvas whose context was given back cannot get a new one: always start with a fresh one
        const fresh = canvasNow().cloneNode() as HTMLCanvasElement;
        canvasNow().replaceWith(fresh);
        view = new Preview(fresh);
      } catch {
        facts.textContent = "Die 3D-Vorschau geht auf diesem Gerät nicht. Die Insel lässt sich trotzdem erstellen.";
        return;
      }
      paint();
      view.start();
    });
    root.focus({ preventScroll: true });
  };
  const canvasNow = () => document.querySelector<HTMLCanvasElement>("#im-view") ?? canvas;

  need<HTMLButtonElement>("#im-back").addEventListener("click", close);
  root.addEventListener("keydown", (event) => {
    // Game hotkeys must not hear typing in here
    event.stopPropagation();
    if (event.key === "Escape") close();
    // "Fertig" on the phone keyboard: put it away, the whole screen comes back
    if (event.key === "Enter" && event.target instanceof HTMLInputElement && event.target.type === "text") event.target.blur();
  });

  chooseBiome("temperate");
  seed.value = String(randomSeed());
  const picks = [...document.querySelectorAll<HTMLButtonElement>("#map-season button")];
  const hold = need<HTMLInputElement>("#map-season-hold");
  let start = 0;
  const pickSeason = (index: number) => {
    start = index;
    for (const [i, pick] of picks.entries()) pick.setAttribute("aria-checked", String(i === start));
  };
  for (const [i, pick] of picks.entries()) pick.addEventListener("click", () => pickSeason(i));
  pickSeason(0);
  const season = (): SeasonPlan => (hold.checked ? { start, hold: true } : { start });

  return { open, close, options, season };
}
