/** Visit to the Meereswelt: walking through the hall, swimming in the tank, looking from outside or following one fish. */
import type * as THREE from "three";
import { TANK_MAX, itemPrice, speciesById, type SnowboardPosePayload, type TankFish } from "../../../shared/src/index.ts";
import { FLOOR, SeaworldScene, seaBlocked, tankBlocked, tankFloor, type SeaView } from "../render/seaworldScene.ts";
import { PeerFigures } from "../render/peerFigures.ts";
import { WalkMode } from "./walkMode.ts";
import type { AvatarConfig } from "./avatarConfig.ts";

export interface SeaworldHost {
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
  low(): boolean;
  avatar(): AvatarConfig;
  sign(name: string): THREE.Sprite;
  sell(fish: number): void;
  sound(cue: "splash" | "happy" | "click"): void;
  left(): void;
  /** The new fish are in and happy: leave again. */
  brought(): void;
}

/** In a relayed figure: it walks in here and not in the city. */
export const SEAWORLD_TAG = "Meereswelt";
const EYE = 1.7;
const VIEWS: readonly [SeaView, string][] = [["walk", "Zu Fuß"], ["swim", "Im Wasser"], ["over", "Überblick"], ["fish", "Fische"]];

const make = (tag: string, cls: string, text = ""): HTMLElement => {
  const el = document.createElement(tag);
  el.className = cls;
  if (text) el.textContent = text;
  return el;
};
const button = (cls: string, text: string, act: () => void, label = ""): HTMLButtonElement => {
  const el = make("button", cls, text) as HTMLButtonElement;
  el.type = "button";
  if (label) el.setAttribute("aria-label", label);
  el.addEventListener("click", act);
  return el;
};

export class SeaworldView {
  active = false;
  scene: SeaworldScene | null = null;
  readonly hall: WalkMode;
  readonly swim: WalkMode;
  private peers: PeerFigures | null = null;
  private tank: readonly TankFish[] = [];
  private tankKey = "-";
  private switching = false;
  private readonly hud = make("div", "sw-hud");
  private readonly count = make("b", "");
  private readonly kinds = make("span", "");
  private readonly tabs = make("div", "sw-tabs");
  private readonly card = make("div", "sw-card");
  private readonly name = make("h3", "");
  private readonly by = make("p", "sw-by");
  private readonly blurb = make("p", "sw-blurb");
  private readonly sellBtn: HTMLButtonElement;
  private readonly empty = make("p", "sw-empty", "Noch ist das Becken leer. Fang Fische mit dem Forschungsboot und tippe dort auf „Behalten“.");
  private readonly banner = make("div", "sw-new");
  private readonly skip: HTMLButtonElement;
  private armed = 0;
  private cardKey = "";
  private newcomers = 0;
  private bannerLeft = 0;
  /** Only here to bring a fish: back to the boat after the show, unless the player starts to look around. */
  private homeward = false;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private pinch = 0;
  private readonly off: (() => void)[] = [];

  constructor(private readonly host: SeaworldHost) {
    const common = { canvas: () => host.canvas, ended: () => this.walkEnded(), pick: (x: number, y: number) => this.pick(x, y) };
    this.hall = new WalkMode({
      ...common, eye: EYE, speed: 4.4, blocked: (x, z) => seaBlocked(x, z), groundY: () => FLOOR,
      pose: (x, y, z, yaw, pitch) => this.scene?.pose(x, y, z, yaw, pitch),
      rescue: () => ({ x: 0, z: 13 }),
      body: () => (this.scene ? { parent: this.scene.people, avatar: host.avatar() } : null),
    }, "hall");
    this.swim = new WalkMode({
      ...common, eye: 0, speed: 3, blocked: tankBlocked, groundY: (x) => tankFloor(x),
      pose: (x, y, z, yaw, pitch) => this.scene?.pose(x, y, z, yaw, pitch),
      swim: { floor: (x) => tankFloor(x), ceiling: -0.35 },
    }, "tank");
    this.hud.id = "seaworld-hud";
    this.hud.hidden = true;
    const plate = make("div", "sw-plate");
    plate.append(this.count, this.kinds);
    for (const [view, text] of VIEWS) {
      const tab = button("", text, () => this.setView(view));
      tab.dataset.view = view;
      this.tabs.append(tab);
    }
    this.sellBtn = button("sw-sell", "", () => this.sell());
    const row = make("div", "sw-row");
    row.append(button("sw-step", "‹", () => this.step(-1), "Vorheriger Fisch"), this.name, button("sw-step", "›", () => this.step(1), "Nächster Fisch"));
    this.card.append(row, this.by, this.blurb, this.sellBtn);
    this.skip = button("sw-skip", "Überspringen", () => this.skipShow());
    this.hud.append(button("sw-exit", "Zurück zur Stadt", () => this.exit()), plate, this.empty, this.banner, this.card, this.tabs, this.skip);
    document.body.append(this.hud);
  }

