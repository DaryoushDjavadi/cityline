/** Pool, table football and the arcade machine of the home: alone against a neighbour or with a friend at the same table. */
import * as THREE from "three";
import { ROOMS, type HomeGameMessage, type HomePiece } from "../../../shared/src/index.ts";
import { playSfx, playSound } from "../audio/sfx.ts";
import { wallet } from "../game/wallet.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import type { HomeScene } from "../render/homeScene.ts";
import { barAt } from "../walk/hoop.ts";
import { FIELD, Kicker, KICKER_WIN, KICK_R, MAN_STEP, RODS, SLIDE } from "../walk/kicker.ts";
import { Pool, POOL_R, POOL_TOP } from "../walk/billiards.ts";
import { Arcade, ARCADE_H, ARCADE_W } from "./arcade.ts";

export interface GamesHost {
  scene(): HomeScene;
  tell(message: HomeGameMessage): void;
  say(text: string, seconds?: number): void;
  /** Back on the feet. */
  left(): void;
}
type Kind = "billard" | "kicker" | "automat";
export const isGame = (kind: string): kind is Kind => kind === "billard" || kind === "kicker" || kind === "automat";
export const GAME_TEXT: Record<Kind, string> = { billard: "Billard spielen", kicker: "Kicker spielen", automat: "Automat spielen" };

const BALL_INK = [0xfffaf0, 0xf0b428, 0x2b5fae, 0xd13a26, 0x6a3f86, 0xe8752d, 0x2f8a55, 0x8c2f2a, 0x1d181c];
const NEIGHBOUR = ["Rosa", "Emil", "Frida", "Anton", "Hanne", "Karl"];
const coarse = (): boolean => window.matchMedia("(pointer: coarse)").matches;
const RECORD = "cityline-automat";
/** Where one watches the pool table from. */
const CAMS = [["cue", "Queue"], ["top", "Oben"], ["side", "Schräg"], ["free", "Frei"]] as const;
type Cam = (typeof CAMS)[number][0];
const CAM_KEY = "cityline-billard-blick";
const OWN_LINE = 0xfff6e0;
const THEIR_LINE = 0x7fe0e0;

export class HomeGames {
  kind: Kind | null = null;
  piece!: HomePiece;
  private index = 0;
  private readonly box = document.createElement("div");
  private readonly table = new THREE.Group();
  private readonly eye = new THREE.Vector3();
  private look = { yaw: 0, pitch: 0 };
  private fresh = true;
  /** Friend at the same table; the host of the two throws in, breaks and keeps the score. */
  private mate: { id: string; name: string } | null = null;
  private hosting = true;
  private readonly seed = Math.floor(Math.random() * 1e6);
  private rival = NEIGHBOUR[0]!;
  private time = 0;
  private sendAt = 0;
  private paid = false;
  private readonly keys = new Set<string>();
  private readonly off: (() => void)[] = [];

  private pool = new Pool();
  private angle = 0;
  private power: number | null = null;
  private thinking = 0;
  private plan: { angle: number; power: number } | null = null;
  private waiting: number[] | null = null;
  private balls: THREE.Mesh[] = [];
  private cue: THREE.Group | null = null;
  private line: THREE.Mesh | null = null;
  private ghost: THREE.Mesh | null = null;
  private lead: THREE.Mesh | null = null;
  private turned = 0;
  /** Where the friend aims right now, and how far back the cue is. */
  private theirs: { angle: number; pull: number } | null = null;
  private told = { angle: 0, pull: 0 };
  private cam: Cam = CAMS.find(([id]) => id === localStorage.getItem(CAM_KEY))?.[0] ?? "cue";
  private orbit = { yaw: 0.5, pitch: 0.95, far: 1.9 };

  private foosball = new Kicker();
  private rods: THREE.Group[] = [];
  private foot: THREE.Mesh | null = null;
  private drag: { id: number; y: number; from: number } | null = null;

  private arcade = new Arcade();
  private canvas: HTMLCanvasElement | null = null;
  private finger: number | null = null;

  constructor(private readonly host: GamesHost, into: HTMLElement) {
    this.box.className = "hm-game";
    this.box.hidden = true;
    into.append(this.box);
    this.box.addEventListener("click", (event) => {
      const act = (event.target as HTMLElement).closest("button")?.dataset.game;
      if (act === "quit") this.close();
      else if (act === "again") this.again(true);
      else if (act && CAMS.some(([id]) => id === act)) this.setCam(act as Cam);
    });
    this.box.addEventListener("pointerdown", (event) => this.press(event));
    this.box.addEventListener("pointermove", (event) => this.move(event));
    for (const type of ["pointerup", "pointercancel"] as const) this.box.addEventListener(type, (event) => this.release(event));
    this.box.addEventListener("contextmenu", (event) => event.preventDefault());
    this.box.addEventListener("wheel", (event) => {
      event.preventDefault();
      if (this.kind === "billard" && this.cam === "free") this.orbit.far = Math.max(1, Math.min(2.6, this.orbit.far * Math.exp(event.deltaY * 0.001)));
    }, { passive: false });
  }

