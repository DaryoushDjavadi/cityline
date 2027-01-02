/** The own home as a place to jump, climb and skate in. Made once per change of the furniture, asked many times per picture. */
import { homeBlocked, homeGround, homeKind, homePaved, homeRamps, inPool, isOpen, pieceBox, roomAt, skateHeight, skateLines, SKATE_SHAPES, WALL_H, type HomePiece, type SkateLine, type SkatePiece } from "../../../shared/src/index.ts";
import type { ParkourWorld } from "./parkour.ts";
import type { RidePlace } from "./skateRide.ts";

/** What holds somebody, and how high one stands on it. Everything else is only in the way. */
const TOPS: Record<string, number> = {
  sofa: 0.5, sessel: 0.5, stuhl: 0.5, bett: 0.6, tisch: 0.76, couchtisch: 0.42, nachttisch: 0.55, billard: 0.85, kicker: 0.95,
  ecksofa: 0.5, zweisitzer: 0.5, hocker: 0.46, rundtisch: 0.76, einzelbett: 0.6, kommode: 0.9, gartentisch: 0.74, gartenstuhl: 0.5,
  plattenspieler: 0.95, schreibtisch: 0.76, bank: 0.46, werkbank: 0.91, liege: 0.4, whirlpool: 0.95,
  toolwagen: 0.95, kinosessel: 0.5, kinoreihe: 0.5,
};
/** Head room over the feet. */
const TALL = 1.85;

interface Thing { x0: number; z0: number; x1: number; z1: number; top: number }

export class HomeGround implements ParkourWorld {
  readonly pace = 0.72;
  readonly step = 0.3;
  private lines: SkateLine[] = [];
  private ramps: SkatePiece[] = [];
  private things: Thing[] = [];
  private slabs: HomePiece[] = [];
  /** Only the note how big the annex is: walls are asked for without the furniture. */
  private walls: HomePiece[] = [];

  learn(pieces: readonly HomePiece[]): void {
    this.walls = pieces.filter((piece) => piece.x < -900);
    this.ramps = homeRamps(pieces).filter((ramp) => SKATE_SHAPES[ramp.k].profile);
    this.lines = skateLines(homeRamps(pieces));
    this.slabs = pieces.filter((piece) => piece.k === "platte" || piece.k === "platz");
    this.things = pieces.flatMap((piece) => {
      const kind = homeKind(piece.k);
      if (!kind || kind.flat || kind.area === "pool" || kind.area === "wall" || piece.k === "lichterkette" || (kind.ramp && SKATE_SHAPES[kind.ramp].profile)) return [];
      const box = piece.k === "schirm" ? { x0: piece.x - 0.2, z0: piece.z - 0.2, x1: piece.x + 0.2, z1: piece.z + 0.2 } : pieceBox(piece);
      return [{ ...box, top: TOPS[piece.k] ?? -Infinity }];
    });
  }

  private at(x: number, z: number, more = 0): Thing | undefined {
    return this.things.find((thing) => x > thing.x0 - more && x < thing.x1 + more && z > thing.z0 - more && z < thing.z1 + more);
  }
  private ramp(x: number, z: number): number { return this.ramps.length ? skateHeight(this.ramps, x, z) : 0; }

  // ---------------------------------------------------------------- on foot

  ground(x: number, z: number): number { return homeGround(x, z); }
  top(x: number, z: number): number {
    const ramp = this.ramp(x, z);
    return ramp > 0 ? ramp : this.at(x, z)?.top ?? -Infinity;
  }
  blocked(x: number, z: number): boolean { return this.at(x, z) !== undefined || this.ramp(x, z) > 0.3; }
  wall(x: number, z: number): boolean { return homeBlocked(x, z, this.walls, 0.02); }
  water(): boolean { return false; }
  ceiling(x: number, z: number): number { return isOpen(roomAt(x, z)) ? Infinity : WALL_H - TALL; }

  // ---------------------------------------------------------------- on the board

  height(x: number, z: number): number { return this.ramp(x, z); }
  rough(x: number, z: number): boolean { return !homePaved(x, z, this.slabs) && this.ramp(x, z) === 0; }
  solid(x: number, z: number): boolean { return homeBlocked(x, z, this.walls, 0.25) || this.at(x, z, 0.15) !== undefined || inPool(x, z); }
  underWheels(x: number, z: number): "rollWood" | "rollStreet" | "rollRough" { return this.ramp(x, z) > 0.06 ? "rollWood" : this.rough(x, z) ? "rollRough" : "rollStreet"; }
  /** The same place for the board: other things are in the way there than on foot. */
  get forBoard(): RidePlace {
    const me = this;
    return {
      get lines() { return me.lines; }, height: (x, z) => me.height(x, z), rough: (x, z) => me.rough(x, z), blocked: (x, z) => me.solid(x, z),
      refresh: () => undefined, follow: () => undefined, underWheels: (x, z) => me.underWheels(x, z),
    };
  }
}