  enter(tank: readonly TankFish[], book: Record<string, number>, arriving: readonly number[] = []): void {
    if (this.active) this.close();
    this.active = true;
    this.scene = new SeaworldScene(this.host.renderer, this.host.low(), book);
    this.scene.onSplash = () => this.host.sound("splash");
    this.scene.onHappy = () => {
      this.host.sound("happy");
      const star = this.scene?.star;
      const more = this.newcomers - 1;
      this.banner.replaceChildren(make("span", "", "Neu im Becken"), make("b", "", star?.name ?? ""));
      if (more > 0) this.banner.append(make("span", "", more === 1 ? "und ein weiterer Fisch" : `und ${more} weitere Fische`));
      this.banner.classList.add("on");
      this.bannerLeft = 4.2;
    };
    this.peers = new PeerFigures((name) => this.host.sign(name), () => null);
    this.scene.people.add(this.peers.group);
    this.tank = [];
    this.tankKey = "-";
    this.hud.hidden = false;
    this.banner.classList.remove("on");
    this.listen();
    this.sync(tank, arriving);
    this.homeward = arriving.length > 0;
    if (arriving.length > 0) {
      this.newcomers = arriving.length;
      this.scene.startShow(arriving);
      this.scene.view = "fish";
      this.paint();
    } else this.setView("walk");
    this.scene.cut();
  }

  sync(tank: readonly TankFish[], arriving: readonly number[] = []): void {
    if (!this.scene) return;
    const key = tank.map((fish) => fish.id).join();
    if (key === this.tankKey) return;
    this.tankKey = key;
    this.tank = tank;
    this.scene.sync(tank, arriving);
    const kinds = new Set(tank.map((fish) => fish.species)).size;
    this.count.textContent = `${tank.length} von ${TANK_MAX} Fischen`;
    this.kinds.textContent = kinds === 1 ? "1 Art" : `${kinds} Arten`;
    this.empty.hidden = tank.length > 0;
    if (tank.length === 0 && this.scene.view === "fish") this.setView("walk");
    else if (!tank.some((fish) => fish.id === this.scene!.chosen)) this.scene.setView(this.scene.view);
    this.cardKey = "";
    this.paint();
  }

  setView(view: SeaView): void {
    const scene = this.scene;
    if (!scene || scene.show >= 0 || (view === "fish" && this.tank.length === 0)) return;
    this.homeward = false;
    this.switching = true;
    this.hall.exit();
    this.swim.exit();
    this.switching = false;
    scene.setView(view);
    if (view === "walk") {
      this.hall.enter(this.hall.x || this.hall.z ? this.hall.x : 0, this.hall.z || 13, this.hall.yaw);
      this.hall.say(coarse() ? "Links laufen · rechts umsehen · Fisch antippen" : "WASD laufen · Maus umsehen · Klick auf einen Fisch · Esc zurück");
    } else if (view === "swim") {
      this.swim.enter(6.6, 3.4, 0.5);
      this.swim.y = -3;
      this.swim.say(coarse() ? "Links schwimmen · rechts umsehen · ▲▼ auf und ab" : "WASD schwimmen · Maus umsehen · Leertaste und C auf und ab");
    }
    this.paint();
  }

  private paint(): void {
    const scene = this.scene;
    if (!scene) return;
    const show = scene.show >= 0;
    this.hud.dataset.view = show ? "show" : scene.view;
    for (const tab of this.tabs.children as Iterable<HTMLButtonElement>) {
      tab.setAttribute("aria-pressed", String(tab.dataset.view === scene.view));
      tab.disabled = tab.dataset.view === "fish" && this.tank.length === 0;
    }
    const fish = this.tank.find((entry) => entry.id === scene.chosen);
    const armed = performance.now() - this.armed < 3000;
    const key = `${fish?.id}|${armed}`;
    if (key === this.cardKey || !fish) return;
    this.cardKey = key;
    const sp = speciesById(fish.species);
    this.name.textContent = sp?.name ?? "";
    this.by.textContent = fish.by ? `Gefangen von ${fish.by}` : "Aus dem Meer";
    this.blurb.textContent = sp?.blurb ?? "";
    const price = `${itemPrice(fish.species).toLocaleString("de-DE")} €`;
    this.sellBtn.textContent = armed ? `Wirklich verkaufen? +${price}` : `Verkaufen für ${price}`;
    this.sellBtn.classList.toggle("armed", armed);
  }

  private step(by: number): void {
    if (!this.scene || this.tank.length === 0) return;
    this.homeward = false;
    const at = this.tank.findIndex((fish) => fish.id === this.scene!.chosen);
    this.scene.chosen = this.tank[(at + by + this.tank.length) % this.tank.length]!.id;
    this.armed = 0;
    this.host.sound("click");
    this.paint();
  }

  private sell(): void {
    if (!this.scene) return;
    if (performance.now() - this.armed < 3000) {
      this.armed = 0;
      this.host.sell(this.scene.chosen);
    } else this.armed = performance.now();
    this.paint();
  }

  private pick(x: number, y: number): boolean {
    const id = this.scene?.pick(x, y, this.host.canvas.getBoundingClientRect()) ?? -1;
    if (id < 0 || !this.scene) return false;
    this.scene.chosen = id;
    this.host.sound("click");
    // Not in the middle of the event that the walk is still handling
    queueMicrotask(() => this.setView("fish"));
    return true;
  }

