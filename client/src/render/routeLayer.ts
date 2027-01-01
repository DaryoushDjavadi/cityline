/** Boat routes on the water: their obstacles, a start buoy with the name, and the lanes while one is laid out. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { isRoad, isWater, isManualPad, isWakeStreet, pieceTurn, streetPieces, ROPE_LANE, cablePath, cableStart, CABLE_HEIGHT, pathPoint, routePath, wayPath, WAKE_STREET_LIFT, waterAround, worldToCell, cellIndex, inBounds, type BoatRoute, type CityState, type SkatePiece, type WakeKind } from "../../../shared/src/index.ts";
import { streetGround } from "./roadTiles.ts";
import { routeObstacles, WakeCourse, type WakeObstacle } from "../walk/wakeCourse.ts";
import { CableLayer, dockOffset } from "./cableLayer.ts";
import { CustomRailLayer } from "./customRailLayer.ts";
import { ManualPadLayer } from "./manualPadLayer.ts";
import { WAKE_WATER_Y } from "../walk/wakeboardBoat.ts";
import { STYLE } from "./modelStyle.ts";

const TALL = 5.2;

function part(raw: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw;
  geo.deleteAttribute("uv");
  const c = new THREE.Color(color);
  geo.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position!.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo;
}

function buoyGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    part(new THREE.CylinderGeometry(1.15, 0.8, 1.1, 12).translate(0, 0.25, 0), STYLE.brick),
    part(new THREE.CylinderGeometry(1.17, 1.13, 0.3, 12).translate(0, 0.45, 0), STYLE.cream),
    part(new THREE.CylinderGeometry(0.09, 0.12, TALL, 6).translate(0, TALL / 2 + 0.6, 0), STYLE.plum),
    part(new THREE.BoxGeometry(1.9, 1.1, 0.06).translate(0.98, TALL, 0), STYLE.yellow),
    part(new THREE.BoxGeometry(1.9, 0.3, 0.08).translate(0.98, TALL, 0), STYLE.brick),
  ])!;
}

/** Middle of a round, and from how far away all of it is in view. */
export function routeMiddle(points: readonly number[]): [x: number, z: number, distance: number] {
  const xs = points.filter((_, i) => i % 2 === 0);
  const zs = points.filter((_, i) => i % 2 === 1);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return [(x0 + x1) / 2, (z0 + z1) / 2, Math.max(150, Math.min(620, Math.max(x1 - x0, z1 - z0) * 1.45))];
}


/** Wakeboard obstacles placed free in the city, as the riders and the map see them. */
export function freeWakeObstacles(city: CityState, pieces: readonly SkatePiece[] = streetPieces(city)): WakeObstacle[] {
  return pieces.filter((p) => isWakeStreet(p.k) && !isManualPad(p.k)).map((p) => {
    const c = worldToCell(city, p.x, p.z);
    const i = c && inBounds(city, c.x, c.y) ? cellIndex(city, c.x, c.y) : -1;
    const wet = i >= 0 && isWater(city, i) && !isRoad(city, i);
    const { sin, cos } = pieceTurn(p);
    return {
      kind: p.k.slice(5) as WakeKind,
      x: p.x,
      z: p.z,
      yaw: Math.atan2(sin, cos),
      side: 1 as const,
      ...(wet ? {} : { y: streetGround(city, p.x, p.z) + WAKE_STREET_LIFT }),
    };
  });
}

