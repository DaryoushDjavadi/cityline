import * as THREE from "three";
import { cellCoords, cellToWorld, cityGroundY, type CityState, type DeliveryEvent } from "../../../shared/src/index.ts";

const MAX_ACTIVE = 3;
const MIN_GAP_MS = 450;
const LIFETIME_MS = 2300;

const proj = new THREE.Vector3();

/**
 * 0.147: Crisp Parkschild screen-space floating popups when Spedition trucks complete deliveries
 * (e.g. "+180 € · +3 Holz"), throttled so the player feels the working logistics without clutter.
 */
export class DeliveryPopups {
  private readonly host: HTMLDivElement;
  private lastSpawnAt = 0;
  private active = 0;

  constructor(container: HTMLElement) {
    this.host = document.createElement("div");
    this.host.className = "cl-delivery-popups";
    this.host.setAttribute("aria-hidden", "true");
    container.appendChild(this.host);
  }

  spawn(city: CityState, camera: THREE.Camera, event: DeliveryEvent): void {
    const now = performance.now();
    if (this.active >= MAX_ACTIVE || now - this.lastSpawnAt < MIN_GAP_MS) return;

    const { x, y } = cellCoords(city, event.cell);
    const world = cellToWorld(city, x, y);
    const gy = cityGroundY(city, world.x, world.z);
    proj.set(world.x, gy + 6.5, world.z);
    proj.project(camera);
    // Skip if behind camera or off screen
    if (proj.z > 1 || proj.z < -1 || proj.x < -1.12 || proj.x > 1.12 || proj.y < -0.96 || proj.y > 0.96) return;

    const vw = window.innerWidth || 375;
    const vh = window.innerHeight || 812;
    const sx = Math.max(84, Math.min(vw - 84, (proj.x * 0.5 + 0.5) * vw));
    const sy = Math.max(86, Math.min(vh - 150, (-proj.y * 0.5 + 0.5) * vh));

    const el = document.createElement("div");
    el.className = `cl-delivery-pop cl-delivery-pop--${event.cargo}`;
    el.style.left = `${Math.round(sx)}px`;
    el.style.top = `${Math.round(sy)}px`;

    const money = `+${Math.round(event.payout).toLocaleString("de-DE")} €`;
    const extra = event.bonusAmount > 0 ? ` · +${event.bonusAmount} ${event.bonusUnit}` : "";
    el.textContent = `${money}${extra}`;

    this.host.appendChild(el);
    this.active += 1;
    this.lastSpawnAt = now;

    window.setTimeout(() => {
      el.remove();
      this.active = Math.max(0, this.active - 1);
    }, LIFETIME_MS);
  }

  clear(): void {
    this.host.innerHTML = "";
    this.active = 0;
  }
}
