/** On the rope of a friend's jetski: the offer on the screen, and the jetski in place of the wakeboard boat. */
import * as THREE from "three";
import type { WakeBoatPose } from "../../../shared/src/index.ts";
import { WAKE_WATER_Y, type WakeBoatController, type WakeBoatState } from "./wakeboardBoat.ts";
import { wrapAngle } from "./wakeboardDrive.ts";
import "./carService.css";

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
