/** What a shot of the hunter looks like: flash and smoke at the muzzle, a bright streak, dust where it lands. Nothing is drawn or computed between shots. */
import * as THREE from "three";

const SMOKE = 7;
const CHIPS = 12;
/** After this long everything has faded. */
const LENGTH = 1.1;

interface Bit { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; from: THREE.Vector3; way: THREE.Vector3; size: number }

export class ShotEffect {
  readonly group = new THREE.Group();
  private readonly flash: THREE.Group;
  private readonly flashGlow: THREE.MeshBasicMaterial;
  private readonly streak: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly smoke: Bit[];
  private readonly chips: Bit[];
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private time = LENGTH;
  private bow = false;
  private lands = false;

  constructor() {
    this.group.name = "hunting-shot";
    this.group.visible = false;
    this.flashGlow = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.flash = new THREE.Group();
    const tongue = new THREE.ConeGeometry(0.17, 1.15, 5, 1, true);
    tongue.rotateX(Math.PI / 2);
    tongue.translate(0, 0, 0.55);
    this.flash.add(new THREE.Mesh(tongue, this.flashGlow));
    for (let i = 0; i < 4; i += 1) {
      const ray = new THREE.ConeGeometry(0.08, 0.62, 3, 1, true);
      ray.translate(0, 0.3, 0);
      const mesh = new THREE.Mesh(ray, this.flashGlow);
      mesh.rotation.z = (i * Math.PI) / 2 + 0.4;
      this.flash.add(mesh);
    }
    this.flash.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), this.flashGlow));
    const line = new THREE.BoxGeometry(1, 1, 1);
    this.streak = new THREE.Mesh(line, new THREE.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, depthWrite: false }));
    const ball = new THREE.IcosahedronGeometry(1, 1);
    const chip = new THREE.TetrahedronGeometry(1);
    const bit = (shape: THREE.BufferGeometry, color: number): Bit => {
      const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      this.group.add(mesh);
      return { mesh, from: new THREE.Vector3(), way: new THREE.Vector3(), size: 1 };
    };
    this.smoke = Array.from({ length: SMOKE }, () => bit(ball, 0xe9e4dc));
    this.chips = Array.from({ length: CHIPS }, (_, i) => bit(i < 4 ? ball : chip, i % 3 === 0 ? 0xcbb894 : 0x8a6a48));
    this.group.add(this.flash, this.streak);
    this.group.traverse((object) => { object.frustumCulled = false; });
  }

  /** `lands`: the shot ends on the ground or on an animal, not in the sky. */
  fire(from: THREE.Vector3, to: THREE.Vector3, lands: boolean, bow: boolean): void {
    this.from.copy(from);
    this.to.copy(to);
    this.lands = lands;
    this.bow = bow;
    this.time = 0;
    const ahead = to.clone().sub(from).normalize();
    this.flash.position.copy(from);
    this.flash.lookAt(to);
    this.flash.rotateZ(Math.random() * 3);
    this.streak.position.copy(from);
    this.streak.lookAt(to);
    for (const [i, bit] of this.smoke.entries()) {
      bit.from.copy(from).addScaledVector(ahead, 0.15 + i * 0.11);
      bit.way.copy(ahead).multiplyScalar(1.5 - i * 0.12).add(new THREE.Vector3(Math.random() - 0.5, 0.45 + Math.random() * 0.5, Math.random() - 0.5));
      bit.size = 0.1 + Math.random() * 0.12;
    }
    for (const [i, bit] of this.chips.entries()) {
      bit.from.copy(to);
      const turn = Math.random() * Math.PI * 2;
      const wide = i < 4 ? 0.7 : 1.4 + Math.random() * 1.6;
      bit.way.set(Math.cos(turn) * wide, i < 4 ? 0.9 : 2.4 + Math.random() * 2, Math.sin(turn) * wide);
      bit.size = i < 4 ? 0.16 + Math.random() * 0.12 : 0.05 + Math.random() * 0.06;
      bit.mesh.rotation.set(turn, turn * 2, 0);
    }
    this.group.visible = true;
    this.update(0);
  }

  update(dt: number): void {
    if (this.time >= LENGTH) return;
    this.time += dt;
    const t = this.time;
    if (t >= LENGTH) {
      this.group.visible = false;
      return;
    }
    const lit = Math.max(0, 1 - t / 0.09);
    this.flash.visible = !this.bow && lit > 0;
    this.flashGlow.opacity = lit;
    this.flash.scale.setScalar(0.75 + (1 - lit) * 0.9);

    const far = this.from.distanceTo(this.to);
    const speed = this.bow ? 95 : 420;
    const arrived = far / speed;
    const head = Math.min(far, t * speed + 1.5);
    const tail = Math.max(0, head - (this.bow ? 1.1 : 16));
    const gone = Math.max(0, 1 - (t - arrived) / 0.07);
    this.streak.visible = gone > 0;
    if (this.streak.visible) {
      this.streak.position.copy(this.to).sub(this.from).normalize().multiplyScalar((head + tail) / 2).add(this.from);
      const thick = this.bow ? 0.035 : 0.03 + far * 0.0004;
      this.streak.scale.set(thick, thick, Math.max(0.2, head - tail));
      this.streak.material.color.setHex(this.bow ? 0x8c5a36 : 0xfff0b8);
      this.streak.material.opacity = gone * 0.95;
    }

    for (const { mesh, from, way, size } of this.smoke) {
      const fade = 1 - t / 0.85;
      mesh.visible = !this.bow && fade > 0;
      if (!mesh.visible) continue;
      // Smoke shoots out and then hangs in the air
      mesh.position.copy(from).addScaledVector(way, (1 - Math.exp(-t * 3.2)) / 3.2);
      mesh.scale.setScalar(size * (1 + t * 3.4));
      mesh.material.opacity = fade * 0.5;
    }
    const since = t - arrived;
    for (const [i, { mesh, from, way, size }] of this.chips.entries()) {
      const fade = 1 - since / 0.7;
      mesh.visible = this.lands && since >= 0 && fade > 0;
      if (!mesh.visible) continue;
      mesh.position.copy(from).addScaledVector(way, since);
      mesh.position.y -= (i < 4 ? 0.6 : 9) * since * since * 0.5;
      mesh.scale.setScalar(i < 4 ? size * (1 + since * 5) : size);
      mesh.material.opacity = Math.min(1, fade * (i < 4 ? 0.6 : 1.4));
    }
  }
}
