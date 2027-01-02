/** On the rope of a friend's jetski: the offer on the screen, and the jetski in place of the wakeboard boat. */
import * as THREE from "three";
import type { WakeBoatPose } from "../../../shared/src/index.ts";
import { WAKE_WATER_Y, type WakeBoatController, type WakeBoatState } from "./wakeboardBoat.ts";
import { wrapAngle } from "./wakeboardDrive.ts";

/** A jetski as it is at this moment. */
export interface JetLead { id: string; name: string; x: number; y: number; z: number; yaw: number; speed: number }

export interface JetTowHost {
  /** The closest jetski of a friend within reach of a throw. */
  near(x: number, z: number): JetLead | null;
  at(id: string): JetLead | null;
}

/** Where the rope is tied, behind the seat. */
export function jetHook(lead: { x: number; y: number; z: number; yaw: number }, out: THREE.Vector3): THREE.Vector3 {
  return out.set(lead.x - Math.sin(lead.yaw) * 1.3, lead.y + 0.62, lead.z - Math.cos(lead.yaw) * 1.3);
}

/** In front of the chest, towards the rope: there the surfer holds the handle. */
export function ropeHand(board: { x: number; y: number; z: number }, hook: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  out.set(board.x, board.y + 1.02, board.z);
  return out.lerp(hook, Math.min(1, 0.6 / (out.distanceTo(hook) || 1)));
}

/** What the sea does to a board on the rope: up the face, off its back into the air, and the white water hits. */
export class TowedBoard {
  y = NaN;
  vy = 0;
  air = false;
  /** Seconds the white water has been beating on it. */
  beaten = 0;
  private hitWait = 0;

  reset(): void {
    this.y = NaN;
    this.vy = this.beaten = this.hitWait = 0;
    this.air = false;
  }

  /**
   * `foam` 0..1 white water under the board, `rel` place on the wave (0 = crest), `high` its height there in metres,
   * `against` 1 = straight into the wave … -1 = with it, `ease` > 1 forgives more.
   */
  step(dt: number, water: number, foam: number, rel: number, high: number, against: number, ducked: boolean, ease = 1): "" | "jump" | "land" | "hit" | "thrown" {
    this.hitWait -= dt;
    if (!Number.isFinite(this.y)) this.y = water;
    const before = this.y;
    let event: "" | "jump" | "land" | "hit" | "thrown" = "";
    if (this.air) {
      this.vy -= 9.2 * dt;
      this.y += this.vy * dt;
      if (this.y <= water) {
        event = this.vy < -2.5 ? "land" : "";
        this.y = water;
        this.air = false;
        this.vy = 0;
      }
    } else {
      // The water falls away behind the crest faster than the board can
      const fall = this.vy - 9.2 * dt;
      if (this.vy > 1.4 && water < before + fall * dt - 0.002) {
        this.air = true;
        this.vy = Math.min(6.5, fall);
        this.y = before + this.vy * dt;
        return "jump";
      }
      this.y = water;
      this.vy = Math.max(-8, Math.min(6.5, (water - before) / Math.max(dt, 0.001)));
    }
    const breaking = foam > 0.45 && rel > -2.6 && rel < 1.1 && high > 0.35 && this.y < water + 0.5;
    if (!breaking || against < -0.35) {
      this.beaten = Math.max(0, this.beaten - dt * 0.8);
      return event;
    }
    // Knees bent, the board takes a lot more; a small one only shakes it
    this.beaten += dt * foam * Math.min(2.2, high) * (0.7 + 0.5 * Math.max(0, against)) * (ducked ? 0.4 : 1);
    if (this.beaten > 0.62 * ease) return "thrown";
    if (this.hitWait > 0) return event;
    this.hitWait = 0.7;
    return "hit";
  }
}

/** "An die Leine" while a jetski is close, "Loslassen" while hanging on. */
export class JetTowCard {
  private card: HTMLElement | null = null;
  private shown = "";

  /** `ready`: the wave is there, now is the moment to let go. */
  show(state: "" | "offer" | "on", name: string, ready: boolean, act: () => void): void {
    const key = state && `${state} ${name}`;
    if (key !== this.shown) {
      this.shown = key;
      this.card?.remove();
      this.card = null;
      if (!key) return;
      this.card = document.createElement("div");
      this.card.className = "pt-card jet-card";
      const button = document.createElement("button");
      button.type = "button";
      const text = document.createElement("b");
      text.textContent = state === "offer" ? `An die Leine von ${name}` : "Leine loslassen";
      const hint = document.createElement("kbd");
      hint.textContent = state === "offer" ? "F" : "X";
      text.append(hint);
      button.append(text);
      button.addEventListener("click", () => { button.blur(); act(); });
      this.card.append(button);
      document.body.append(this.card);
    }
    this.card?.classList.toggle("ready", ready);
  }

  hide(): void { this.show("", "", false, () => {}); }
}

/** The jetski pulls the wakeboard: same rope and same wake, only without the boat. */
export class JetBoatController implements WakeBoatController {
  readonly state: WakeBoatState;
  readonly freeDrive = true;
  lost = false;

  constructor(readonly id: string, private readonly live: (id: string) => JetLead | null, from: WakeBoatPose) {
    this.state = { x: from.x, y: WAKE_WATER_Y, z: from.z, yaw: from.yaw, speed: from.speed, turnRate: 0, roll: 0, pitch: 0, towerWorld: new THREE.Vector3() };
    this.step(0.016);
  }

  step(dt: number): WakeBoatState {
    const s = this.state;
    const lead = this.live(this.id);
    this.lost = !lead;
    if (lead) {
      const turn = wrapAngle(lead.yaw - s.yaw) / Math.max(dt, 0.005);
      s.turnRate += (Math.max(-2.5, Math.min(2.5, turn)) - s.turnRate) * Math.min(1, dt * 8);
      s.x = lead.x;
      s.z = lead.z;
      s.yaw = lead.yaw;
      s.speed += (Math.abs(lead.speed) - s.speed) * Math.min(1, dt * 6);
    } else {
      s.speed *= Math.exp(-dt * 2);
      s.turnRate = 0;
    }
    s.y = WAKE_WATER_Y;
    jetHook(s, s.towerWorld);
    return s;
  }
}
