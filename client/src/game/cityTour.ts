/**
 * Stadtrundfahrt: the camera drives along the streets by itself and now and then circles a sight.
 * It steers the ordinary map camera, so everything else in the game stays as it is. Any touch ends it.
 */
import { CELL_SIZE, cellToWorld, cellCoords, isRoad, ServiceKind, type CityState } from "../../../shared/src/index.ts";
import { roadCellNear, roadNeighbours } from "../walk/chase.ts";

export interface TourView { x: number; z: number; azimuth: number; distance: number; polar: number }

const SPEED = 9;
const DRIVE = 26;
const LOOK = 13;
const SIGHTS: ReadonlySet<number> = new Set([ServiceKind.CityHall, ServiceKind.Wheel, ServiceKind.Tower, ServiceKind.Harbor, ServiceKind.Airport, ServiceKind.Seaworld, ServiceKind.Tierpark, ServiceKind.Skatepark]);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class CityTour {
  view: TourView | null = null;
  private from = -1;
  private to = -1;
  private left = 0;
  private yaw = 0;
  private spot: { x: number; z: number } | null = null;
  private seen: number[] = [];
  private lead = { x: 0, z: 0 };

  get active(): boolean {
    return this.view !== null;
  }

  /** From the street nearest to where one looks; false = there is no street. */
  start(city: CityState, at: TourView): boolean {
    let cell = roadCellNear(city, at.x, at.z, 24);
    if (cell < 0) cell = city.roads.findIndex((_, i) => isRoad(city, i));
    if (cell < 0) return false;
    this.view = { ...at };
    this.from = cell;
    this.to = cell;
    this.yaw = wrap(at.azimuth + Math.PI);
    const { x, y } = cellCoords(city, cell);
    this.lead = { ...cellToWorld(city, x, y) };
    this.spot = null;
    this.left = DRIVE;
    this.seen = [];
    return true;
  }

  stop(): void {
    this.view = null;
  }

  step(dt: number, city: CityState): void {
    const { view } = this;
    if (!view) return;
    this.left -= dt;
    if (this.left <= 0) {
      if (this.spot) { this.spot = null; this.left = DRIVE; }
      else {
        this.spot = this.sight(city);
        this.left = this.spot ? LOOK : DRIVE;
      }
    }
    if (!this.spot) this.drive(dt, city);
    const goal: TourView = this.spot
      ? { ...this.spot, azimuth: view.azimuth + dt * 0.22, distance: 52, polar: 1.02 }
      : { x: this.lead.x, z: this.lead.z, azimuth: this.yaw + Math.PI, distance: 21, polar: 1.18 };
    const near = Math.hypot(goal.x - view.x, goal.z - view.z);
    // Round corners and on the way to somewhere it rises above the roofs, or it would swing through the houses
    const lift = Math.min(1, Math.max(this.spot ? 0 : Math.abs(wrap(goal.azimuth - view.azimuth)) / 0.8, (near - 12) / 30));
    if (lift > 0) {
      goal.distance = Math.max(goal.distance, 21 + 26 * lift);
      goal.polar = Math.min(goal.polar, 1.18 - 0.56 * lift);
    }
    // Far away it glides over, on the street it keeps close to the lead
    const go = 1 - Math.exp(-dt * (near > 30 ? 0.9 : 1.6));
    const zoom = 1 - Math.exp(-dt * (goal.polar < view.polar ? 2.4 : 0.7));
    view.x += (goal.x - view.x) * go;
    view.z += (goal.z - view.z) * go;
    view.azimuth = this.spot ? goal.azimuth : wrap(view.azimuth + wrap(goal.azimuth - view.azimuth) * (1 - Math.exp(-dt * 1.3)));
    view.distance += (goal.distance - view.distance) * zoom;
    view.polar += (goal.polar - view.polar) * zoom;
  }

  /** The point ahead that the camera follows, from one piece of road to the next. */
  private drive(dt: number, city: CityState): void {
    if (this.to < 0 || !isRoad(city, this.to)) {
      this.to = this.from = roadCellNear(city, this.lead.x, this.lead.z, 24);
      if (this.to < 0) return this.stop();
    }
    let way = SPEED * dt;
    for (let guard = 0; guard < 8 && way > 0; guard += 1) {
      const { x, y } = cellCoords(city, this.to);
      const goal = cellToWorld(city, x, y);
      const far = Math.hypot(goal.x - this.lead.x, goal.z - this.lead.z);
      if (far > way) {
        this.lead.x += ((goal.x - this.lead.x) / far) * way;
        this.lead.z += ((goal.z - this.lead.z) / far) * way;
        this.yaw = Math.atan2(goal.x - this.lead.x, goal.z - this.lead.z);
        return;
      }
      this.lead = { ...goal };
      way -= far;
      const next = this.next(city);
      if (next < 0) return;
      this.from = this.to;
      this.to = next;
    }
  }

  /** Not back, rather somewhere new, rather straight on. */
  private next(city: CityState): number {
    this.seen.push(this.to);
    if (this.seen.length > 400) this.seen.shift();
    const all = roadNeighbours(city, this.to);
    if (all.length === 0) return -1;
    const on = this.to + (this.to - this.from);
    const worth = (cell: number): number => (cell === this.from ? -9 : 0) - this.seen.filter((old) => old === cell).length * 2 + (cell === on ? 1.4 : 0) + Math.random();
    return all.map((cell) => [worth(cell), cell] as const).sort((a, b) => b[0] - a[0])[0]![1];
  }

  /** Something worth seeing not too far away, another one each time. */
  private sight(city: CityState): { x: number; z: number } | null {
    const all: { x: number; z: number; far: number }[] = [];
    for (let cell = 0; cell < city.services.length; cell += 1) {
      if (!SIGHTS.has(city.services[cell]!)) continue;
      const { x, y } = cellCoords(city, cell);
      const at = cellToWorld(city, x, y);
      all.push({ x: at.x, z: at.z, far: Math.hypot(at.x - this.lead.x, at.z - this.lead.z) });
    }
    const near = all.filter(({ far }) => far < CELL_SIZE * 40 && far > CELL_SIZE * 2);
    const pick = near[Math.floor(Math.random() * near.length)];
    return pick ? { x: pick.x, z: pick.z } : null;
  }
}