export class RouteLayer {
  readonly group = new THREE.Group();
  readonly customRails = new CustomRailLayer();
  readonly cables = new CableLayer();
  readonly pads = new ManualPadLayer();
  /** The obstacles as they float there now. */
  park: WakeCourse | null = null;
  private seen: unknown = null;
  private seenStreet: unknown = null;
  private seenCustom: unknown = null;
  /** Pieces shown while somebody builds free in the city, null = the saved ones. */
  private streetDraft: readonly SkatePiece[] | null = null;
  private key = "";
  private routes: readonly BoatRoute[] = [];
  private city: CityState | null = null;
  private hidden: number | null = null;
  private buoys: { route: BoatRoute; mesh: THREE.Mesh; sign: THREE.Sprite }[] = [];
  private lanes: THREE.Mesh | null = null;
  private readonly buoy = buoyGeometry();
  private readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true });
  private readonly laneMat = new THREE.MeshBasicMaterial({ color: STYLE.cream, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  private time = 0;

  constructor(private readonly sign: (text: string) => THREE.Sprite) { this.group.name = "boat-routes"; this.group.add(this.customRails.group, this.cables.group); this.cables.deckAt = (x, z) => this.park?.contact(x, z)?.height ?? 0; }

  show(city: CityState): void {
    this.customRails.show(city);
    this.cables.show(city);
    const routes = city.progress?.routes ?? null;
    const street = city.progress?.street ?? null;
    const custom = city.progress?.customRails ?? null;
    if (this.city === city && routes === this.seen && street === this.seenStreet && custom === this.seenCustom) return;
    this.seenStreet = street;
    this.seen = routes;
    this.seenCustom = custom;
    // The same routes come again with every state of the room
    const key = JSON.stringify(routes) + JSON.stringify(street) + JSON.stringify(custom) + city.gen?.seed;
    this.city = city;
    if (key === this.key) return;
    this.key = key;
    this.routes = routes ?? [];
    this.build();
  }

  private build(draft: { points: number[]; pieces: number[]; cable?: unknown } | null = null): void {
    this.setPark([...this.routes.filter((route) => route.id !== this.hidden), ...(draft ? [draft] : [])]);
    for (const { mesh, sign } of this.buoys) {
      this.group.remove(mesh, sign);
      sign.material.map?.dispose();
      sign.material.dispose();
    }
    this.buoys = this.routes.filter((route) => route.id !== this.hidden).map((route) => {
      if (route.cable) {
        // The sign stands over the hut on the dock
        const at = pathPoint(cablePath(route.points), cableStart(route.points));
        const d = Math.sign(dockOffset(route.points)) * 6.9;
        const mesh = new THREE.Mesh(this.buoy, this.paint);
        mesh.visible = false;
        mesh.position.set(at.x + Math.cos(at.yaw) * d - Math.sin(at.yaw) * 9, WAKE_WATER_Y, at.z - Math.sin(at.yaw) * d - Math.cos(at.yaw) * 9);
        const sign = this.sign(route.name);
        sign.position.copy(mesh.position).setY(TALL + 1);
        this.group.add(mesh, sign);
        return { route, mesh, sign };
      }
      const path = routePath(route.points);
      const yaw = path.yaw[0]!;
      // Outside the reach of the rope if there is water
      const aside = [ROPE_LANE + 8, -ROPE_LANE - 8, 6].find((d) => waterAround(this.city!, path.x[0]! - Math.cos(yaw) * d, path.z[0]! + Math.sin(yaw) * d, 3)) ?? 0;
      const mesh = new THREE.Mesh(this.buoy, this.paint);
      mesh.position.set(path.x[0]! - Math.cos(yaw) * aside, WAKE_WATER_Y, path.z[0]! + Math.sin(yaw) * aside);
      mesh.rotation.y = yaw;
      mesh.castShadow = true;
      const sign = this.sign(route.name);
      sign.position.copy(mesh.position).setY(TALL + 4);
      this.group.add(mesh, sign);
      return { route, mesh, sign };
    });
  }

  private parkRoutes: readonly { points: number[]; pieces: number[]; cable?: unknown }[] = [];

  /** While somebody builds free pieces in the city: show these instead of the saved ones. */
  draftStreet(city: CityState, pieces: readonly SkatePiece[] | null): void {
    this.city = city;
    this.streetDraft = pieces;
    this.setPark(this.parkRoutes);
  }

  private setPark(routes: readonly { points: number[]; pieces: number[]; cable?: unknown }[]): void {
    this.parkRoutes = routes;
    if (this.city) {
      if (!this.pads.group.parent) this.group.add(this.pads.group);
      this.pads.show(this.city, this.streetDraft);
    }
    this.park?.dispose();
    const all = [...routes.flatMap((route) => routeObstacles(route.points, route.pieces, !!route.cable)), ...(this.city ? freeWakeObstacles(this.city, this.streetDraft ?? undefined) : [])];
    const hasCustom = Boolean(this.city?.progress?.customRails?.length);
    this.park = all.length || hasCustom ? new WakeCourse(all, (x, z) => this.customRails.waterContact(x, z)) : null;
    if (this.park) this.group.add(this.park.group);
  }

  /** What is being laid out takes the place of route `id`. */
  draft(id: number, draft: { points: number[]; pieces: number[]; cable?: unknown } | null): void {
    if (this.lanes) {
      this.group.remove(this.lanes);
      this.lanes.geometry.dispose();
      this.lanes = null;
    }
    const fresh = this.hidden !== (draft ? id : null);
    this.hidden = draft ? id : null;
    this.cables.draft(this.hidden, draft?.cable ? draft.points : null);
    if (fresh) this.build(draft);
    else if (draft) this.setPark([...this.routes.filter((route) => route.id !== id), draft]);
    if (!draft || draft.points.length < 6) return;
    const path = wayPath(draft.points, !!draft.cable);
    const n = path.x.length;
    const pos: number[] = [];
    // Dashed: every other piece of the way
    for (const side of draft.cable ? [0] : [-ROPE_LANE, ROPE_LANE]) for (let i = 0; i < n; i += 2) {
      const at = (k: number, d: number): [number, number, number] => [path.x[k % n]! + Math.cos(path.yaw[k % n]!) * d, WAKE_WATER_Y + 0.35, path.z[k % n]! - Math.sin(path.yaw[k % n]!) * d];
      const [a, b, c, d] = [at(i, side - 0.35), at(i, side + 0.35), at(i + 1, side + 0.35), at(i + 1, side - 0.35)];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    this.lanes = new THREE.Mesh(geo, this.laneMat);
    this.lanes.frustumCulled = false;
    this.lanes.renderOrder = 12;
    this.group.add(this.lanes);
  }

  update(dt: number, camera: THREE.Vector3, target: { x: number; z: number }, boats: readonly { x: number; z: number }[]): void {
    this.time += dt;
    this.cables.update(dt, camera);
    this.park?.update(dt, target.x, target.z, boats);
    this.buoys.forEach(({ mesh, sign }, i) => {
      const far = camera.distanceTo(mesh.position);
      // Right beside the dock of a cable park it would fill the picture
      sign.visible = far < 320 && (mesh.visible || far > 30);
      if (far > 320) return;
      mesh.position.y = WAKE_WATER_Y + Math.sin(this.time * 1.5 + i) * 0.09;
      mesh.rotation.z = Math.sin(this.time * 1.1 + i * 2) * 0.05;
      // Not a giant plate right beside the ride
      const high = Math.min(3.2, Math.max(1.1, far * 0.03));
      sign.scale.set(high * (sign.userData.ratio as number), high, 1);
    });
  }

  /** Buoy or obstacle under a tap. */
  pick(camera: THREE.Camera, clientX: number, clientY: number, rect: DOMRect, reach: number): BoatRoute | null {
    const spot = new THREE.Vector3();
    let best: BoatRoute | null = null;
    let near = 1;
    const test = (route: BoatRoute, x: number, y: number, z: number, size: number): void => {
      const far = camera.position.distanceTo(spot.set(x, y, z));
      if (far > 700) return;
      spot.project(camera);
      if (spot.z > 1) return;
      const d = Math.hypot(rect.left + (spot.x * 0.5 + 0.5) * rect.width - clientX, rect.top + (0.5 - spot.y * 0.5) * rect.height - clientY) / Math.max(reach, (size / far) * rect.height);
      if (d < near) [near, best] = [d, route];
    };
    for (const { route, mesh, sign } of this.buoys) {
      for (const up of [1, TALL]) test(route, mesh.position.x, up, mesh.position.z, 3);
      if (sign.visible) test(route, sign.position.x, sign.position.y, sign.position.z, 2);
    }
    for (const route of this.routes) if (route.cable) for (let i = 0; i < route.points.length; i += 2) for (const up of [1, CABLE_HEIGHT]) test(route, route.points[i]!, up, route.points[i + 1]!, 3);
    for (const route of this.routes) for (let i = 0; i < route.pieces.length; i += 4) test(route, route.pieces[i]!, 1, route.pieces[i + 1]!, 4);
    return best;
  }
}
