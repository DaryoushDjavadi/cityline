/** The board or skis this player last took from the rental, kept on this device. */
import { SNOW_KITS, snowKit, type SnowKit } from "../../../shared/src/snowKits.ts";

const KEY = "cityline-schnee-geraet";
let now = -1;

export const kitIndex = (): number => {
  if (now < 0) {
    try {
      now = Number(localStorage.getItem(KEY)) || 0;
    } catch {
      now = 0;
    }
    if (!SNOW_KITS[now]) now = 0;
  }
  return now;
};
export const myKit = (): SnowKit => snowKit(kitIndex());

export function pickKit(index: number): void {
  now = SNOW_KITS[index] ? index : 0;
  try {
    localStorage.setItem(KEY, String(now));
  } catch {
    // blocked storage: counts until the page is closed
  }
}

/** For the wheel: keeps what is worn if it is of that sort, otherwise the first one. */
export function pickSort(ski: boolean): void {
  if ((myKit().kind !== "board") !== ski) pickKit(SNOW_KITS.findIndex((kit) => (kit.kind !== "board") === ski));
}

export const rideText = (kit = myKit()): string => (kit.kind === "board" ? "Snowboard fahren" : kit.kind === "ski" ? "Ski fahren" : "Snowblades fahren");
