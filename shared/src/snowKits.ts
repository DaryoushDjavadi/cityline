/** What one can stand on in the snow. The index goes over the wire, so new ones belong at the end. */
export interface SnowKit {
  id: string;
  name: string;
  kind: "board" | "ski" | "blades";
  does: string;
  /** All of these are 1 for the board everybody starts with. */
  speed: number;
  turn: number;
  /** Spins and flips. */
  spin: number;
  pop: number;
  /** Deep snow holds back less. */
  powder: number;
  length: number;
  width: number;
}

export const SNOW_KITS: readonly SnowKit[] = [
  { id: "board", name: "Freestyle-Board", kind: "board", does: "Ausgewogen, gut für alles", speed: 1, turn: 1, spin: 1, pop: 1, powder: 1, length: 2.16, width: 0.5 },
  { id: "powder", name: "Powder-Board", kind: "board", does: "Schnell im Tiefschnee, dreht träger", speed: 1, turn: 0.9, spin: 0.9, pop: 0.97, powder: 1.16, length: 2.44, width: 0.56 },
  { id: "twintip", name: "Freestyle-Ski", kind: "ski", does: "Hohe Sprünge, vorwärts und rückwärts", speed: 1.03, turn: 0.98, spin: 1.05, pop: 1.08, powder: 1, length: 1.72, width: 0.15 },
  { id: "racer", name: "Rennski", kind: "ski", does: "Am schnellsten, für Tore und lange Kurven", speed: 1.13, turn: 0.86, spin: 0.88, pop: 0.94, powder: 0.94, length: 1.94, width: 0.125 },
  { id: "blades", name: "Snowblades", kind: "blades", does: "Kurz und wendig, dreht am schnellsten", speed: 0.92, turn: 1.24, spin: 1.2, pop: 1, powder: 0.9, length: 0.98, width: 0.15 },
];

export const snowKit = (index: unknown): SnowKit => SNOW_KITS[Number(index)] ?? SNOW_KITS[0]!;
