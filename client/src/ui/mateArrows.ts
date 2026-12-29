/** Friends outside the picture while riding or walking: a small arrow at the edge with name and distance. */
import * as THREE from "three";
import "./mateArrows.css";

export interface ArrowMate { id: string; name: string; color: string; x: number; y: number; z: number; /** Also marked while it is in the picture. */ pin?: boolean }

interface Arrow { el: HTMLElement; tip: HTMLElement; far: HTMLElement; text: string }

const EDGE = 34;
const NEAR = 12;

export class MateArrows {
  private readonly arrows = new Map<string, Arrow>();
  private readonly spot = new THREE.Vector3();

  update(mates: readonly ArrowMate[], camera: THREE.PerspectiveCamera, width: number, height: number): void {
    if (mates.length === 0 && this.arrows.size === 0) return;
    const seen = new Set<string>();
    for (const mate of mates) {
      const far = Math.hypot(mate.x - camera.position.x, mate.y - camera.position.y, mate.z - camera.position.z);
      const local = this.spot.set(mate.x, mate.y + 1.2, mate.z).applyMatrix4(camera.matrixWorldInverse);
      const behind = local.z > -0.1;
      const [lx, ly] = [local.x, local.y];
      local.applyMatrix4(camera.projectionMatrix);
      const inside = !behind && Math.abs(local.x) < 0.96 && Math.abs(local.y) < 0.96;
      if (!mate.pin && (far < NEAR || inside)) continue;
      seen.add(mate.id);
      const [px, py] = [(local.x + 1) * width / 2, (1 - local.y) * height / 2];
      let dx = behind ? lx : local.x * width;
      let dy = behind ? Math.max(0.35 * Math.abs(lx), -ly) : -local.y * height;
      const long = Math.hypot(dx, dy) || 1;
      dx /= long;
      dy /= long;
      // As far as the edge of the picture lets it, above the sticks and below the display at the top
      const reach = Math.min((width / 2 - EDGE) / Math.max(1e-3, Math.abs(dx)), (height * 0.27) / Math.max(1e-3, Math.abs(dy)));
      const arrow = this.arrows.get(mate.id) ?? this.make(mate);
      if (inside) {
        arrow.el.style.transform = `translate(${px.toFixed(1)}px, ${Math.max(60, py).toFixed(1)}px)`;
        arrow.tip.style.transform = "rotate(1.571rad)";
      } else {
        arrow.el.style.transform = `translate(${(width / 2 + dx * reach).toFixed(1)}px, ${(height * 0.45 + dy * reach).toFixed(1)}px)`;
        arrow.tip.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
      }
      arrow.el.classList.toggle("right", dx > 0);
      const text = far < 1000 ? `${Math.round(far / (far < 100 ? 1 : 10)) * (far < 100 ? 1 : 10)} m` : `${(far / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} km`;
      if (text !== arrow.text) arrow.far.textContent = arrow.text = text;
    }
    for (const [id, arrow] of this.arrows) {
      if (seen.has(id)) continue;
      arrow.el.remove();
      this.arrows.delete(id);
    }
  }

  private make(mate: ArrowMate): Arrow {
    const el = document.createElement("div");
    el.className = "mate-arrow";
    el.setAttribute("aria-hidden", "true");
    el.style.setProperty("--mate", mate.color);
    el.innerHTML = '<svg viewBox="0 0 24 24"><path d="M21 12 5 20l4-8-4-8Z"/></svg><span><b></b><small></small></span>';
    el.querySelector("b")!.textContent = mate.name;
    document.body.append(el);
    const arrow = { el, tip: el.querySelector<HTMLElement>("svg")!, far: el.querySelector<HTMLElement>("small")!, text: "" };
    this.arrows.set(mate.id, arrow);
    return arrow;
  }
}