  private walkEnded(): void {
    if (!this.switching) this.exit();
  }

  /** Someone else walks through the hall. */
  friend(pose: SnowboardPosePayload, avatar: AvatarConfig | null): void {
    this.peers?.set({ ...pose, gear: "walk", trick: "" }, avatar);
  }

  friendGone(id: string): void {
    this.peers?.remove(id);
  }

  /** The own figure for the others, null while it is not on its feet. */
  get figure(): { x: number; y: number; z: number; yaw: number } | null {
    return this.hall.active ? { x: this.hall.x, y: FLOOR, z: this.hall.z, yaw: this.hall.facing } : null;
  }

  /** Button, tap or key: the fish is in, off to the boat. */
  private skipShow(): void {
    if (!this.scene || !this.homeward) return;
    this.scene.endShow();
    this.bannerLeft = 0;
    this.banner.classList.remove("on");
  }

  frame(dt: number): void {
    const scene = this.scene;
    if (!scene) return;
    const show = scene.show >= 0;
    this.hall.update(dt);
    this.swim.update(dt);
    this.peers?.update();
    scene.update(dt, this.host.canvas.clientWidth, this.host.canvas.clientHeight);
    if (this.bannerLeft > 0) {
      this.bannerLeft -= dt;
      if (this.bannerLeft <= 0) this.banner.classList.remove("on");
    }
    if (show !== scene.show >= 0 || (this.armed > 0 && performance.now() - this.armed > 3000)) {
      this.armed = 0;
      this.paint();
    }
    scene.render();
    if (this.homeward && scene.show < 0 && this.bannerLeft <= 0) {
      this.homeward = false;
      this.host.brought();
    }
  }

  exit(): void {
    if (!this.active) return;
    this.close();
    this.host.left();
  }

  private close(): void {
    this.active = false;
    this.switching = true;
    this.hall.exit();
    this.swim.exit();
    this.switching = false;
    for (const stop of this.off.splice(0)) stop();
    this.fingers.clear();
    this.hud.hidden = true;
    if (this.peers) this.peers.keep(new Set());
    this.peers = null;
    this.scene?.dispose();
    this.scene = null;
    this.cardKey = "";
  }

  /** Drag, pinch and wheel while not on foot. */
  private listen(): void {
    const on = (target: EventTarget, type: string, fn: (event: any) => void): void => {
      const options = { capture: true, passive: false };
      target.addEventListener(type, fn, options);
      this.off.push(() => target.removeEventListener(type, fn, options));
    };
    const walking = (): boolean => this.hall.active || this.swim.active;
    const canvas = this.host.canvas;
    on(canvas, "pointerdown", (event: PointerEvent) => {
      if (walking()) return;
      event.stopImmediatePropagation();
      this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.moved = this.fingers.size > 1 ? 99 : 0;
      this.pinch = 0;
      try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic pointer */ }
    });
    on(canvas, "pointermove", (event: PointerEvent) => {
      if (walking()) return;
      event.stopImmediatePropagation();
      const finger = this.fingers.get(event.pointerId);
      if (!finger || !this.scene) return;
      const dx = event.clientX - finger.x;
      const dy = event.clientY - finger.y;
      finger.x = event.clientX;
      finger.y = event.clientY;
      this.moved += Math.hypot(dx, dy);
      if (this.fingers.size === 1) this.scene.turnBy(dx, dy);
      else {
        const [a, b] = [...this.fingers.values()];
        const apart = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (this.pinch > 0) this.scene.zoomBy(this.pinch / Math.max(1, apart));
        this.pinch = apart;
      }
    });
    const up = (event: PointerEvent): void => {
      if (!this.fingers.delete(event.pointerId)) return;
      event.stopImmediatePropagation();
      this.pinch = 0;
      if (event.type === "pointerup" && this.moved < 8 && this.scene) {
        if (this.scene.show >= 0) this.skipShow();
        else this.pick(event.clientX, event.clientY);
      }
    };
    on(window, "pointerup", up);
    on(window, "pointercancel", up);
    on(canvas, "wheel", (event: WheelEvent) => {
      if (walking()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.scene?.zoomBy(event.deltaY > 0 ? 1.12 : 0.89);
    });
    on(window, "keydown", (event: KeyboardEvent) => {
      const digit = /^Digit([1-4])$/.exec(event.code)?.[1];
      if (digit) this.setView(VIEWS[Number(digit) - 1]![0]);
      else if (walking()) return;
      else if (event.code === "Escape") {
        if (this.scene && this.scene.show >= 0) this.skipShow();
        else this.exit();
      } else if ((event.code === "Space" || event.code === "Enter") && this.scene && this.scene.show >= 0) this.skipShow();
      else if (event.code === "ArrowLeft") this.step(-1);
      else if (event.code === "ArrowRight") this.step(1);
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    });
  }
}

const coarse = (): boolean => window.matchMedia("(pointer: coarse)").matches;
