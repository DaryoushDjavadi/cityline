import * as THREE from "three";

/** One pop lives this long, and the same building rests this long before the next. */
const LIFE = 3;
const REST = 22;
const MOST = 10;

interface Pop { sprite: THREE.Sprite; x: number; y: number; z: number; age: number }

const art = new Map<string, THREE.CanvasTexture>();

/** Cream sign with a stack of logs and the amount, drawn once per text. */
function woodSign(text: string): THREE.CanvasTexture {
  const known = art.get(text);
  if (known) return known;
  const canvas = document.createElement("canvas");
  canvas.width = 224;
  canvas.height = 144;
  const g = canvas.getContext("2d")!;
  const slab = (dy: number, color: string): void => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(8, 8 + dy, 208, 92, 30);
    g.moveTo(92, 98 + dy);
    g.lineTo(112, 126 + dy);
    g.lineTo(132, 98 + dy);
    g.fill();
  };
  slab(8, "rgba(56,45,54,0.35)");
  slab(0, "#fbf4e4");
  const log = (x: number, y: number): void => {
    g.fillStyle = "#a86f38";
    g.beginPath();
    g.roundRect(x, y - 13, 46, 26, 13);
    g.fill();
    g.fillStyle = "#edd2a2";
    g.beginPath();
    g.arc(x + 13, y, 13, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#b98a52";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x + 13, y, 6, 0, Math.PI * 2);
    g.stroke();
  };
  log(50, 39);
  log(24, 67);
  log(72, 67);
  g.fillStyle = "#382d36";
  g.font = "700 46px 'Barlow Semi Condensed', 'Barlow Condensed', sans-serif";
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillText(text, 166, 57, 76);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  art.set(text, map);
  return map;
}

/** Little signs that pop up over a workshop as soon as goods lie ready there. */
export class GoodsPops {
  private readonly pops: Pop[] = [];
  private readonly idle: THREE.Sprite[] = [];
  /** Per building: what has piled up since its last sign, and how long that sign is ago. */
  private readonly piles = new Map<number, { amount: number; since: number }>();

  constructor(private readonly scene: THREE.Scene) {}

  /** Goods are ready at this building. Small amounts gather until the building may show a sign again. */
  ready(cell: number, amount: number, place: () => { x: number; y: number; z: number }): void {
    let pile = this.piles.get(cell);
    // Several workshops shall not pop all at once
    if (!pile) this.piles.set(cell, (pile = { amount: 0, since: REST - (cell % 5) * 2 }));
    pile.amount += amount;
    if (pile.since < REST || pile.amount < 1 || this.pops.length >= MOST) return;
    const { x, y, z } = place();
    const sprite = this.idle.pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
    sprite.material.map = woodSign(`+${Math.round(pile.amount)}`);
    sprite.material.needsUpdate = true;
    sprite.center.set(0.5, 0);
    sprite.renderOrder = 40;
    sprite.scale.setScalar(0);
    this.scene.add(sprite);
    this.pops.push({ sprite, x, y, z, age: 0 });
    pile.amount = 0;
    pile.since = 0;
  }

  update(dt: number, camera: THREE.Camera): void {
    for (const pile of this.piles.values()) pile.since += dt;
    for (let i = this.pops.length - 1; i >= 0; i -= 1) {
      const pop = this.pops[i]!;
      pop.age += dt;
      if (pop.age >= LIFE) {
        this.scene.remove(pop.sprite);
        this.idle.push(pop.sprite);
        this.pops.splice(i, 1);
        continue;
      }
      const t = Math.min(1, pop.age / 0.45);
      // Shoots up, swings a little past its size, then sways
      const grow = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
      const away = Math.max(0, (pop.age - (LIFE - 0.45)) / 0.45);
      const far = camera.position.distanceTo(pop.sprite.position.set(pop.x, pop.y + Math.sin(pop.age * 3.2) * 0.18 + away * 1.6, pop.z));
      const size = THREE.MathUtils.clamp(far * 0.075, 2.2, 17) * grow;
      pop.sprite.scale.set(size, size * (144 / 224), 1);
      pop.sprite.material.opacity = 1 - away;
    }
  }

  get count(): number { return this.pops.length; }

  clear(): void {
    for (const pop of this.pops.splice(0)) this.scene.remove(pop.sprite);
    this.piles.clear();
  }
}
