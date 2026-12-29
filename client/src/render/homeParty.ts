/** A party in the living room: spots of the mirror ball on the walls and neighbours who dance. */
import * as THREE from "three";
import { ROOMS, WALLS, WALL_H, type HomePiece } from "../../../shared/src/index.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { gesturePose, type GestureId } from "../walk/gestures.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { SKATE_SCALE } from "./skateRider.ts";

const LIVING = ROOMS.find((room) => room.id === "living")!;
export const PARTY_LIGHTS = [0xff5a3c, 0xffc24a, 0x35c9c0, 0xc76bff, 0x5c9dff] as const;

interface Dancer { root: THREE.Group; rig: THREE.Group; off: number; moves: readonly GestureId[]; yaw: number }

export class HomeParty {
  readonly group = new THREE.Group();
  private readonly dots: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private readonly dancers: Dancer[] = [];

  constructor() {
    const [w, d] = [LIVING.x1 - LIVING.x0 - 0.27, LIVING.z1 - LIVING.z0 - 0.27];
    const holes = WALLS.flatMap((wall) => (wall.axis === "x" && (wall.at === LIVING.z0 || wall.at === LIVING.z1) ? wall.gaps.map((gap) => new THREE.Vector4(gap.from, gap.to, wall.at, gap.high)) : []));
    while (holes.length < 5) holes.push(new THREE.Vector4(0, 0, 99, 0));
    this.dots = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H - 0.06, d), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uTime: { value: 0 }, uBall: { value: new THREE.Vector3() }, uPower: { value: 0 }, uHoles: { value: holes.slice(0, 5) }, uInks: { value: PARTY_LIGHTS.map((hex) => new THREE.Color(hex)) } },
      vertexShader: "varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec3 vPos; uniform float uTime, uPower; uniform vec3 uBall; uniform vec4 uHoles[5]; uniform vec3 uInks[5];
        float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 9731.7); }
        void main(){
          for (int i = 0; i < 5; i++) if (abs(vPos.z - uHoles[i].z) < 0.2 && vPos.x > uHoles[i].x && vPos.x < uHoles[i].y && vPos.y < uHoles[i].w) discard;
          vec3 to = vPos - uBall; float far = length(to); vec3 dir = to / far;
          float row = (asin(clamp(dir.y, -1.0, 1.0)) / 3.14159 + 0.5) * 17.0;
          float line = floor(row);
          float many = max(3.0, floor(34.0 * cos((line + 0.5) / 17.0 * 3.14159 - 1.5708)));
          float turn = (atan(dir.x, dir.z) + uTime * 0.42) / 6.28318;
          float col = fract(turn + hash(vec2(line, 1.0))) * many;
          vec2 cell = vec2(floor(col), line);
          float r = length((vec2(fract(col), fract(row)) - 0.5) * vec2(1.0, 0.94));
          float on = step(0.35, hash(cell + 3.0));
          float spot = smoothstep(0.27, 0.13, r) * on;
          vec3 ink = uInks[int(floor(hash(cell) * 4.99))];
          float beat = 0.75 + 0.25 * sin(uTime * 6.0 + hash(cell + 7.0) * 6.28);
          gl_FragColor = vec4(mix(ink, vec3(1.0), 0.25) * spot * beat * uPower / (0.7 + far * 0.13), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.dots.position.set((LIVING.x0 + LIVING.x1) / 2, WALL_H / 2, (LIVING.z0 + LIVING.z1) / 2);
    this.dots.renderOrder = 5;
    this.group.add(this.dots);
    this.group.visible = false;
  }

  /** The same neighbours for everybody in the room. */
  start(seed: number, count: number, free: (x: number, z: number) => boolean): void {
    this.group.visible = true;
    if (this.dancers.length) return;
    let s = seed * 7919 + 13;
    const rand = (): number => ((s = (s * 16807) % 2147483647) & 0xffff) / 0x10000;
    for (let tries = 0; tries < 200 && this.dancers.length < count; tries += 1) {
      const x = LIVING.x0 + 0.7 + rand() * (LIVING.x1 - LIVING.x0 - 1.4);
      const z = LIVING.z0 + 0.8 + rand() * (LIVING.z1 - LIVING.z0 - 1.6);
      // Nobody dances in the way of the door
      if (!free(x, z) || (Math.abs(x - 0.5) < 1.2 && z > 1.6) || this.dancers.some((other) => Math.hypot(other.root.position.x - x, other.root.position.z - z) < 1.15)) continue;
      const i = this.dancers.length;
      const root = new THREE.Group();
      const rig = buildAvatarRig(defaultAvatarForSeed(`party${seed}-${i}`), { articulated: true });
      rig.scale.setScalar(SKATE_SCALE * (0.95 + rand() * 0.07));
      root.add(rig);
      root.position.set(x, 0, z);
      this.group.add(root);
      this.dancers.push({ root, rig, off: rand() * 3, yaw: Math.atan2(-3 - x, -z) + (rand() - 0.5), moves: i % 3 === 0 ? ["dance", "clap"] : i % 3 === 1 ? ["dance", "dance", "cheer"] : ["dance"] });
    }
  }

  stop(): void {
    this.group.visible = false;
    for (const { root } of this.dancers.splice(0)) {
      root.removeFromParent();
      disposeObject3D(root);
    }
  }

  /** `time` seconds of the song, so that the feet meet the beat. */
  update(dt: number, time: number, bpm: number, ball: HomePiece | null): void {
    if (!this.group.visible) return;
    this.dots.visible = ball !== null;
    if (ball) {
      const u = this.dots.material.uniforms;
      u.uTime!.value = time;
      u.uPower!.value = 0.95;
      (u.uBall!.value as THREE.Vector3).set(ball.x, 2.02, ball.z);
    }
    const beat = (time * bpm * Math.PI) / 60 / 7.4;
    for (const one of this.dancers) {
      const move = one.moves[Math.floor((time + one.off * 5) / 9) % one.moves.length]!;
      gesturePose(one.rig, move, move === "dance" ? beat : time + one.off, dt);
      one.root.rotation.y = one.yaw + Math.sin(time * 0.31 + one.off * 4) * 0.5;
    }
  }

  /** Only the ball in the living room throws its spots on these walls. */
  static ball(pieces: readonly HomePiece[], on: (piece: HomePiece) => boolean): HomePiece | null {
    return pieces.find((piece) => piece.k === "disco" && piece.x > LIVING.x0 && piece.x < LIVING.x1 && piece.z > LIVING.z0 && piece.z < LIVING.z1 && on(piece)) ?? null;
  }
}