  get active(): boolean { return this.kind !== null; }
  private get side(): 0 | 1 { return this.mate && !this.hosting ? 1 : 0; }

  open(piece: HomePiece, index: number, seed: number): void {
    if (!isGame(piece.k)) return;
    this.close(true);
    this.kind = piece.k;
    this.piece = piece;
    this.index = index;
    this.mate = null;
    this.hosting = true;
    this.fresh = true;
    this.time = 0;
    this.rival = NEIGHBOUR[Math.abs(Math.round(seed)) % NEIGHBOUR.length]!;
    this.box.hidden = false;
    this.box.dataset.kind = piece.k;
    const pad = coarse();
    const hint = { billard: pad ? "Wischen zielt · „Stoßen“ zweimal tippen" : "Maus ziehen oder A/D zielt · Leertaste zweimal stößt · Esc hört auf", kicker: pad ? "Links wischen bewegt die Stangen · rechts tippen schießt" : "Maus oder W/S bewegt die Stangen · Klick oder Leertaste schießt · Esc hört auf", automat: pad ? "Finger hin und her · geschossen wird von allein" : "A/D bewegt · Leertaste schießt · Esc hört auf" }[piece.k];
    this.box.innerHTML = `<div class="hg-card"><b></b><span></span></div>
      <div class="hg-top"><button type="button" data-game="again">Neues Spiel</button><button type="button" data-game="quit">Aufhören</button></div>
      <p class="hg-hint">${hint}</p>
      ${piece.k === "automat" ? `<div class="hg-screen"><canvas width="${ARCADE_W * 3}" height="${ARCADE_H * 3}"></canvas></div>` : ""}
      ${piece.k === "billard" ? '<div class="hg-shot"><div class="hm-bar"><i></i><u></u></div><button type="button" data-hit>Stoßen</button></div><p class="hg-turn" role="status"></p>' : ""}
      ${piece.k === "billard" ? `<div class="hg-cams" role="group" aria-label="Kamera">${CAMS.map(([id, name]) => `<button type="button" data-game="${id}">${name}</button>`).join("")}</div><div class="hg-turns"><button type="button" data-aim="-1" aria-label="Nach links zielen">‹</button><button type="button" data-aim="1" aria-label="Nach rechts zielen">›</button></div>` : ""}
      ${piece.k === "kicker" ? '<button type="button" class="hg-kick" data-hit>Schuss</button>' : ""}`;
    const key = (event: KeyboardEvent): void => this.key(event);
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    this.off.push(() => { window.removeEventListener("keydown", key, true); window.removeEventListener("keyup", key, true); });
    const scene = this.host.scene();
    scene.rest(piece, false);
    this.table.position.set(piece.x, 0, piece.z);
    this.table.rotation.y = (piece.r * Math.PI) / 2;
    scene.scene.add(this.table);
    if (piece.k === "billard") {
      this.setPool();
      this.setCam(this.cam);
    }
    else if (piece.k === "kicker") this.setKicker();
    else this.setArcade();
    if (piece.k !== "automat") this.tell("hi", [this.seed]);
    this.paint();
  }

  close(quiet = false): void {
    if (!this.kind) return;
    if (this.kind !== "automat") this.tell("bye", []);
    else if (this.arcade.score > 0) this.tell("score", [this.arcade.score]);
    const scene = this.host.scene();
    scene.rest(this.piece, true);
    this.table.removeFromParent();
    for (const child of [...this.table.children]) { child.removeFromParent(); disposeObject3D(child); }
    this.balls = [];
    this.rods = [];
    this.cue = this.line = this.ghost = this.lead = this.foot = this.canvas = null;
    this.kind = null;
    this.mate = null;
    this.keys.clear();
    this.drag = null;
    this.finger = null;
    this.box.hidden = true;
    this.box.innerHTML = "";
    for (const stop of this.off.splice(0)) stop();
    if (!quiet) {
      playSound("close");
      this.host.left();
    }
  }

  private tell(t: string, d: number[]): void { this.host.tell({ piece: this.index, t, d }); }

  // ------------------------------------------------------------ friends

