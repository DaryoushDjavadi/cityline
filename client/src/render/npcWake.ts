/** A boat out for a ride with a wakeboarder behind it: carves over the wake, jumps, falls and is picked up again. */
import { AutoLoopBoatController, WAKE_WATER_Y, type WakeBoatState } from "../walk/wakeboardBoat.ts";
import { BoatFloat, type Swell } from "../walk/boatFloat.ts";
import { WakeTrail, wakeCrestOffset } from "../walk/wakeTrail.ts";

const ROPE = 13.5;
const GRAVITY = 9.8;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export class WakeCrew {
  readonly boat: AutoLoopBoatController;
  readonly trail = new WakeTrail();
  /** How the boat lies on the surf waves. */
  readonly hull = new BoatFloat();
  readonly rider = { x: 0, y: WAKE_WATER_Y, z: 0, yaw: 0, lean: 0, vy: 0, air: false, airTime: 0, spin: 0, spinRate: 0, flip: 0, grab: false, down: false, stand: 1, splash: 0 };
  private time = 0;
  private lateral = 0;
  private side = 0;
  private dice = 7;
  private left = 0;
  private trick = 0;
  private roll = (): number => {
    this.dice = (Math.imul(this.dice, 1664525) + 1013904223) >>> 0;
    return this.dice / 4294967296;
  };

  constructor(loop: { x: number; z: number }[], private readonly swell: Swell = () => 0) {
    this.boat = new AutoLoopBoatController(loop, 13.5);
    this.trail.swell = swell;
    this.trail.reset(this.boat.state);
  }

  get state(): WakeBoatState {
    return this.boat.state;
  }

  step(dt: number): void {
    this.time += dt;
    const boat = this.boat.step(dt, this.time);
    this.hull.step(boat.x, boat.z, boat.yaw, dt, this.swell);
    boat.y += this.hull.lift;
    boat.towerWorld.y += this.hull.lift;
    this.trail.update(boat, dt, this.time);
    const r = this.rider;
    r.splash = 0;
    // The place behind the boat, on the way it really came
    const { history } = this.trail;
    const head = history[0]!.dist;
    let i = 1;
    while (i < history.length - 2 && head - history[i + 1]!.dist < ROPE - 2.2) i += 1;
    const a = history[i]!;
    const b = history[i + 1]!;
    const t = clamp((head - (ROPE - 2.2) - a.dist) / Math.min(-1e-3, b.dist - a.dist), 0, 1);
    const cx = a.x + (b.x - a.x) * t;
    const cz = a.z + (b.z - a.z) * t;

    if (r.down) {
      this.left -= dt;
      r.stand = Math.max(0, r.stand - dt * 2);
      r.y = WAKE_WATER_Y + this.swell(r.x, r.z) - 0.3 + Math.sin(this.time * 1.6) * 0.05;
      // The boat comes round again and takes them along
      if (this.left <= 0 && Math.hypot(cx - r.x, cz - r.z) < 8 && Math.abs((r.x - cx) * Math.sin(a.yaw) + (r.z - cz) * Math.cos(a.yaw)) < 0.6) {
        r.down = false;
        this.lateral = (r.x - cx) * Math.cos(a.yaw) - (r.z - cz) * Math.sin(a.yaw);
        r.splash = 20;
      }
      return;
    }
    r.stand = Math.min(1, r.stand + dt * 1.1);
    const swing = this.time * 0.85;
    // Sometimes only inside the wake, mostly out over the lip and back
    const goal = Math.sin(swing) * (wakeCrestOffset(ROPE - 2.2) + 0.9 + 1.7 * Math.sin(this.time * 0.17)) * r.stand;
    const drift = goal - this.lateral;
    this.lateral += clamp(drift * dt * 5, -8 * dt, 8 * dt);
    r.x = cx + Math.cos(a.yaw) * this.lateral;
    r.z = cz - Math.sin(a.yaw) * this.lateral;
    r.yaw = a.yaw + clamp(Math.cos(swing) * 0.5, -0.6, 0.6);
    const wake = this.trail.sampleAt(r.x, r.z, boat);
    const water = WAKE_WATER_Y + wake.height + this.swell(r.x, r.z);
    const outside = Math.abs(wake.lateralOffset) > wake.crestOffset ? 1 : 0;
    if (r.air) {
      r.airTime += dt;
      r.vy -= GRAVITY * dt;
      r.y += r.vy * dt;
      r.spin += r.spinRate * dt;
      if (this.trick === 1) r.flip = Math.min(1, r.airTime / 0.85);
      if (r.y <= water && (r.vy < 0 || r.y < water - 0.3)) {
        r.air = false;
        r.y = water;
        r.spin = 0;
        r.spinRate = 0;
        r.flip = 0;
        r.grab = false;
        r.splash = 14;
        if (this.roll() < (this.trick === 1 ? 0.2 : 0.07)) {
          r.down = true;
          r.splash = 40;
          this.left = 4;
        }
      }
    } else {
      r.y = Math.max(water - 0.1, r.y + (water - r.y) * (1 - Math.exp(-dt * 16)));
      if (outside !== this.side && r.stand > 0.95 && this.roll() < 0.62) {
        // Over the lip: the wake throws the rider up
        r.air = true;
        r.airTime = 0;
        r.vy = 4.3 + this.roll() * 0.9;
        this.trick = Math.floor(this.roll() * 4);
        r.spinRate = this.trick === 2 ? (this.roll() < 0.5 ? -7 : 7) : 0;
        r.grab = this.trick === 3;
        r.splash = 12;
      }
    }
    this.side = outside;
    r.lean = r.air ? 0 : clamp(Math.cos(swing) * 0.75, -0.8, 0.8);
  }
}
