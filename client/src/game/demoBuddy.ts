/**
 * Local-only test Mitspieler: cycles look/panel/ride presence so solo (or coop)
 * can preview peer HUD, park marks and coaster nametags — never builds.
 */
import {
  PARK_INFO,
  STANDS,
  cellCoords,
  cellToWorld,
  tileAt,
  type CityState,
  type PublicPlayer,
} from "../../../shared/src/index.ts";

export const DEMO_BUDDY_ID = "demo-buddy";
export const DEMO_BUDDY_NAME = "Testgast";
export const LOCAL_SELF_ID = "local-self";

const STORAGE_KEY = "cityline-demo-buddy";

type Step = {
  doing: string;
  focus: string;
  rideId: number;
  rideSeat: number;
  ms: number;
};

function lookAtGate(city: CityState): { x: number; z: number } {
  const gate = city.progress?.zoo?.gate ?? -1;
  if (gate >= 0) {
    const cell = cellCoords(city, gate);
    return cellToWorld(city, cell.x, cell.y);
  }
  return cellToWorld(city, city.width >> 1, city.height >> 1);
}

function lookAtCity(city: CityState): { x: number; z: number } {
  return cellToWorld(city, city.width >> 1, city.height >> 1);
}

function firstStandTile(city: CityState): { tile: number; name: string } | null {
  const park = city.progress?.zoo?.park;
  if (!park) return null;
  for (let tile = 0; tile < park.tiles.length; tile++) {
    const code = tileAt(park, tile);
    for (const kind of STANDS) {
      if (PARK_INFO[kind].code === code) return { tile, name: PARK_INFO[kind].name };
    }
  }
  return null;
}

function buildScript(city: CityState): Step[] {
  const zoo = city.progress?.zoo;
  const steps: Step[] = [
    { doing: "Schaut sich um", focus: "city", rideId: -1, rideSeat: -1, ms: 4500 },
  ];
  if (zoo?.gate != null && zoo.gate >= 0) {
    steps.push({ doing: "Park-Tor", focus: "gate", rideId: -1, rideSeat: -1, ms: 5000 });
    steps.push({ doing: "Eingang · Preise", focus: "gate", rideId: -1, rideSeat: -1, ms: 5000 });
  }
  const coaster = zoo?.coasters?.[0];
  if (coaster) {
    steps.push({
      doing: coaster.name,
      focus: `coaster:${coaster.id}`,
      rideId: -1,
      rideSeat: -1,
      ms: 6000,
    });
  }
  const flat = zoo?.flats?.[0];
  if (flat) {
    steps.push({
      doing: flat.name,
      focus: `flat:${flat.id}`,
      rideId: -1,
      rideSeat: -1,
      ms: 5500,
    });
  }
  const stand = firstStandTile(city);
  if (stand) {
    steps.push({
      doing: stand.name,
      focus: `stand:${stand.tile}`,
      rideId: -1,
      rideSeat: -1,
      ms: 4500,
    });
  }
  if (zoo?.park) {
    steps.push({ doing: "Im Park", focus: "park", rideId: -1, rideSeat: -1, ms: 4000 });
  }
  const ride =
    zoo?.coasters?.find((entry) => entry.state === "open") ??
    zoo?.coasters?.[0] ??
    zoo?.flats?.find((entry) => entry.state === "open") ??
    zoo?.flats?.[0];
  if (ride) {
    steps.push({
      doing: `Mitfahren · ${ride.name}`,
      focus: `coaster:${ride.id}`,
      rideId: ride.id,
      rideSeat: 1,
      ms: 14000,
    });
  }
  return steps.length > 0 ? steps : [{ doing: "Schaut sich um", focus: "city", rideId: -1, rideSeat: -1, ms: 5000 }];
}

export function loadDemoBuddyPref(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveDemoBuddyPref(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export class DemoBuddy {
  enabled = false;
  private index = 0;
  private until = 0;
  private script: Step[] = [];

  setEnabled(on: boolean, now: number, city: CityState): void {
    this.enabled = on;
    if (on) this.reset(now, city);
    else {
      this.script = [];
      this.index = 0;
      this.until = 0;
    }
  }

  private reset(now: number, city: CityState): void {
    this.script = buildScript(city);
    this.index = 0;
    this.until = now + this.script[0]!.ms;
  }

  /** Current fake peer, or null when off. Advances the look/ride script over time. */
  sample(now: number, city: CityState): PublicPlayer | null {
    if (!this.enabled) return null;
    if (this.script.length === 0 || now >= this.until) {
      if (this.script.length === 0) this.reset(now, city);
      else {
        this.index = (this.index + 1) % this.script.length;
        // Rebuild occasionally so new rides/stands appear in the loop.
        if (this.index === 0) this.script = buildScript(city);
        this.until = now + (this.script[this.index]?.ms ?? 5000);
      }
    }
    const step = this.script[this.index] ?? this.script[0]!;
    const look = step.focus === "city" ? lookAtCity(city) : lookAtGate(city);
    return {
      id: DEMO_BUDDY_ID,
      name: DEMO_BUDDY_NAME,
      slot: 1,
      lookX: look.x,
      lookZ: look.z,
      doing: step.doing,
      focus: step.focus,
      rideId: step.rideId,
      rideSeat: step.rideSeat,
    };
  }
}
