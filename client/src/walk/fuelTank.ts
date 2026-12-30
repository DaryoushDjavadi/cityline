/** What is in the tank of each own car, remembered on this device. */
import { CANISTER_LITRES, TANK_LITRES, TANK_LOW, TANK_RANGE } from "../../../shared/src/fuel.ts";

const KEY = "cityline-tank";
interface Tank { level: number; /** The red canister in the boot is full. */ can: boolean }

export class FuelTank {
  private tanks: Record<string, Tank> = {};
  private saved = 0;
  private car = "0";

  constructor(private readonly store: Pick<Storage, "getItem" | "setItem"> | null) {
    try {
      const raw: unknown = JSON.parse(store?.getItem(KEY) ?? "{}");
      for (const [car, tank] of Object.entries((raw ?? {}) as Record<string, Partial<Tank>>)) {
        if (typeof tank?.level === "number" && tank.level >= 0 && tank.level <= 1) this.tanks[car] = { level: tank.level, can: tank.can !== false };
      }
    } catch {
      // unreadable: all tanks are full
    }
  }

  /** Gets into this car. */
  enter(car: number): void {
    this.save();
    this.car = String(car);
    this.tanks[this.car] ??= { level: 1, can: true };
    this.saved = this.level;
  }

  private get tank(): Tank { return (this.tanks[this.car] ??= { level: 1, can: true }); }
  get level(): number { return this.tank.level; }
  get can(): boolean { return this.tank.can; }
  get low(): boolean { return this.level <= TANK_LOW; }
  get empty(): boolean { return this.level <= 0; }
  /** Litres that still fit in. */
  get room(): number { return (1 - this.level) * TANK_LITRES; }

  /** Driven so far, with the pedal pressed 0 … 1. */
  use(way: number, gas: number): void {
    const { tank } = this;
    if (tank.level <= 0) return;
    tank.level = Math.max(0, tank.level - (way * (0.6 + 0.4 * Math.min(1, Math.abs(gas)))) / TANK_RANGE);
    if (this.saved - tank.level > 0.01 || tank.level === 0) this.save();
  }

  fill(level = 1): void {
    this.tank.level = Math.max(this.tank.level, Math.min(1, level));
    if (this.tank.level >= 1) this.tank.can = true;
    this.save();
  }

  pour(): boolean {
    if (!this.tank.can) return false;
    this.tank.can = false;
    this.tank.level = Math.min(1, this.tank.level + CANISTER_LITRES / TANK_LITRES);
    this.save();
    return true;
  }

  save(): void {
    this.saved = this.level;
    try {
      this.store?.setItem(KEY, JSON.stringify(this.tanks));
    } catch {
      // storage blocked: it counts until the page closes
    }
  }
}