  receive(id: string, name: string, message: HomeGameMessage, title: string): void {
    const { t, d } = message;
    if (t === "score") {
      if (d[0]! > 0) this.host.say(`${name}: ${Math.round(d[0]!).toLocaleString("de-DE")} Punkte am Automaten`, 5);
      return;
    }
    if (!this.kind || message.piece !== this.index) {
      if (t === "hi") this.host.say(`${name} spielt ${title}. Geh hin und spiel mit!`, 6);
      return;
    }
    if (t === "hi" || t === "yo") {
      if (this.mate && this.mate.id !== id) return;
      const other = d[0] ?? 0;
      // Whoever was there first keeps the table; both at once: the higher number
      this.hosting = t === "hi" ? true : this.mate ? this.seed > other : false;
      const known = this.mate !== null;
      this.mate = { id, name };
      if (t === "hi") this.tell("yo", [this.seed]);
      if (!known) {
        playSfx("achievement");
        this.host.say(`${name} spielt mit!`, 3);
      }
      return this.again(false);
    }
    if (this.mate?.id !== id) return;
    if (t === "bye") return this.lost();
    if (t === "new") return this.again(false);
    if (t === "aim" && this.kind === "billard" && d.length === 2) {
      // The friend still thinks: cue and lines swing along
      this.theirs = { angle: d[0]!, pull: Math.max(0, Math.min(1, d[1]!)) };
      return;
    }
    if (t === "shot" && this.kind === "billard" && d.length === 2) {
      this.theirs = null;
      this.angle = d[0]!;
      this.pool.settle();
      this.pool.shoot(d[0]!, d[1]!);
      this.waiting = null;
    } else if (t === "set" && this.kind === "billard") {
      if (this.pool.moving) this.waiting = [...d];
      else if (this.pool.unpack(d)) this.paint();
    } else if (t === "k" && this.kind === "kicker" && !this.hosting) {
      if (this.foosball.unpack(d)) this.paint();
    } else if (t === "m" && this.kind === "kicker" && this.hosting && d.length === 2) {
      this.foosball.slide(1, d[0]!);
      if (d[1]) this.foosball.kick(1);
    }
  }

  /** The friend went away: the neighbour takes over. */
  gone(id: string): void {
    if (this.mate?.id === id) this.lost();
  }
  private lost(): void {
    this.host.say(`${this.mate!.name} hört auf. ${this.rival} übernimmt.`, 4);
    this.mate = null;
    this.hosting = true;
    this.again(false);
  }

  private again(tell: boolean): void {
    if (tell && this.mate) this.tell("new", []);
    this.paid = false;
    this.pool.rack();
    this.power = null;
    this.plan = null;
    this.waiting = null;
    this.theirs = null;
    this.angle = 0;
    this.foosball.restart();
    if (this.kind === "automat") this.arcade.start();
    this.paint();
  }

  private won(points: number): void {
    if (this.paid) return;
    this.paid = true;
    const got = wallet.earn("trick", points);
    playSfx("win");
    this.host.say(got > 0 ? `Gewonnen! +${got} Taler` : "Gewonnen!", 5);
  }

  // ------------------------------------------------------------ set up

