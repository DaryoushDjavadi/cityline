import * as THREE from "three";
import { CELL_SIZE, GRID_SIZE } from "../../../shared/src/index.ts";
import { orbitSens, panSens, zoomSens } from "../game/devPrefs.ts";

const HALF = (GRID_SIZE * CELL_SIZE) / 2;
const ROTATE_TAP = 0.18;
/** Closest zoom: street level, houses and residents fill the screen. */
export const MIN_DISTANCE = 6;
/** What the city shows while one walks: as detailed as from this far. */
const WALK_DISTANCE = 10;
export const MAX_DISTANCE = 2800;
/** Below this distance the view flattens towards a side view (Cities: Skylines style). */
const CLOSE_START = 105;
const CLOSE_POLAR = 1.36;
/** Camera never goes below terrain/roofs + this margin. */
const CLEARANCE = 1.1;

export class RtsCamera {
  /** 0.142: calmer telephoto diorama perspective (38° FOV) with less wide-angle distortion. */
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.5, 3600);
  readonly target = new THREE.Vector3(0, 0, 0);
  azimuth = 0.7;
  polar = 0.9;
  distance = 760;
  lookLift = 0;
  private smoothFar: number | null = null;
  /** Bare ground under a world point: what the view looks at. Set by the game. */
  heightAt: ((x: number, z: number) => number) | null = null;
  /** Ground with the buildings on it: the camera itself stays above that. */
  roofAt: ((x: number, z: number) => number) | null = null;

  /** First-person walk ("Zu Fuß"): camera pose set by the walk mode; the orbit state is kept and comes back on exit. */
  walking = false;
  private saved: { x: number; z: number; distance: number; fov: number; near: number } | null = null;
  /** 0.174: Damped ground elevation and camera Y so tilting near hills glides instead of snapping. */
  private smoothGround: number | null = null;
  private smoothCamY: number | null = null;
  private readonly keys = new Set<string>();
  private dragging: "pan" | "orbit" | null = null;
  private dragMoved = false;
  /** Touch needs a small dead-zone so a tap does not count as an orbit drag. */
  private touchDrag = false;
  private armed = false;
  private holdX = 0;
  private holdY = 0;
  private lastX = 0;
  private lastY = 0;
  private viewW = 1;
  private viewH = 1;
  private focusEase: { x: number; z: number; distance: number; polar: number; rate: number; azimuth?: number } | null = null;
  /** Smooth wheel/trackpad zoom: eased towards the goal, keeping the point under the cursor fixed. */
  private zoomGoal: number | null = null;
  /** After letting go the map glides on for a moment: speed of the target and of the angles, per second. */
  private readonly glide = { x: 0, z: 0, azimuth: 0, polar: 0 };
  private movedAt = 0;
  private readonly walkKeys = { x: 0, z: 0, turn: 0 };
  private zoomAnchor: { x: number; y: number; rect: DOMRect } | null = null;
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly hit = new THREE.Vector3();
  private readonly ndc = new THREE.Vector2();
  private readonly raycaster = new THREE.Raycaster();

  resize(width: number, height: number): void {
    this.viewW = Math.max(width, 1);
    this.viewH = Math.max(height, 1);
    this.camera.aspect = this.viewW / this.viewH;
    this.camera.updateProjectionMatrix();
  }

  setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  /** One discrete rotate step for a single Q/E press. */
  nudgeRotate(code: string): void {
    if (code === "KeyQ") this.azimuth += ROTATE_TAP;
    if (code === "KeyE") this.azimuth -= ROTATE_TAP;
  }

  begin(button: number, x: number, y: number, panMode = false, orbitMode = false, touch = false): boolean {
    if (orbitMode && button === 0) this.dragging = "orbit";
    else if (panMode && button === 0) this.dragging = "pan";
    else if (button === 2) this.dragging = "orbit";
    else if (button === 1) this.dragging = "pan";
    else return false;
    this.dragMoved = false;
    this.touchDrag = touch;
    this.armed = !touch;
    this.holdX = 0;
    this.holdY = 0;
    this.lastX = x;
    this.lastY = y;
    this.focusEase = null;
    this.rest();
    return true;
  }

  isDragging(): boolean {
    return this.dragging !== null;
  }

  /** True if the current/last drag actually moved the pointer. */
  didDrag(): boolean {
    return this.dragMoved;
  }

  move(x: number, y: number): void {
    if (!this.dragging) return;
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    this.lastX = x;
    this.lastY = y;
    if (!this.armed) {
      this.holdX += dx;
      this.holdY += dy;
      // ~8 CSS pixels: enough to ignore fat-finger jitter on phones.
      if (Math.hypot(this.holdX, this.holdY) < 8) return;
      this.armed = true;
      this.dragMoved = true;
      // Consume the dead-zone without applying it — avoids a sudden jump.
      return;
    }
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) this.dragMoved = true;
    const before = { x: this.target.x, z: this.target.z, azimuth: this.azimuth, polar: this.polar };
    this.drag(dx, dy);
    this.track(before);
  }

  private drag(dx: number, dy: number): void {
    if (this.dragging === "orbit") {
      if (this.touchDrag) {
        // Screen-relative on phones so large/small screens feel the same; a touch softer than mouse.
        const span = Math.max(280, Math.min(this.viewW, this.viewH));
        const k = orbitSens();
        this.azimuth -= (dx / span) * 2.15 * k;
        this.polar = clamp(this.polar - (dy / span) * 1.3 * k, 0.38, 1.28);
      } else {
        // 0.137: calmer default orbit; Dev-Menü slider on top.
        const k = orbitSens();
        this.azimuth -= dx * 0.005 * k;
        this.polar = clamp(this.polar - dy * 0.003 * k, 0.38, 1.28);
      }
      return;
    }
    this.pan(dx, dy);
  }

  /** How fast the drag is right now, evened out over the last few moves. */
  private track(before: { x: number; z: number; azimuth: number; polar: number }): void {
    const now = performance.now();
    const dt = Math.max(0.004, (now - this.movedAt) / 1000);
    this.movedAt = now;
    if (dt > 0.12) return this.rest();
    const k = Math.min(1, dt * 22);
    const { glide } = this;
    glide.x += ((this.target.x - before.x) / dt - glide.x) * k;
    glide.z += ((this.target.z - before.z) / dt - glide.z) * k;
    glide.azimuth += ((this.azimuth - before.azimuth) / dt - glide.azimuth) * k;
    glide.polar += ((this.polar - before.polar) / dt - glide.polar) * k;
  }

  private rest(): void {
    this.glide.x = this.glide.z = this.glide.azimuth = this.glide.polar = 0;
  }

  end(): void {
    // Held still before letting go: it stays where it is
    if (!this.dragging || performance.now() - this.movedAt > 70) this.rest();
    this.dragging = null;
    this.touchDrag = false;
    this.armed = false;
    this.holdX = 0;
    this.holdY = 0;
  }

  wheel(deltaY: number, clientX?: number, clientY?: number, rect?: DOMRect): void {
    this.focusEase = null;
    this.rest();
    // Mouse notches (~100) and trackpad/pinch deltas (1–10) both scale smoothly; huge deltas are capped.
    const step = clamp(deltaY, -240, 240) * 0.0013 * zoomSens();
    this.zoomGoal = clamp((this.zoomGoal ?? this.distance) * Math.exp(step), MIN_DISTANCE, MAX_DISTANCE);
    this.zoomAnchor = clientX !== undefined && clientY !== undefined && rect ? { x: clientX, y: clientY, rect } : null;
  }

  /** Remaining wheel zoom (for tests / UI); null when settled. */
  zoomTarget(): number | null {
    return this.zoomGoal;
  }

  setDistance(value: number): void {
    this.zoomGoal = null;
    this.distance = clamp(value, MIN_DISTANCE, MAX_DISTANCE);
  }

  /** Two-finger orbit around the focus: yaw and pitch, same clamp as right-drag. */
  orbit(dAzimuth: number, dPolar: number): void {
    this.focusEase = null;
    const k = orbitSens();
    this.azimuth += dAzimuth * k;
    this.polar = clamp(this.polar + dPolar * k, 0.38, 1.28);
  }

  /** 0 when zoomed out, 1 at street level. */
  closeness(): number {
    const t = clamp((CLOSE_START - this.distance) / (CLOSE_START - MIN_DISTANCE), 0, 1);
    return t * t * (3 - 2 * t);
  }

  nudge(dx: number, dy: number): void {
    this.pan(dx, dy);
  }

  /** Back to a view from before, at once: a flight that is still under way ends here. */
  returnTo(x: number, z: number, distance: number): void {
    this.focusEase = null;
    this.zoomGoal = null;
    this.distance = distance;
    this.lookAt(x, z);
  }

  /** Somebody else steers (Stadtrundfahrt). */
  steer(view: { x: number; z: number; azimuth: number; distance: number; polar: number }): void {
    this.focusEase = null;
    this.zoomGoal = null;
    this.rest();
    this.target.x = view.x;
    this.target.z = view.z;
    this.azimuth = view.azimuth;
    this.distance = view.distance;
    this.polar = view.polar;
  }

  lookAt(x: number, z: number): void {
    this.rest();
    const limit = HALF - 40;
    this.target.x = clamp(x, -limit, limit);
    this.target.z = clamp(z, -limit, limit);
  }

  /** Smooth zoom close to a world point (Doppelklick auf Gebäude). */
  /** 0.138.1: a focus or zoom ease is running (the arrival camera then stays out of its way). */
  get easing(): boolean {
    return this.focusEase !== null || (this.zoomGoal ?? null) !== null;
  }

  focusNear(x: number, z: number, distance = 138, polar = 0.72, rate = 7.5, azimuth?: number): void {
    this.rest();
    const limit = HALF - 40;
    this.focusEase = {
      x: clamp(x, -limit, limit),
      z: clamp(z, -limit, limit),
      distance: clamp(distance, MIN_DISTANCE, MAX_DISTANCE),
      polar,
      rate,
      ...(azimuth === undefined ? {} : { azimuth }),
    };
  }

  /** Slide gently, without zooming or turning, until the point lies between these heights of the screen (-1…1). */
  keepInSight(point: THREE.Vector3, low: number, high: number): void {
    const p = point.clone().project(this.camera);
    const off = p.y < low ? p.y - low : p.y > high ? p.y - high : 0;
    if (off === 0) return;
    const dy = (off * this.distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / Math.cos(this.polar);
    this.focusNear(this.target.x - Math.sin(this.azimuth) * dy, this.target.z - Math.cos(this.azimuth) * dy, this.distance, this.polar);
  }

  /** Move so that all points are seen inside `free` (screen part not covered by panels, in -1…1). */
  frame(points: readonly THREE.Vector3[], free: { left: number; right: number; bottom: number; top: number }, from = 130, polar = 0.72, precise = false): void {
    const { target, camera } = this;
    const before = { x: target.x, z: target.z, distance: this.distance, polar: this.polar, ground: this.smoothGround, far: this.smoothFar, camY: this.smoothCamY };
    const p = new THREE.Vector3();
    target.x = points.reduce((sum, q) => sum + q.x, 0) / points.length;
    target.z = points.reduce((sum, q) => sum + q.z, 0) / points.length;
    this.polar = polar;
    for (this.distance = from; this.distance < 900; this.distance *= 1.12) {
      let fits = false;
      for (let round = 0; round < (precise ? 12 : 4) && !fits; round += 1) {
        this.pose(0);
        camera.updateMatrixWorld(true);
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const q of points) {
          p.copy(q).project(camera);
          x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
          y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
        }
        fits = round > 1 && x0 >= free.left && x1 <= free.right && y0 >= free.bottom && y1 <= free.top;
        if (fits || (!precise && (x1 - x0 > free.right - free.left || y1 - y0 > free.top - free.bottom))) break;
        if (precise && round >= 3 && (x1 - x0 > (free.right - free.left) * 1.02 || y1 - y0 > (free.top - free.bottom) * 1.02)) break;
        const reach = this.distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const dx = ((x0 + x1) / 2 - (free.left + free.right) / 2) * reach * camera.aspect;
        const dy = ((y0 + y1) / 2 - (free.bottom + free.top) / 2) * reach / Math.cos(this.polar);
        target.x += Math.cos(this.azimuth) * dx - Math.sin(this.azimuth) * dy;
        target.z += -Math.sin(this.azimuth) * dx - Math.cos(this.azimuth) * dy;
      }
      if (fits) break;
    }
    // No room at all (tiny window): the usual distance, centred
    if (this.distance >= 900) this.distance = 320;
    const goal = { x: target.x, z: target.z, distance: this.distance };
    target.x = before.x;
    target.z = before.z;
    this.distance = before.distance;
    this.polar = before.polar;
    this.pose(0);
    this.smoothGround = before.ground;
    this.smoothFar = before.far;
    this.smoothCamY = before.camY;
    this.focusNear(goal.x, goal.z, goal.distance, polar);
  }

  /** Wide overview of the island, used when a level starts. */
  resetOverview(): void {
    this.focusEase = null;
    this.target.set(18, 0, 36);
    this.azimuth = 0.58;
    this.polar = 0.96;
    this.lookLift = 5;
    this.distance = 262;
  }

  /** Eye-height pose: yaw 0 looks along −z, positive pitch looks up. The target follows so the city's detail and sound follow too. */
  setWalkPose(x: number, y: number, z: number, yaw: number, pitch: number, fovOverride?: number, roll = 0): void {
    if (!this.saved) {
      this.saved = { x: this.target.x, z: this.target.z, distance: this.distance, fov: this.camera.fov, near: this.camera.near };
      this.walking = true;
      this.zoomGoal = null;
      this.focusEase = null;
      this.dragging = null;
    }
    const wantFov = fovOverride ?? (this.camera.aspect < 0.8 ? 78 : 70);
    if (Math.abs(this.camera.fov - wantFov) > 0.05 || Math.abs(this.camera.near - 0.08) > 0.005) {
      this.camera.fov = wantFov;
      this.camera.near = 0.08;
      this.camera.far = 3600;
      this.camera.updateProjectionMatrix();
    }
    this.target.set(x, 0, z);
    this.distance = WALK_DISTANCE;
    this.camera.position.set(x, y, z);
    this.camera.up.set(0, 1, 0);
    const cp = Math.cos(pitch);
    this.camera.lookAt(x - Math.sin(yaw) * cp, y + Math.sin(pitch), z - Math.cos(yaw) * cp);
    if (Math.abs(roll) > 0.0005) {
      this.camera.rotateZ(roll);
    }
  }

  /** Back to the orbit camera exactly where it was. */
  endWalk(): void {
    const saved = this.saved;
    this.saved = null;
    this.walking = false;
    this.camera.up.set(0, 1, 0);
    if (!saved) return;
    this.target.set(saved.x, 0, saved.z);
    this.distance = saved.distance;
    this.camera.fov = saved.fov;
    this.camera.near = saved.near;
    this.camera.far = 3600 + Math.max(0, this.distance - 1350) * 2.4;
    this.camera.updateProjectionMatrix();
    this.smoothGround = null;
    this.smoothFar = null;
    this.smoothCamY = null;
  }

  update(dt: number): void {
    if (this.walking) return;
    if (this.zoomGoal !== null) {
      const anchor = this.zoomAnchor;
      const before = anchor ? this.groundPoint(anchor.x, anchor.y, anchor.rect) : null;
      const ease = dt > 0 ? 1 - Math.exp(-dt * 12) : 1;
      this.distance += (this.zoomGoal - this.distance) * ease;
      if (Math.abs(this.zoomGoal - this.distance) < Math.max(0.02, this.distance * 0.002)) {
        this.distance = this.zoomGoal;
        this.zoomGoal = null;
      }
      if (before && anchor) {
        this.pose();
        this.camera.updateMatrixWorld(true);
        const after = this.groundPoint(anchor.x, anchor.y, anchor.rect);
        if (after) {
          this.target.x += before.x - after.x;
          this.target.z += before.z - after.z;
        }
      }
    }
    if (this.focusEase) {
      const ease = 1 - Math.exp(-dt * this.focusEase.rate);
      this.target.x += (this.focusEase.x - this.target.x) * ease;
      this.target.z += (this.focusEase.z - this.target.z) * ease;
      this.distance += (this.focusEase.distance - this.distance) * ease;
      this.polar += (this.focusEase.polar - this.polar) * ease;
      if (this.focusEase.azimuth !== undefined) {
        const turn = this.focusEase.azimuth - this.azimuth;
        this.azimuth += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
      }
      if (
        Math.hypot(this.focusEase.x - this.target.x, this.focusEase.z - this.target.z) < 0.4
        && Math.abs(this.focusEase.distance - this.distance) < 0.6
      ) {
        this.target.x = this.focusEase.x;
        this.target.z = this.focusEase.z;
        this.distance = this.focusEase.distance;
        this.focusEase = null;
      }
    }

    const { glide, walkKeys } = this;
    if (!this.dragging && (glide.x || glide.z || glide.azimuth || glide.polar)) {
      const most = this.distance * 2.4;
      const fast = Math.hypot(glide.x, glide.z);
      const cut = fast > most ? most / fast : 1;
      this.target.x += glide.x * cut * dt;
      this.target.z += glide.z * cut * dt;
      this.azimuth += clamp(glide.azimuth, -3, 3) * dt;
      this.polar += clamp(glide.polar, -2, 2) * dt;
      const slow = Math.exp(-dt * 6.5);
      glide.x *= slow; glide.z *= slow; glide.azimuth *= slow; glide.polar *= slow;
      if (fast < this.distance * 0.004 && Math.abs(glide.azimuth) + Math.abs(glide.polar) < 0.01) this.rest();
    }
    const soft = 1 - Math.exp(-dt * 11);
    const turn = (this.keys.has("KeyQ") ? 1 : 0) - (this.keys.has("KeyE") ? 1 : 0);
    walkKeys.turn += (turn * 0.95 - walkKeys.turn) * soft;
    if (turn === 0 && Math.abs(walkKeys.turn) < 0.004) walkKeys.turn = 0;
    this.azimuth += walkKeys.turn * dt;

    const forwardX = -Math.sin(this.azimuth);
    const forwardZ = -Math.cos(this.azimuth);
    const rightX = Math.cos(this.azimuth);
    const rightZ = -Math.sin(this.azimuth);
    let x = 0;
    let z = 0;
    if (this.keys.has("KeyW")) {
      x += forwardX;
      z += forwardZ;
    }
    if (this.keys.has("KeyS")) {
      x -= forwardX;
      z -= forwardZ;
    }
    if (this.keys.has("KeyD")) {
      x += rightX;
      z += rightZ;
    }
    if (this.keys.has("KeyA")) {
      x -= rightX;
      z -= rightZ;
    }
    // Keys start and stop softly
    const length = Math.hypot(x, z) || 1;
    walkKeys.x += (x / length - walkKeys.x) * soft;
    walkKeys.z += (z / length - walkKeys.z) * soft;
    if (x === 0 && z === 0 && Math.hypot(walkKeys.x, walkKeys.z) < 0.004) walkKeys.x = walkKeys.z = 0;
    this.target.x += walkKeys.x * this.distance * 0.62 * dt;
    this.target.z += walkKeys.z * this.distance * 0.62 * dt;

    this.pose(dt);
  }

  /** Places the camera: orbit pose, flatter and lower close up, smoothly cushioned above terrain. */
  private pose(dt = 0): void {
    const limit = HALF - 40;
    this.target.x = clamp(this.target.x, -limit, limit);
    this.target.z = clamp(this.target.z, -limit, limit);
    this.polar = clamp(this.polar, 0.38, 1.28);

    const close = this.closeness();
    const polar = this.polar + (Math.max(this.polar, CLOSE_POLAR) - this.polar) * close;
    const rawGround = this.heightAt ? this.heightAt(this.target.x, this.target.z) : 0;
    if (this.smoothGround === null || dt <= 0) this.smoothGround = rawGround;
    else this.smoothGround += (rawGround - this.smoothGround) * (1 - Math.exp(-Math.min(dt, 0.1) * 11));
    const ground = this.smoothGround;
    // Up close we look at street/eye level of the ground under the target, not at y=0.
    // Further out the view rises with the mountains, evened out over what is on screen; flat towns keep the plain lift.
    const far = close < 1 ? this.farLook(dt) : 0;
    const lookY = far + (groundEye(ground) - far) * close;
    this.ground.constant = -lookY;
    const height = Math.cos(polar);
    const ring = Math.sin(polar);
    const rawCamY = lookY + this.distance * height;
    const camX = this.target.x + this.distance * ring * Math.sin(this.azimuth);
    const camZ = this.target.z + this.distance * ring * Math.cos(this.azimuth);
    let desiredCamY = rawCamY;
    let hardFloor = -Infinity;
    if (this.heightAt) {
      const terrainH = this.heightAt(camX, camZ);
      desiredCamY = softMax(rawCamY, this.roofHeight(camX, camZ, terrainH) + CLEARANCE, 2.4);
      // Only the ground itself is hard. Roofs lift the camera softly, otherwise it jumps at every house wall.
      hardFloor = terrainH + 0.9;
    }
    if (this.smoothCamY === null || dt <= 0) {
      this.smoothCamY = desiredCamY;
    } else {
      const alpha = 1 - Math.exp(-Math.min(dt, 0.1) * 15);
      this.smoothCamY += (desiredCamY - this.smoothCamY) * alpha;
    }
    const camY = Math.max(this.smoothCamY, hardFloor);
    this.smoothCamY = camY;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.target.x, lookY, this.target.z);
    // Near plane follows the zoom so nothing close is cut off; far stays for the sky dome, and from very high
    // up both move out together: the sea reaches the horizon and depth stays exact.
    const high = Math.max(0, this.distance - 1350);
    const near = clamp(this.distance * 0.012, 0.12, 0.8) + high * 0.004;
    if (Math.abs(near - this.camera.near) > 0.005) {
      this.camera.near = near;
      this.camera.far = 3600 + high * 2.4;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Roofs around a point, evened out over half a plot. */
  private roofHeight(x: number, z: number, ground: number): number {
    const roof = this.roofAt;
    if (!roof) return ground;
    const r = 4;
    return Math.max(ground, (roof(x - r, z - r) + roof(x + r, z - r) + roof(x - r, z + r) + roof(x + r, z + r) + roof(x, z) * 2) / 6);
  }

  /** Two fingers: the ground between them stays between them while zooming. */
  pinch(factor: number, clientX: number, clientY: number, rect: DOMRect): void {
    const before = this.distance;
    const spot = this.groundPoint(clientX, clientY, rect);
    this.focusEase = null;
    this.setDistance(before * factor);
    if (!spot) return;
    const k = 1 - this.distance / before;
    // Near the horizon a finger points far away: do not fly there
    const far = Math.hypot(spot.x - this.target.x, spot.z - this.target.z);
    const most = Math.min(1, (before * 0.8) / Math.max(far, 0.001));
    this.target.x += (spot.x - this.target.x) * k * most;
    this.target.z += (spot.z - this.target.z) * k * most;
  }

  /** Height to look at when zoomed out. */
  private farLook(dt: number): number {
    if (!this.heightAt) return this.lookLift;
    const { x, z } = this.target;
    const r = this.distance * 0.13;
    const high = (this.heightAt(x, z) * 2 + this.heightAt(x - r, z) + this.heightAt(x + r, z) + this.heightAt(x, z - r) + this.heightAt(x, z + r)) / 6;
    const goal = softMax(this.lookLift, high + 1.8, 3);
    if (this.smoothFar === null || dt <= 0) this.smoothFar = goal;
    else this.smoothFar += (goal - this.smoothFar) * (1 - Math.exp(-Math.min(dt, 0.1) * 5));
    return this.smoothFar;
  }

  private groundPoint(clientX: number, clientY: number, rect: DOMRect): { x: number; z: number } | null {
    this.ndc.x = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const point = this.raycaster.ray.intersectPlane(this.ground, this.hit);
    if (!point) return null;
    return { x: point.x, z: point.z };
  }

  /** Grab-the-map pan: the world follows the pointer. */
  private pan(dx: number, dy: number): void {
    const scale = this.distance * 0.00095 * panSens();
    const rightX = Math.cos(this.azimuth);
    const rightZ = -Math.sin(this.azimuth);
    const backX = Math.sin(this.azimuth);
    const backZ = Math.cos(this.azimuth);
    this.target.x -= (dx * rightX + dy * backX) * scale;
    this.target.z -= (dx * rightZ + dy * backZ) * scale;
  }
}

/** Eye point a bit above the ground (people are ~1.7 units, houses ~5–8). */
function groundEye(ground: number): number {
  return ground + 1.8;
}

/** Smooth C1 maximum with softness `k`: cushions camera height above terrain without a hard jump. */
function softMax(a: number, b: number, k: number): number {
  const diff = a - b;
  if (diff > k * 3) return a;
  if (diff < -k * 3) return b;
  return b + 0.5 * (diff + Math.sqrt(diff * diff + k * k));
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
