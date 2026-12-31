/** The crew of the city on its way: fire engine, ambulance and patrol car drive from their station to the call. The route comes from shared/src/calls.ts, so every client sees the same. */
import * as THREE from "three";
import { CALL_INFO, cellCoords, cellToWorld, cityGroundY, crewPlan, crewPose, type CityCall, type CityState } from "../../../shared/src/index.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { blueLights } from "./landCraft.ts";
import { fleetObject, fleetWheelRadius } from "./cityFleet.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { facadeOf, type CallLayer } from "./callLayer.ts";

const MODEL: Readonly<Record<CityCall["kind"], string>> = { fire: "feuer", rescue: "rtw", thief: "streife" };

interface Truck {
  call: CityCall;
  root: THREE.Group;
  lamps: ReturnType<typeof blueLights>;
  x: number;
  z: number;
  yaw: number;
  phase: string;
  /** Firefighters or officers who get out while the crew works. */
  crew: THREE.Group | null;
}

export class CrewLayer {
  readonly group = new THREE.Group();
  private readonly trucks = new Map<number, Truck>();
  private seen = "";
  private tick = -1;
  private since = 0;
  private spent = 0;
  private hidden = -1;

  /** Calls whose vehicle stays away, e.g. while one drives it oneself. */
  skip: (call: CityCall) => boolean = () => false;

  update(city: CityState, dt: number, calls: CallLayer): void {
    this.spent += dt;
    if (city.tick !== this.tick) {
      this.tick = city.tick;
      this.since = 0;
    } else this.since = Math.min(0.5, this.since + dt);
    const list = (city.progress?.calls?.list ?? []).filter((call) => !this.skip(call) && crewPlan(city, call) !== null);
    const key = list.map((call) => call.id).join();
    if (key !== this.seen) {
      this.seen = key;
      for (const [id, truck] of this.trucks) {
        if (list.some((call) => call.id === id)) continue;
        this.group.remove(truck.root);
        truck.lamps.dispose();
        disposeObject3D(truck.root);
        this.trucks.delete(id);
      }
    }
    const frac = this.since * 2;
    let aboard = -1;
    for (const call of list) {
      const plan = crewPlan(city, call)!;
      const pose = crewPose(city, call, plan, city.tick - call.from + frac);
      let truck = this.trucks.get(call.id);
      if (!truck) {
        truck = this.build(call);
        truck.x = pose.x;
        truck.z = pose.z;
        truck.yaw = pose.yaw;
      }
      truck.call = call;
      const moved = Math.hypot(pose.x - truck.x, pose.z - truck.z);
      const jump = moved > 30;
      const k = jump ? 1 : Math.min(1, dt * 10);
      truck.x += (pose.x - truck.x) * k;
      truck.z += (pose.z - truck.z) * k;
      truck.yaw += Math.atan2(Math.sin(pose.yaw - truck.yaw), Math.cos(pose.yaw - truck.yaw)) * k;
      const [sx, sz] = [Math.sin(truck.yaw) * 1.4, Math.cos(truck.yaw) * 1.4];
      const [front, rear] = [cityGroundY(city, truck.x + sx, truck.z + sz), cityGroundY(city, truck.x - sx, truck.z - sz)];
      truck.root.position.set(truck.x, (front + rear) / 2, truck.z);
      truck.root.rotation.set(Math.atan2(rear - front, 2.8), truck.yaw, 0, "YXZ");
      if (!jump && moved > 0.002) for (const node of truck.root.children) node.traverse((part) => { if (part.userData.fleetWheel) part.rotation.x += moved / fleetWheelRadius(MODEL[call.kind]); });
      truck.lamps.blink(this.spent);
      truck.phase = pose.phase;
      if (call.kind === "rescue" && (pose.phase === "work" || pose.phase === "back")) aboard = call.id;
      if (call.kind === "fire" && pose.phase === "work") this.spray(city, truck, call, dt, calls);
      this.figures(truck, call.kind !== "rescue" && pose.phase === "work");
    }
    const thieves = list.filter((call) => call.kind === "thief").map((call) => {
      const plan = crewPlan(city, call)!;
      const { x, y } = cellCoords(city, call.cell);
      const at = cellToWorld(city, x, y);
      const e = cellCoords(city, plan.way[plan.way.length - 1]!);
      const w = cellToWorld(city, e.x, e.y);
      return { x: (at.x + w.x) / 2 + 2.4, z: (at.z + w.z) / 2 + 2.4, yaw: 0.6, kind: 0 };
    });
    calls.show("crew-thief", thieves);
    if (aboard !== this.hidden) {
      this.hidden = aboard;
      if (aboard >= 0) calls.dropPatient();
    }
  }