  private ink(color: number, rough = 0.35): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial({ color, roughness: rough }); }

  private setPool(): void {
    this.pool.rack();
    this.angle = 0;
    this.power = null;
    this.plan = null;
    for (let n = 0; n < 16; n += 1) {
      const geo = new THREE.SphereGeometry(POOL_R, 24, 18);
      const at = geo.getAttribute("position");
      const paint = new Float32Array(at.count * 3);
      const main = new THREE.Color(BALL_INK[n > 8 ? n - 8 : n]!);
      const white = new THREE.Color(BALL_INK[0]!);
      for (let i = 0; i < at.count; i += 1) {
        const y = at.getY(i) / POOL_R;
        const x = at.getX(i) / POOL_R;
        const own = n > 8 ? Math.abs(y) < 0.55 : Math.abs(x) < 0.93 || n === 0;
        (own ? main : white).toArray(paint, i * 3);
      }
      geo.setAttribute("color", new THREE.BufferAttribute(paint, 3));
      const ball = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18 }));
      ball.castShadow = true;
      this.balls.push(ball);
      this.table.add(ball);
    }
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.013, 1.35, 10).rotateZ(Math.PI / 2).translate(-0.72, 0, 0), this.ink(0xc98a4e));
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.02, 10).rotateZ(Math.PI / 2).translate(-0.04, 0, 0), this.ink(0x2f7f9c));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0142, 0.42, 10).rotateZ(Math.PI / 2).translate(-1.2, 0, 0), this.ink(0x5b2f33));
    stick.castShadow = true;
    this.cue = new THREE.Group();
    this.cue.add(stick, tip, grip);
    const mark = (width: number, alpha: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, width).rotateX(-Math.PI / 2).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: OWN_LINE, transparent: true, opacity: alpha, depthWrite: false }));
      mesh.renderOrder = 3;
      return mesh;
    };
    this.line = mark(0.007, 0.75);
    this.lead = mark(0.007, 0.5);
    this.ghost = new THREE.Mesh(new THREE.RingGeometry(POOL_R * 0.82, POOL_R, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: OWN_LINE, transparent: true, opacity: 0.85, depthWrite: false }));
    this.table.add(this.cue, this.line, this.lead, this.ghost);
  }

  private setKicker(): void {
    this.foosball = new Kicker();
    const steel = this.ink(0xb9b6b0, 0.3);
    const dark = this.ink(0x382d36);
    const teams = [this.ink([0xd9482c, 0x2f9c9c, 0xf5b83a, 0xf6ebd9, 0x5b4c58, 0x5c9a42][this.piece.c] ?? 0xd9482c, 0.5), this.ink(this.piece.c === 1 ? 0xd9482c : 0x2f7f9c, 0.5)];
    const skin = this.ink(0xf0c39a, 0.6);
    for (const rod of RODS) {
      const group = new THREE.Group();
      group.position.set(rod.x, 0.875, 0);
      const out = rod.side === 0 ? 1 : -1;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 1.02, 8).rotateX(Math.PI / 2), steel);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 12).rotateX(Math.PI / 2).translate(0, 0, out * 0.56), dark);
      group.add(bar, knob);
      for (let k = 0; k < rod.men; k += 1) {
        const z = (k - (rod.men - 1) / 2) * MAN_STEP;
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.046).translate(0, 0.005, z), teams[rod.side]!);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.05, 0.034).translate(0, -0.053, z), teams[rod.side]!);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10).translate(0, 0.058, z), skin);
        body.castShadow = true;
        group.add(body, leg, head);
      }
      this.rods.push(group);
      this.table.add(group);
    }
    this.foot = new THREE.Mesh(new THREE.SphereGeometry(KICK_R, 18, 14), this.ink(0xfff8e8, 0.4));
    this.foot.castShadow = true;
    this.table.add(this.foot);
  }

  private setArcade(): void {
    this.arcade = new Arcade();
    this.arcade.best = Number(localStorage.getItem(RECORD)) || 0;
    this.canvas = this.box.querySelector("canvas");
  }

  // ------------------------------------------------------------ hands

  private key(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const down = event.type === "keydown";
    const { code } = event;
    if (!["Escape", "Space", "Enter", "KeyE", "KeyA", "KeyD", "KeyW", "KeyS", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "ShiftLeft", "ShiftRight"].includes(code)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    if (!down || event.repeat) return;
    if (code === "Escape") this.close();
    else if (code === "Space" || code === "KeyE" || code === "Enter") this.hit();
  }
  private held(...codes: string[]): number { return codes.some((code) => this.keys.has(code)) ? 1 : 0; }

  private press(event: PointerEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest("[data-hit]")) {
      event.preventDefault();
      return this.hit();
    }
    const aim = target.closest<HTMLElement>("[data-aim]");
    if (aim) {
      event.preventDefault();
      aim.setPointerCapture(event.pointerId);
      this.drag = null;
      this.nudge = Number(aim.dataset.aim);
      return;
    }
    if (target.closest("button")) return;
    event.preventDefault();
    this.box.setPointerCapture(event.pointerId);
    if (this.kind === "automat") {
      if (this.arcade.state !== "play") return this.hit();
      this.finger = event.pointerId;
      return this.move(event);
    }
    if (this.kind === "kicker" && (event.pointerType === "mouse" || event.clientX > innerWidth * 0.55)) return this.hit();
    this.drag = { id: event.pointerId, y: event.clientY, from: this.kind === "kicker" ? this.foosball.sides[this.side].want : event.clientX };
  }

  private move(event: PointerEvent): void {
    if (this.kind === "automat") {
      if (this.finger !== event.pointerId || !this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      this.aimAt = Math.max(0, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.06) / 0.88));
      return;
    }
    if (this.kind === "kicker") {
      const flip = this.side === 0 ? 1 : -1;
      if (event.pointerType === "mouse") this.steer(flip * ((event.clientY - innerHeight / 2) / (innerHeight * 0.26)) * SLIDE);
      else if (this.drag?.id === event.pointerId) this.steer(this.drag.from + (flip * (event.clientY - this.drag.y) * SLIDE) / 62);
      return;
    }
    if (this.drag?.id !== event.pointerId) return;
    const by = event.clientX - this.drag.from;
    this.drag.from = event.clientX;
    if (this.cam === "free") {
      // Here the finger turns the view; the arrows aim
      this.orbit.yaw -= by * 0.006;
      this.orbit.pitch = Math.max(0.35, Math.min(1.45, this.orbit.pitch + (event.clientY - this.drag.y) * 0.005));
      this.drag.y = event.clientY;
      return;
    }
    if (!this.myTurn()) return;
    // Slow fingers aim finely
    this.angle += by * (Math.abs(by) < 3 ? 0.0016 : 0.0042);
  }

  private nudge = 0;

  private release(event: PointerEvent): void {
    this.nudge = 0;
    if (this.drag?.id === event.pointerId) this.drag = null;
    if (this.finger === event.pointerId) {
      this.finger = null;
      this.aimAt = null;
    }
  }
  private aimAt: number | null = null;

  private steer(to: number): void { this.foosball.slide(this.side, to); }

  private myTurn(): boolean { return !this.pool.moving && this.pool.winner === null && this.pool.turn === this.side; }

  private hit(): void {
    if (this.kind === "automat") {
      if (this.arcade.state !== "play" && this.time > 0.4) {
        this.arcade.start();
        playSfx("toggle");
      }
    } else if (this.kind === "kicker") {
      if (this.foosball.winner !== null) return this.again(true);
      this.foosball.kick(this.side);
      this.kicked = true;
    } else if (this.kind === "billard") {
      if (this.pool.winner !== null) return this.again(true);
      if (!this.myTurn()) return;
      if (this.power === null) {
        this.power = 0;
        return;
      }
      const power = Math.max(0.04, barAt(this.power * 1.2, 0));
      this.power = null;
      this.shoot(this.angle, power);
    }
  }
  private kicked = false;

  private shoot(angle: number, power: number): void {
    const a = Math.round(angle * 1e5) / 1e5;
    const b = Math.round(power * 1e4) / 1e4;
    this.pool.shoot(a, b);
    if (this.mate) this.tell("shot", [a, b]);
    this.paint();
  }

  // ------------------------------------------------------------ frame

  frame(dt: number): void {
    if (!this.kind) return;
    this.time += dt;
    if (this.kind === "billard") this.framePool(dt);
    else if (this.kind === "kicker") this.frameKicker(dt);
    else this.frameArcade(dt);
  }

  private framePool(dt: number): void {
    const { pool } = this;
    const mine = this.myTurn();
    if (mine) {
      const turn = (this.held("KeyD", "ArrowRight") - this.held("KeyA", "ArrowLeft")) || this.nudge;
      this.turned = turn ? this.turned + dt : 0;
      this.angle += turn * dt * (this.held("ShiftLeft", "ShiftRight") ? 0.12 : Math.min(1.5, 0.15 + this.turned * 1.1));
      if (this.power !== null) this.power += dt;
      this.showAim();
    } else if (this.mate && this.theirs) {
      this.angle += Math.atan2(Math.sin(this.theirs.angle - this.angle), Math.cos(this.theirs.angle - this.angle)) * (1 - Math.exp(-dt * 12));
    }
    // The neighbour takes a look, turns the cue and shoots
    if (!this.mate && !pool.moving && pool.winner === null && pool.turn === 1) {
      if (!this.plan) {
        this.plan = pool.think(0.62);
        this.thinking = 1.5;
      }
      this.thinking -= dt;
      const way = Math.atan2(Math.sin(this.plan.angle - this.angle), Math.cos(this.plan.angle - this.angle));
      this.angle += way * (1 - Math.exp(-dt * 5));
      if (this.thinking <= 0) {
        const { angle, power } = this.plan;
        this.plan = null;
        this.angle = angle;
        this.shoot(angle, power);
      }
    }
    if (pool.moving) this.theirs = null;
    const before = pool.moving;
    const shooter = pool.turn;
    const from = this.balls.map((_, n) => ({ x: pool.balls[n]!.x, z: pool.balls[n]!.z }));
    pool.step(dt);
    let loud = 0;
    for (const knock of pool.knocks.splice(0)) {
      if (knock < 0) playSfx("land");
      else loud = Math.max(loud, knock);
    }
    if (loud > 0) playSound("tap", Math.min(1, 0.25 + loud * 0.4));
    if (before && !pool.moving) {
      if (this.waiting) {
        pool.unpack(this.waiting);
        this.waiting = null;
      } else if (this.mate && shooter === this.side) this.tell("set", pool.pack());
      if (pool.word) this.host.say(shooter === this.side ? pool.word : `${this.other}: ${pool.word}`, 3);
      if (pool.winner === this.side) this.won(12);
      else if (pool.winner !== null) playSfx("lose");
      // Look at the next ball
      if (pool.winner === null && pool.turn === this.side) {
        const [cue, near] = [pool.balls[0]!, pool.targets(this.side).map((n) => pool.balls[n]!)];
        const best = near.sort((a, b) => Math.hypot(a.x - cue.x, a.z - cue.z) - Math.hypot(b.x - cue.x, b.z - cue.z))[0];
        if (best) this.angle = Math.atan2(best.z - cue.z, best.x - cue.x);
      }
      this.paint();
    }
    this.balls.forEach((mesh, n) => {
      const ball = pool.balls[n]!;
      mesh.visible = !ball.in;
      const [dx, dz] = [ball.x - from[n]!.x, ball.z - from[n]!.z];
      const way = Math.hypot(dx, dz);
      if (way > 1e-6 && way < 0.6) mesh.quaternion.premultiply(this.roll.setFromAxisAngle(this.axis.set(dz / way, 0, -dx / way), way / POOL_R));
      mesh.position.set(ball.x, POOL_TOP + POOL_R, ball.z);
    });
    const cue = pool.balls[0]!;
    const aims = !pool.moving && pool.winner === null && (mine || !this.mate || this.theirs !== null);
    for (const part of [this.cue, this.line, this.ghost, this.lead]) part!.visible = aims;
    if (aims) {
      const pull = mine && this.power !== null ? barAt(this.power * 1.2, 0) : !mine && this.theirs?.pull ? this.theirs.pull : 0.12 + Math.sin(this.time * 2) * 0.03;
      this.cue!.position.set(cue.x - Math.cos(this.angle) * (0.01 + pull * 0.24), POOL_TOP + POOL_R + 0.012, cue.z - Math.sin(this.angle) * (0.01 + pull * 0.24));
      this.cue!.rotation.set(0, -this.angle, -0.075, "YXZ");
      {
        const at = this.aimed(this.angle);
        for (const part of [this.line, this.ghost]) (part!.material as THREE.MeshBasicMaterial).color.setHex(mine ? OWN_LINE : THEIR_LINE);
        this.ghost!.position.set(at.x, POOL_TOP + 0.004, at.z);
        this.line!.position.set(cue.x, POOL_TOP + 0.003, cue.z);
        this.line!.rotation.y = -this.angle;
        this.line!.scale.x = Math.max(0.01, Math.hypot(at.x - cue.x, at.z - cue.z) - POOL_R);
        this.lead!.visible = at.to !== null;
        if (at.to) {
          const ball = pool.balls[at.hit]!;
          const good = pool.targets(pool.turn).includes(at.hit);
          (this.lead!.material as THREE.MeshBasicMaterial).color.setHex(!good ? 0xff5a3c : mine ? 0xffd35e : THEIR_LINE);
          this.lead!.position.set(ball.x, POOL_TOP + 0.003, ball.z);
          this.lead!.rotation.y = -Math.atan2(at.to.z, at.to.x);
          this.lead!.scale.x = 0.34;
        }
      }
    }
    const bar = this.box.querySelector<HTMLElement>(".hm-bar")!;
    const at = this.power === null ? 0 : barAt(this.power * 1.2, 0);
    bar.style.setProperty("--from", "0%");
    bar.style.setProperty("--wide", `${at * 100}%`);
    bar.style.setProperty("--at", `${at * 100}%`);
    const word = this.box.querySelector<HTMLButtonElement>("[data-hit]")!;
    const text = pool.winner !== null ? "Noch mal" : this.power === null ? "Stoßen" : "Jetzt!";
    if (word.textContent !== text) word.textContent = text;
    word.disabled = pool.winner === null && !mine;

    // Behind the cue ball while aiming, from above while they roll
    const tall = innerWidth < innerHeight * 0.8;
    if (this.cam === "top") this.view(dt, tall ? -0.3 : 0, tall ? 3.7 : 2.6, tall ? 0 : 0.3, 0, 0, 5);
    else if (this.cam === "side") tall ? this.view(dt, -2.1, 2.9, 0.4, 0.1, 0, 5) : this.view(dt, 0.25, 1.9, 1.5, 0, 0.02, 5);
    else if (this.cam === "free") {
      const { yaw, pitch } = this.orbit;
      const [turned, far] = tall ? [yaw - Math.PI / 2, this.orbit.far * 1.5] : [yaw, this.orbit.far];
      this.view(dt, Math.sin(turned) * Math.cos(pitch) * far, 0.8 + Math.sin(pitch) * far * 0.9, Math.cos(turned) * Math.cos(pitch) * far, 0, 0, 12);
    } else if (aims) {
      // Over the cue of whoever has it
      const [c, s] = [Math.cos(this.angle), Math.sin(this.angle)];
      this.view(dt, cue.x - c * (tall ? 1.05 : 0.82), 1.42, cue.z - s * (tall ? 1.05 : 0.82), cue.x + c * 0.5, cue.z + s * 0.5, 7);
    } else if (tall) this.view(dt, -1.62, 2.55, 0, 0.02, 0, 3); // upright phone: along the table
    else this.view(dt, 0, 2.35, 1.15, 0, 0.04, 3);
  }
  /** Way of the cue ball, worked out again only when the cue has turned or the balls lie differently. */
  private aimed(angle: number): ReturnType<Pool["aim"]> {
    const cue = this.pool.balls[0]!;
    const key = `${angle.toFixed(5)}|${cue.x}|${cue.z}|${this.pool.balls.reduce((sum, ball) => sum + (ball.in ? 0 : ball.x + ball.z * 3), 0)}`;
    if (key !== this.aimKey) [this.aimKey, this.aimWay] = [key, this.pool.aim(angle)];
    return this.aimWay!;
  }
  private aimKey = "";
  private aimWay: ReturnType<Pool["aim"]> | null = null;

  /** Lets the friend see where the own cue points, a few times a second and only when it moved. */
  private showAim(): void {
    if (!this.mate || this.time < this.sendAt) return;
    const pull = this.power === null ? 0 : Math.round(barAt(this.power * 1.2, 0) * 100) / 100;
    if (Math.abs(this.angle - this.told.angle) < 0.002 && Math.abs(pull - this.told.pull) < 0.04 && this.time - this.sendAt < 2) return;
    this.sendAt = this.time + 0.12;
    this.told = { angle: this.angle, pull };
    this.tell("aim", [Math.round(this.angle * 1e4) / 1e4, pull]);
  }

  private setCam(cam: Cam): void {
    this.cam = cam;
    try { localStorage.setItem(CAM_KEY, cam); } catch { /* private mode */ }
    this.box.dataset.cam = cam;
    for (const [id] of CAMS) this.box.querySelector(`[data-game="${id}"]`)?.setAttribute("aria-pressed", String(id === cam));
  }

  private readonly roll = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();

  /** Camera at a place of the table, looking at another one; never through a wall. */
  private view(dt: number, x: number, y: number, z: number, tx: number, tz: number, pace: number): void {
    const turn = (this.piece.r * Math.PI) / 2;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const room = ROOMS.find((one) => this.piece.x > one.x0 && this.piece.x < one.x1 && this.piece.z > one.z0 && this.piece.z < one.z1);
    const place = (lx: number, lz: number): [number, number] => [this.piece.x + lx * c + lz * s, this.piece.z - lx * s + lz * c];
    const [wx, wz] = place(x, z);
    this.spot.set(room ? Math.max(room.x0 + 0.3, Math.min(room.x1 - 0.3, wx)) : wx, y, room ? Math.max(room.z0 + 0.3, Math.min(room.z1 - 0.3, wz)) : wz);
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * pace);
    this.eye.lerp(this.spot, k);
    const [ax, az] = place(tx, tz);
    const [dx, dy, dz] = [ax - this.eye.x, 0.8 - this.eye.y, az - this.eye.z];
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    this.look.yaw += Math.atan2(Math.sin(yaw - this.look.yaw), Math.cos(yaw - this.look.yaw)) * (this.fresh ? 1 : 1 - Math.exp(-dt * (pace + 4)));
    this.look.pitch += (pitch - this.look.pitch) * (this.fresh ? 1 : 1 - Math.exp(-dt * (pace + 4)));
    this.fresh = false;
    this.host.scene().pose(this.eye.x, this.eye.y, this.eye.z, this.look.yaw, this.look.pitch);
  }

  private frameKicker(dt: number): void {
    const game = this.foosball;
    const me = this.side;
    const flip = me === 0 ? 1 : -1;
    const keys = this.held("KeyS", "ArrowDown") - this.held("KeyW", "ArrowUp");
    if (keys) this.steer(game.sides[me].want + flip * keys * dt * 0.62);
    if (!this.mate) game.play(1, dt, 0.5);
    const told = game.events.splice(0);
    const { winner } = game;
    const score: [number, number] = [...game.score];
    game.step(dt);
    const seen = game.events.splice(0);
    if (!this.hosting) {
      // The guest only guesses between two messages; goals are counted by the host
      game.score = score;
      game.winner = winner;
    }
    for (const event of [...told, ...(this.hosting ? seen : seen.filter((one) => !one.startsWith("goal")))]) {
      if (event === "kick") playSfx("block");
      else if (event === "wall" || event === "man") playSound("tap", 0.5);
      else {
        const own = event === (me === 0 ? "goal0" : "goal1");
        playSfx(own ? "goal" : "reject");
        this.host.say(own ? "Tor!" : `Tor für ${this.other}`, 2);
        this.paint();
      }
    }
    if (game.winner !== null && !this.ended) {
      this.ended = true;
      if (game.winner === me) this.won(8);
      else playSfx("lose");
      this.paint();
    } else if (game.winner === null) this.ended = false;
    if (this.mate && (this.time > this.sendAt || this.kicked)) {
      this.sendAt = this.time + 0.066;
      if (this.hosting) this.tell("k", game.pack());
      else this.tell("m", [Math.round(game.sides[1].want * 1e4) / 1e4, this.kicked ? 1 : 0]);
    }
    this.kicked = false;
    RODS.forEach((rod, r) => {
      const side = game.sides[rod.side];
      const group = this.rods[r]!;
      group.position.z = side.slide;
      const t = side.kick;
      const to = rod.side === 0 ? 1 : -1;
      const swing = t < 0.07 ? -0.7 * (t / 0.07) : t < 0.16 ? -0.7 + 2 * ((t - 0.07) / 0.09) : t < 0.42 ? 1.3 * (1 - (t - 0.16) / 0.26) : 0;
      group.rotation.z = swing * to;
    });
    const foot = this.foot!;
    foot.visible = game.winner === null;
    const high = game.wait > 0 ? Math.min(0.24, game.wait * 0.6) : 0;
    foot.position.set(Math.max(-FIELD.x - 0.03, Math.min(FIELD.x + 0.03, game.x)), 0.775 + KICK_R + high, game.z);
    foot.rotation.z -= game.vx * dt * 30;
    foot.rotation.x += game.vz * dt * 30;
    const tall = innerWidth < innerHeight * 0.8;
    this.view(dt, 0, tall ? 2.55 : 1.78, flip * (tall ? 0.95 : 0.66), 0, flip * (tall ? 0.1 : 0.03), 5);
  }
  private ended = false;

  private frameArcade(dt: number): void {
    const game = this.arcade;
    const before = game.state;
    const keys = { left: !!this.held("KeyA", "ArrowLeft"), right: !!this.held("KeyD", "ArrowRight"), fire: !!this.held("Space", "KeyE", "Enter") || this.finger !== null, to: this.aimAt };
    // Even steps, however slow the picture comes
    for (let left = Math.min(dt, 0.12); left > 1e-6; left -= 1 / 60) game.step(Math.min(left, 1 / 60), keys);
    for (const sound of game.sounds.splice(0)) {
      if (sound === "shot") playSound("squirt", 0.35);
      else playSfx(sound === "hit" ? "click" : sound === "hurt" ? "reject" : sound === "wave" ? "goal" : "lose");
    }
    if (before === "play" && game.state === "over") {
      localStorage.setItem(RECORD, String(game.best));
      const got = wallet.earn("trick", Math.min(20, Math.floor(game.score / 400)));
      if (got > 0) this.host.say(`+${got} Taler`, 3);
      this.tell("score", [game.score]);
      this.paint();
    }
    const c = this.canvas?.getContext("2d");
    if (c) {
      c.setTransform(3, 0, 0, 3, 0, 0);
      c.imageSmoothingEnabled = false;
      game.draw(c);
    }
    // In front of the machine
    this.view(dt, 0, 1.52, 1.15, 0, -0.4, 6);
  }

  private get other(): string { return this.mate?.name ?? this.rival; }

  private paint(): void {
    if (!this.kind) return;
    const [title, line] = [this.box.querySelector(".hg-card b")!, this.box.querySelector(".hg-card span")!];
    if (this.kind === "automat") {
      title.textContent = "Möwenalarm";
      line.textContent = "Alle Möwen treffen, Kleckse meiden";
    } else if (this.kind === "kicker") {
      const { score, winner } = this.foosball;
      const me = this.side;
      title.textContent = `Du ${score[me]} : ${score[me === 0 ? 1 : 0]} ${this.other}`;
      line.textContent = winner === null ? `Wer zuerst ${KICKER_WIN} Tore hat, gewinnt` : winner === me ? "Gewonnen! Schuss startet neu" : `${this.other} gewinnt. Schuss startet neu`;
    } else {
      const { pool } = this;
      const own = pool.groupFor(this.side);
      const names = ["", "Volle", "Halbe"];
      const left = own === 0 ? 0 : pool.left(own);
      title.textContent = "Billard";
      const turn = this.box.querySelector<HTMLElement>(".hg-turn")!;
      const mine = (pool.winner ?? pool.turn) === this.side;
      turn.textContent = pool.winner !== null ? (mine ? "Gewonnen!" : `${this.other} gewinnt`) : mine ? "Du bist dran" : `${this.other} ist dran`;
      turn.classList.toggle("mine", mine);
      line.textContent = own === 0 ? `Gegen ${this.other} · Volle oder Halbe?` : left ? `Du: ${names[own]}, noch ${left} · ${this.other}: noch ${pool.left(own === 1 ? 2 : 1)}` : `Jetzt die Schwarze · ${this.other}: noch ${pool.left(own === 1 ? 2 : 1)}`;
    }
  }
}