  /** Where the vehicle of a call is, for the camera. */
  at(id: number): { x: number; z: number } | null {
    const truck = this.trucks.get(id);
    return truck ? { x: truck.x, z: truck.z } : null;
  }

  /** Whether a crew is on its way to this call at all. */
  has(city: CityState, call: CityCall): boolean {
    return crewPlan(city, call) !== null && (call.drill === true || city.services.includes(CALL_INFO[call.kind].crew));
  }

  private spray(city: CityState, truck: Truck, call: CityCall, dt: number, calls: CallLayer): void {
    const face = facadeOf(city, call.cell);
    const [sx, sy, sz] = [truck.x, cityGroundY(city, truck.x, truck.z) + 2.6, truck.z];
    const [tx, ty, tz] = [face.x, face.y + face.high * (0.45 + 0.25 * Math.sin(this.spent * 0.9)), face.z];
    const fly = Math.max(0.35, Math.hypot(tx - sx, ty - sy, tz - sz) / 21);
    for (let n = Math.floor(dt * 150 + Math.random()); n > 0; n -= 1) {
      const j = (): number => (Math.random() - 0.5) * 0.9;
      calls.water.emit(sx, sy, sz, (tx - sx) / fly + j(), (ty - sy) / fly + 4.9 * fly + j(), (tz - sz) / fly + j(), fly * (0.92 + Math.random() * 0.12));
    }
    if (Math.random() < dt * 6) calls.steam.emit(tx, ty, tz, (Math.random() - 0.5) * 0.8, 1.2, (Math.random() - 0.5) * 0.8, 1.6);
  }

  /** Two of the crew step out beside the vehicle while it works. */
  private figures(truck: Truck, out: boolean): void {
    if (out === (truck.crew !== null)) return;
    if (!out) {
      truck.root.remove(truck.crew!);
      disposeObject3D(truck.crew!);
      truck.crew = null;
      return;
    }
    const crew = new THREE.Group();
    for (const [i, dz] of [-0.6, 1.2].entries()) {
      const rig = buildAvatarRig(defaultAvatarForSeed("crew" + truck.call.id + "-" + i), { articulated: true });
      rig.scale.setScalar(0.95);
      rig.position.set(2.6, 0, dz);
      rig.rotation.y = Math.PI / 2;
      crew.add(rig);
    }
    truck.root.add(crew);
    truck.crew = crew;
  }

  private build(call: CityCall): Truck {
    const root = new THREE.Group();
    const model = MODEL[call.kind];
    const body = fleetObject(model) ?? new THREE.Mesh(new THREE.BoxGeometry(2, 2, 5).translate(0, 1, 0), new THREE.MeshStandardMaterial({ color: 0xd9482c }));
    body.traverse((node) => { if ((node as THREE.Mesh).isMesh) node.castShadow = true; });
    const lamps = blueLights(model);
    root.add(body, lamps.group);
    this.group.add(root);
    const truck: Truck = { call, root, lamps, x: 0, z: 0, yaw: 0, phase: "drive", crew: null };
    this.trucks.set(call.id, truck);
    return truck;
  }
}

