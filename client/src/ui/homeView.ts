/** The own home from inside: walking through it, visiting friends and furnishing it from above. */
import type * as THREE from "three";
import {
  FIXED, HELPERS_MAX, HOME_DOOR, HOME_FLOORS, HOME_STEP, HOME_WALLS, PIECES, PIECES_MAX, PIECE_PAINTS, homeBlocked, homeGround, homeKind, homeProblem, homeTitle, inPool, roomAt, snapHome,
  type Home, type HomeKind, type HomePiece, type RoomId, type SnowboardPosePayload,
} from "../../../shared/src/index.ts";
import { playSfx, playSound } from "../audio/sfx.ts";
import { wallet } from "../game/wallet.ts";
import { hasPaint } from "../render/homeModels.ts";
import { HomePictures, HomeScene, paintHex, type Cup } from "../render/homeScene.ts";
import { PeerFigures } from "../render/peerFigures.ts";
import { WalkMode } from "./walkMode.ts";
import type { AvatarConfig } from "./avatarConfig.ts";

export type HomeRide = "car" | "pitbike" | "bmx" | "sled";
export interface HomeHost {
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
  low(): boolean;
  night(): number;
  avatar(): AvatarConfig;
  sign(name: string): THREE.Sprite;
  save(home: Home): void;
  /** Names of the others in the city. */
  friends(): string[];
  /** Off with something from the garage. */
  ride(kind: HomeRide): void;
  left(): void;
}

/** In a relayed figure: it walks in the home of this dwelling and not in the city. */
export const HOME_TAG = "Zuhause:";
const EYE = 1.7;
const RIDES: readonly [HomeRide, string][] = [["car", "Auto fahren"], ["pitbike", "Pitbike fahren"], ["bmx", "BMX fahren"], ["sled", "Schneemobil fahren"]];
const TABS: readonly [HomeKind["group"] | "farben" | "freunde", string][] = [["wohnen", "Wohnen"], ["schlafen", "Schlafen"], ["spass", "Spaß"], ["deko", "Deko"], ["garten", "Garten"], ["farben", "Farben"], ["freunde", "Freunde"]];
const PLACES: readonly [RoomId, string][] = [["living", "Wohnen"], ["bed", "Schlafen"], ["hall", "Flur"], ["garden", "Garten"]];
const WORDS: Record<string, [on: string, off: string]> = { light: ["Licht aus", "Licht an"], screen: ["Ausschalten", "Einschalten"], fire: ["Feuer aus", "Feuer an"], music: ["Musik aus", "Musik an"], piano: ["Klavier spielen", "Klavier spielen"], punch: ["Boxen", "Boxen"], cat: ["Katze streicheln", "Katze streicheln"] };
const FLOOR_LOOK = ["#d2a05c", "#6d4534", "#c4644a", "#dcc6a6"];
const taler = (n: number): string => `<span class="coins">${n.toLocaleString("de-DE")}</span>`;
const coarse = (): boolean => window.matchMedia("(pointer: coarse)").matches;

export class HomeView {
  active = false;
  scene: HomeScene | null = null;
  readonly walk: WalkMode;
  /** Whose home, and whether it is the own one. */
  home!: Home;
  mine = false;
  /** Own home, or a friend who may furnish. */
  may = false;
  private guest: { name: string; open: () => void; left: number } | null = null;
  private peers: PeerFigures | null = null;
  private pictures: HomePictures | null = null;
  private readonly hud = document.createElement("div");
  private tab: (typeof TABS)[number][0] = "wohnen";
  private chosen: HomePiece | null = null;
  /** Tapped once in the shop; the next tap buys. */
  private sure = "";
  private seen: unknown = null;
  private switching = false;
  private offerWait = 0;
  private offered: { piece?: HomePiece; ride?: HomeRide; out?: true; let?: true } | null = null;
  private wet = false;
  private song = 0;
  private saveAt = 0;
  private dirty = false;
  private noteLeft = 0;
  private readonly past: string[] = [];
  private readonly fingers = new Map<number, { x: number; y: number; button: number }>();
  private moved = 0;
  private pinch: { apart: number; turn: number } | null = null;
  private drag: { piece: HomePiece; dx: number; dz: number; from: { x: number; z: number }; before: string } | null = null;
  private readonly off: (() => void)[] = [];
  private stopWallet: (() => void) | null = null;

  constructor(private readonly host: HomeHost) {
    this.walk = new WalkMode({
      canvas: () => host.canvas, ended: () => { if (!this.switching) this.exit(); }, eye: EYE, speed: 4.2,
      blocked: (x, z) => homeBlocked(x, z, this.home.pieces),
      groundY: homeGround,
      footing: (x, z) => (inPool(x, z) ? "stepWater" : roomAt(x, z)?.id !== "garden" ? (this.home.floor < 2 ? "stepWood" : "stepStreet") : z > -7.6 && x < 3.4 && x > -9.4 ? "stepWood" : "stepGrass"),
      pose: (x, y, z, yaw, pitch) => this.scene?.pose(x, y, z, yaw, pitch),
      rescue: (x, z) => this.freeSpot(x, z),
      pick: (x, y) => this.tapped(x, y),
      body: () => (this.scene ? { parent: this.scene.people, avatar: host.avatar() } : null),
      gestures: true,
      onOffer: () => this.takeOffer(),
    }, "home");
    this.hud.id = "home-hud";
    this.hud.hidden = true;
    this.hud.innerHTML = `
      <div class="hm-plate"><b></b><span></span></div>
      <div class="hm-top"><button type="button" class="hm-edit" data-act="edit" title="Einrichten (B)">Einrichten</button><button type="button" class="hm-out" data-act="out">Rausgehen</button></div>
      <div class="hm-places" role="group" aria-label="Ansicht">${PLACES.map(([id, name]) => `<button type="button" data-room="${id}">${name}</button>`).join("")}</div>
      <p class="hm-say" role="status"></p>
      <div class="hm-ring" role="alert" hidden><b></b><button type="button" data-act="let">Aufmachen</button><button type="button" data-act="later">Gerade nicht</button></div>
      <div class="hm-tools" hidden><b></b><div class="hm-paints"></div><button type="button" data-act="turn">Drehen</button><button type="button" data-act="away">Weg</button></div>
      <div class="hm-shop"><div class="hm-tabs" role="tablist">${TABS.map(([id, name]) => `<button type="button" role="tab" data-tab="${id}">${name}</button>`).join("")}</div>
        <span class="hm-coins"></span><button type="button" class="hm-undo" data-act="undo">Zurück</button><button type="button" class="hm-done" data-act="edit">Fertig</button>
        <div class="hm-list" role="tabpanel"></div></div>`;
    document.body.append(this.hud);
    this.hud.addEventListener("click", (event) => this.click((event.target as HTMLElement).closest("button")));
  }

  private el<T extends HTMLElement = HTMLElement>(selector: string): T { return this.hud.querySelector<T>(selector)!; }
  get editing(): boolean { return this.scene?.editing ?? false; }

  enter(home: Home, mine: boolean, may: boolean, cups: readonly Cup[]): void {
    if (this.active) this.close();
    this.active = true;
    this.mine = mine;
    this.may = may;
    this.guest = null;
    this.home = structuredClone(home);
    this.seen = home;
    this.chosen = null;
    this.past.length = 0;
    this.dirty = false;
    this.wet = false;
    this.scene = new HomeScene(this.host.renderer, this.host.low(), this.host.avatar());
    this.scene.setNight(this.host.night());
    this.scene.sync(this.home);
    for (const piece of this.home.pieces) if (homeKind(piece.k)?.use === "music") this.scene.setOn(piece, false);
    this.scene.decorate(cups, this.home.boards);
    this.peers = new PeerFigures((name) => this.host.sign(name), () => null);
    this.scene.people.add(this.peers.group);
    this.hud.hidden = false;
    this.el(".hm-edit").hidden = !may;
    this.el("[data-tab=freunde]").hidden = !mine;
    this.el(".hm-plate b").textContent = homeTitle(home, mine ? home.owner : null);
    this.listen();
    this.stopWallet = wallet.watch(() => { if (this.editing) this.paint(); });
    // Guests come in beside the host, never inside them
    const spots = [[0, 0], [-1.4, -0.2], [-0.7, -0.9], [0.7, -0.9], [1.4, -0.2]] as const;
    const free = spots.slice(mine ? 0 : 1).filter(([x, z]) => !homeBlocked(HOME_DOOR.x + x, HOME_DOOR.z + z, this.home!.pieces));
    const [dx, dz] = (mine ? free[0] : free[Math.floor(Math.random() * free.length)]) ?? spots[0];
    this.toWalk(HOME_DOOR.x + dx, HOME_DOOR.z + dz, HOME_DOOR.yaw);
    this.paint();
  }

  /** The home as the city knows it now. */
  sync(home: Home): void {
    if (home === this.seen || !this.scene) return;
    this.seen = home;
    // While furnishing the own hand decides
    if (this.editing || this.dirty) return;
    const before = JSON.stringify(this.home);
    if (before === JSON.stringify(home)) return;
    this.home = structuredClone(home);
    this.scene.sync(this.home);
  }

  cups(cups: readonly Cup[]): void { this.scene?.decorate(cups, this.home.boards); }

  private toWalk(x: number, z: number, yaw: number): void {
    this.switching = true;
    this.walk.exit();
    this.switching = false;
    const at = this.freeSpot(x, z) ?? { x, z };
    this.walk.enter(at.x, at.z, yaw);
    this.walk.say(coarse() ? "Links laufen · rechts umsehen · Sachen antippen" : `WASD laufen · Maus umsehen · V Ansicht${this.may ? " · B Einrichten" : ""} · Esc raus`);
  }

  private freeSpot(x: number, z: number): { x: number; z: number } | null {
    for (let r = 0; r < 9; r += 0.3) for (let a = 0; a < 6.28; a += r ? Math.min(1.5, 0.35 / r) : 7) {
      const spot = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r };
      if (!homeBlocked(spot.x, spot.z, this.home.pieces)) return spot;
    }
    return null;
  }

  // ------------------------------------------------------------ walking

  private lookForOffer(dt: number): void {
    this.offerWait -= dt;
    if (this.offerWait > 0) return;
    this.offerWait = 0.2;
    const { x, z, yaw } = this.walk;
    let best = 1.5;
    this.offered = null;
    let text: string | null = null;
    /** Distance to the edge; what lies behind the back counts as farther away. */
    const near = (box: { x0: number; z0: number; x1: number; z1: number }): number => {
      const dx = Math.max(box.x0 - x, 0, x - box.x1);
      const dz = Math.max(box.z0 - z, 0, z - box.z1);
      const [mx, mz] = [(box.x0 + box.x1) / 2 - x, (box.z0 + box.z1) / 2 - z];
      const ahead = (-Math.sin(yaw) * mx - Math.cos(yaw) * mz) / (Math.hypot(mx, mz) || 1);
      return Math.hypot(dx, dz) + (ahead < 0.2 ? 0.8 : 0);
    };
    RIDES.forEach(([ride, name], i) => {
      const d = near(FIXED[i]!);
      if (d < best) { best = d; this.offered = { ride }; text = name; }
    });
    for (const piece of this.home.pieces) {
      const kind = homeKind(piece.k);
      const words = kind?.use && WORDS[kind.use];
      if (!words) continue;
      const half = Math.max(kind.w, kind.d) / 2;
      const d = near({ x0: piece.x - half, x1: piece.x + half, z0: piece.z - half, z1: piece.z + half });
      if (d < best) { best = d; this.offered = { piece }; text = words[this.scene!.isOn(piece) ? 0 : 1]; }
    }
    if (z > 8.7 && x > -0.4 && x < 1.7 && Math.cos(yaw) < 0) { this.offered = { out: true }; text = "Rausgehen"; }
    if (this.guest) { this.offered = { let: true }; text = `${this.guest.name} hereinlassen`; }
    this.walk.offer(text);
  }

  private takeOffer(): void {
    const offer = this.offered;
    if (offer?.piece) this.use(offer.piece);
    else if (offer?.ride) this.leaveFor(offer.ride);
    else if (offer?.out) this.exit();
    else if (offer?.let) this.letIn();
    this.offerWait = 0;
  }

  /** Somebody stands at the door. */
  ring(name: string, open: () => void): void {
    playSound("bell");
    this.guest = { name, open, left: 25 };
    this.paintGuest();
  }

  private letIn(): void {
    this.guest?.open();
    if (this.guest) playSfx("toggle");
    this.guest = null;
    this.paintGuest();
  }

  private paintGuest(): void {
    this.el(".hm-ring").hidden = !this.guest;
    if (this.guest) this.el(".hm-ring b").textContent = `${this.guest.name} klingelt`;
  }

  private leaveFor(ride: HomeRide): void {
    this.close();
    this.host.left();
    this.host.ride(ride);
  }

  private use(piece: HomePiece): void {
    const use = homeKind(piece.k)?.use;
    if (!use || !this.scene) return;
    const on = this.scene.use(piece);
    if (use === "piano") playSound("piano");
    else if (use === "punch") playSfx("punch");
    else if (use === "cat") playSound("meow");
    else playSound("tap");
    if (use === "music") {
      this.song = 0;
      // One tune is enough
      if (on) for (const other of this.home.pieces) if (other !== piece && homeKind(other.k)?.use === "music") this.scene.setOn(other, false);
    }
  }

  private tapped(x: number, y: number): boolean {
    const piece = this.scene?.pick(x, y, this.host.canvas.getBoundingClientRect(), this.home.pieces, 7);
    if (piece) this.use(piece);
    return false;
  }

  // ------------------------------------------------------------ furnishing

  private setEditing(on: boolean): void {
    const scene = this.scene;
    if (!scene || on === scene.editing || (on && !this.may)) return;
    this.sure = "";
    this.choose(null);
    if (on) {
      const { x, z, yaw } = this.walk;
      this.switching = true;
      this.walk.exit();
      this.switching = false;
      this.back = { x, z, yaw };
      const room = roomAt(x, z)?.id ?? "living";
      scene.look(room === "garage" ? "living" : room);
      this.tab = room === "garden" ? "garten" : room === "bed" ? "schlafen" : "wohnen";
      this.say(coarse() ? "Möbel antippen und schieben · zwei Finger drehen und zoomen" : "Möbel ziehen · R drehen · Entf weg · rechte Maustaste dreht die Ansicht");
    }
    scene.setEditing(on);
    if (!on) {
      this.flushSave();
      this.toWalk(this.back.x, this.back.z, this.back.yaw);
    }
    this.paint();
  }
  private back = { x: 0, z: 0, yaw: 0 };

  private say(text: string, seconds = 5): void {
    this.el(".hm-say").textContent = text;
    this.noteLeft = seconds;
  }

  private remember(before = JSON.stringify(this.home)): void {
    this.past.push(before);
    if (this.past.length > 40) this.past.shift();
  }

  private changed(): void {
    this.scene?.sync(this.home);
    this.scene?.choose(this.chosen, this.home.pieces);
    this.dirty = true;
    this.saveAt = performance.now() + 500;
    this.paint();
  }

  private flushSave(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.host.save(structuredClone(this.home));
  }

  private choose(piece: HomePiece | null): void {
    this.chosen = piece;
    this.scene?.choose(piece, this.home.pieces);
    this.paint();
  }

  private add(kind: HomeKind): void {
    if (this.home.pieces.length >= PIECES_MAX) return void this.say("Mehr passt nicht ins Haus. Räum erst etwas weg.");
    if (kind.price > 0 && !wallet.owns(`h_${kind.id}`)) {
      if (this.sure !== kind.id) {
        this.sure = kind.id;
        if (wallet.coins < kind.price) this.say(`Dafür fehlen dir noch ${(kind.price - wallet.coins).toLocaleString("de-DE")} Taler. Die gibt es für Tricks und Fahrten.`);
        return this.paint();
      }
      this.sure = "";
      if (wallet.buy(`h_${kind.id}`) !== "ok") return void playSfx("reject");
      playSfx("cash");
    }
    this.sure = "";
    const o = this.scene!.orbit;
    const like = this.home.pieces.filter((piece) => piece.k === kind.id).at(-1);
    const spot = this.roomFor({ k: kind.id, x: snapHome(o.x), z: snapHome(o.z), r: like?.r ?? 0, c: like?.c ?? 0 });
    if (!spot) return void (playSfx("reject"), this.say("Dafür ist kein Platz mehr frei."));
    this.remember();
    this.home.pieces.push(spot);
    this.chosen = spot;
    // Never put down out of sight
    if (Math.hypot(spot.x - o.x, spot.z - o.z) > o.far * 0.3) { o.x = spot.x; o.z = spot.z; }
    playSound("buildWood", 0.7);
    this.changed();
  }

  private roomFor(piece: HomePiece): HomePiece | null {
    let best: HomePiece | null = null;
    let near = Infinity;
    for (let r = 0; r < 4; r += 1) for (let x = -14.75; x < 15; x += HOME_STEP * 2) for (let z = -24.75; z < 10; z += HOME_STEP * 2) {
      const d = Math.hypot(x - piece.x, z - piece.z) + r * 1.5;
      if (d >= near) continue;
      const here = { ...piece, x: snapHome(x), z: snapHome(z), r: (piece.r + r) % 4 };
      if (!homeProblem(here, this.home.pieces)) { best = here; near = d; }
    }
    return best;
  }

  private turn(): void {
    const piece = this.chosen;
    if (!piece) return;
    const before = JSON.stringify(this.home);
    const others = this.home.pieces.filter((other) => other !== piece);
    // Moves aside a little when it gets stuck
    for (const step of [0, 1, 2, 3, 4]) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
      const next = { ...piece, r: (piece.r + 1) % 4, x: snapHome(piece.x + dx * step * HOME_STEP), z: snapHome(piece.z + dz * step * HOME_STEP) };
      if (homeProblem(next, others)) continue;
      this.remember(before);
      Object.assign(piece, next);
      playSound("tab");
      return this.changed();
    }
    playSfx("reject");
    this.say("Zum Drehen ist hier zu wenig Platz.");
  }

  private away(): void {
    if (!this.chosen) return;
    this.remember();
    this.home.pieces = this.home.pieces.filter((piece) => piece !== this.chosen);
    this.chosen = null;
    playSound("close");
    this.changed();
  }

  private undo(): void {
    const last = this.past.pop();
    if (!last) return;
    this.home = JSON.parse(last) as Home;
    this.chosen = null;
    this.changed();
  }

  private click(button: HTMLButtonElement | null): void {
    if (!button) return;
    const { act, tab, room, piece, paint, wall, floor, friend } = button.dataset;
    if (act === "edit") this.setEditing(!this.editing);
    else if (act === "out") this.exit();
    else if (act === "let") this.letIn();
    else if (act === "later") { this.guest = null; this.paintGuest(); }
    else if (friend) this.trust(friend);
    else if (act === "turn") this.turn();
    else if (act === "away") this.away();
    else if (act === "undo") this.undo();
    else if (room) this.scene?.look(room as RoomId);
    else if (tab) {
      this.tab = tab as typeof this.tab;
      this.sure = "";
      this.el(".hm-list").scrollLeft = 0;
      this.paint();
    } else if (piece) this.add(homeKind(piece)!);
    else if (paint && this.chosen) {
      this.remember();
      this.chosen.c = Number(paint);
      this.changed();
    } else if (wall || floor) {
      this.remember();
      if (wall) this.home.wall = Number(wall);
      if (floor) this.home.floor = Number(floor);
      this.changed();
    }
    button.blur();
  }

  /** Friends who may furnish here too. */
  private trust(name: string): void {
    const { helpers } = this.home;
    if (helpers.includes(name)) this.home.helpers = helpers.filter((one) => one !== name);
    else if (helpers.length < HELPERS_MAX) this.home.helpers = [...helpers, name];
    else return void this.say(`Mehr als ${HELPERS_MAX} Freunde gehen nicht.`);
    playSound("tab");
    this.changed();
  }

  private listKey = "";
  private paint(): void {
    const edit = this.editing;
    this.hud.dataset.edit = String(edit);
    const count = this.home.pieces.length;
    this.el(".hm-plate span").textContent = edit ? `${count} von ${PIECES_MAX} Sachen` : this.mine ? "" : this.may ? "Du darfst mit einrichten" : "Zu Besuch";
    const tools = this.el(".hm-tools");
    const piece = this.chosen;
    tools.hidden = !edit || !piece;
    if (piece) {
      tools.querySelector("b")!.textContent = homeKind(piece.k)!.name;
      const paints = tools.querySelector(".hm-paints")!;
      paints.innerHTML = hasPaint(piece.k) ? PIECE_PAINTS.map((_, i) => `<button type="button" data-paint="${i}" aria-label="Farbe ${i + 1}" aria-pressed="${i === piece.c}" style="--c:${paintHex(i)}"></button>`).join("") : "";
    }
    if (!edit) return void (this.listKey = "");
    this.el<HTMLButtonElement>(".hm-undo").disabled = this.past.length === 0;
    this.el(".hm-coins").innerHTML = taler(wallet.coins);
    for (const button of this.hud.querySelectorAll<HTMLElement>("[data-tab]")) button.setAttribute("aria-selected", String(button.dataset.tab === this.tab));
    const kinds = PIECES.filter((kind) => kind.group === this.tab);
    const key = `${this.tab}|${this.sure}|${this.tab === "farben" ? `${this.home.wall}${this.home.floor}` : this.tab === "freunde" ? `${this.home.helpers}|${this.host.friends()}` : kinds.map((kind) => (wallet.owns(`h_${kind.id}`) ? 1 : wallet.coins >= kind.price ? 2 : 3)).join("")}`;
    if (key === this.listKey) return;
    this.listKey = key;
    const list = this.el(".hm-list");
    if (this.tab === "freunde") {
      const names = [...new Set([...this.home.helpers, ...this.host.friends()])];
      list.innerHTML = names.length ? `<div class="hm-colours"><b>Darf mit einrichten</b><div></div></div>` : "<p>Sobald Freunde in der Stadt sind, kannst du hier auswählen, wer mit einrichten darf.</p>";
      for (const name of names) {
        const button = document.createElement("button");
        const on = this.home.helpers.includes(name);
        Object.assign(button, { type: "button", className: "word", textContent: on ? `${name} ✓` : name });
        button.dataset.friend = name;
        button.setAttribute("aria-pressed", String(on));
        list.querySelector("div div")!.append(button);
      }
      return;
    }
    if (this.tab === "farben") {
      list.innerHTML = `<div class="hm-colours"><b>Wände</b><div>${HOME_WALLS.map((hex, i) => `<button type="button" data-wall="${i}" aria-label="Wandfarbe ${i + 1}" aria-pressed="${i === this.home.wall}" style="--c:#${hex.toString(16).padStart(6, "0")}"></button>`).join("")}</div></div>
        <div class="hm-colours"><b>Boden</b><div>${HOME_FLOORS.map((name, i) => `<button type="button" class="word" data-floor="${i}" aria-pressed="${i === this.home.floor}" style="--c:${FLOOR_LOOK[i]}">${name}</button>`).join("")}</div></div>`;
      return;
    }
    this.pictures ??= new HomePictures(this.host.renderer);
    list.innerHTML = kinds.map((kind) => {
      const got = kind.price === 0 || wallet.owns(`h_${kind.id}`);
      const sure = this.sure === kind.id;
      const poor = !got && wallet.coins < kind.price;
      const tag = got ? "" : sure && !poor ? "Kaufen?" : taler(kind.price);
      return `<button type="button" class="hm-card${sure && !poor ? " sure" : ""}${poor ? " poor" : ""}" data-piece="${kind.id}"><img src="${this.pictures!.of(kind.id)}" alt="" draggable="false"><span>${kind.name}</span><i>${tag}</i></button>`;
    }).join("");
  }

  // ------------------------------------------------------------ friends

  friend(pose: SnowboardPosePayload, avatar: AvatarConfig | null): void { this.peers?.set({ ...pose, gear: "walk", trick: pose.trick.split("@")[1] ? `@${pose.trick.split("@")[1]}` : "" }, avatar); }
  friendGone(id: string): void { this.peers?.remove(id); }
  /** The own figure for the others, null while it is not on its feet. */
  get figure(): { x: number; y: number; z: number; yaw: number; trick: string } | null {
    return this.walk.active ? { x: this.walk.x, y: homeGround(this.walk.x, this.walk.z), z: this.walk.z, yaw: this.walk.facing, trick: `${HOME_TAG}${this.home.cell}${this.walk.move.trick}` } : null;
  }

  // ------------------------------------------------------------ frame

  frame(dt: number): void {
    const scene = this.scene;
    if (!scene) return;
    scene.setNight(this.host.night());
    if (this.walk.active) {
      this.walk.update(dt);
      if (!this.active) return;
      this.lookForOffer(dt);
      const wet = inPool(this.walk.x, this.walk.z);
      if (wet !== this.wet) {
        this.wet = wet;
        if (wet) playSfx("splash");
      }
    }
    if (this.guest && (this.guest.left -= dt) <= 0) {
      this.guest = null;
      this.paintGuest();
    }
    this.playSong(dt);
    if (this.peers) {
      this.peers.eye.copy(this.scene!.camera.position);
      this.peers.update();
    }
    if (this.noteLeft > 0) {
      this.noteLeft -= dt;
      if (this.noteLeft <= 0) this.el(".hm-say").textContent = "";
    }
    if (this.dirty && performance.now() > this.saveAt && !this.drag) this.flushSave();
    scene.update(dt, this.host.canvas.clientWidth, this.host.canvas.clientHeight);
    scene.render();
  }

  private playSong(dt: number): void {
    const player = this.home.pieces.find((piece) => homeKind(piece.k)?.use === "music" && this.scene!.isOn(piece));
    if (!player) return;
    this.song -= dt;
    if (this.song > 0) return;
    this.song = 4.8;
    const far = this.walk.active ? Math.hypot(player.x - this.walk.x, player.z - this.walk.z) : 6;
    playSound("record", Math.max(0.12, 1 - far / 18));
  }

  exit(): void {
    if (!this.active) return;
    this.close();
    this.host.left();
  }

  private close(): void {
    this.flushSave();
    this.active = false;
    this.switching = true;
    this.walk.exit();
    this.switching = false;
    for (const stop of this.off.splice(0)) stop();
    this.stopWallet?.();
    this.fingers.clear();
    this.drag = null;
    this.chosen = null;
    this.hud.hidden = true;
    this.peers?.keep(new Set());
    this.peers = null;
    this.scene?.dispose();
    this.scene = null;
  }

  /** Dragging furniture and the view while looking from above. */
  private listen(): void {
    const on = (target: EventTarget, type: string, fn: (event: any) => void): void => {
      const options = { capture: true, passive: false };
      const guarded = (event: Event): void => { if (this.editing) fn(event); };
      target.addEventListener(type, guarded, options);
      this.off.push(() => target.removeEventListener(type, guarded, options));
    };
    // With the mouse caught in the view, the button is out of reach
    const furnish = (event: KeyboardEvent): void => {
      if (event.code !== "KeyB" || event.repeat || event.ctrlKey || event.metaKey || !this.may) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.setEditing(!this.editing);
    };
    window.addEventListener("keydown", furnish, true);
    this.off.push(() => window.removeEventListener("keydown", furnish, true));
    const canvas = this.host.canvas;
    const rect = (): DOMRect => canvas.getBoundingClientRect();
    on(canvas, "contextmenu", (event: Event) => event.preventDefault());
    on(canvas, "pointerdown", (event: PointerEvent) => {
      event.stopImmediatePropagation();
      this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, button: event.button });
      this.pinch = null;
      try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic pointer */ }
      if (this.fingers.size > 1) {
        this.moved = 99;
        return this.drop();
      }
      this.moved = 0;
      if (event.button !== 0) return;
      const scene = this.scene!;
      const piece = scene.pick(event.clientX, event.clientY, rect(), this.home.pieces);
      const spot = piece && scene.floorAt(event.clientX, event.clientY, rect());
      if (!piece || !spot) return;
      this.drag = { piece, dx: piece.x - spot.x, dz: piece.z - spot.z, from: { x: piece.x, z: piece.z }, before: JSON.stringify(this.home) };
      if (piece !== this.chosen) this.choose(piece);
    });
    on(canvas, "pointermove", (event: PointerEvent) => {
      event.stopImmediatePropagation();
      const finger = this.fingers.get(event.pointerId);
      const scene = this.scene;
      if (!finger || !scene) return;
      const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y];
      finger.x = event.clientX;
      finger.y = event.clientY;
      this.moved += Math.hypot(dx, dy);
      if (this.fingers.size > 1) {
        const [a, b] = [...this.fingers.values()];
        const now = { apart: Math.hypot(a!.x - b!.x, a!.y - b!.y), turn: Math.atan2(b!.y - a!.y, b!.x - a!.x) };
        if (this.pinch) {
          const turn = now.turn - this.pinch.turn;
          scene.steer(0, 0, this.pinch.apart / Math.max(1, now.apart), Math.atan2(Math.sin(turn), Math.cos(turn)));
          this.pan(dx / 2, dy / 2);
        }
        this.pinch = now;
      } else if (this.drag) {
        if (this.moved < 6) return;
        const spot = scene.floorAt(event.clientX, event.clientY, rect());
        if (!spot) return;
        const { piece } = this.drag;
        const [x, z] = [snapHome(spot.x + this.drag.dx), snapHome(spot.z + this.drag.dz)];
        if (x === piece.x && z === piece.z) return;
        piece.x = x;
        piece.z = z;
        scene.sync(this.home);
        scene.choose(piece, this.home.pieces);
      } else if (finger.button === 2 || finger.button === 1) scene.steer(0, 0, 1, -dx * 0.006, dy * 0.005);
      else this.pan(dx, dy);
    });
    const up = (event: PointerEvent): void => {
      if (!this.fingers.delete(event.pointerId)) return;
      event.stopImmediatePropagation();
      this.pinch = null;
      if (this.drag) this.drop();
      else if (event.type === "pointerup" && this.moved < 8 && this.chosen) this.choose(null);
    };
    on(window, "pointerup", up);
    on(window, "pointercancel", up);
    on(canvas, "wheel", (event: WheelEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.scene?.steer(0, 0, event.deltaY > 0 ? 1.12 : 0.89);
    });
    on(window, "keydown", (event: KeyboardEvent) => {
      const { code } = event;
      const move = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] } as Record<string, [number, number]>)[code];
      if (code === "KeyZ" && (event.ctrlKey || event.metaKey)) this.undo();
      else if (event.ctrlKey || event.metaKey || event.altKey) return;
      else if (code === "KeyR") this.turn();
      else if (code === "Delete" || code === "Backspace") this.away();
      else if (code === "Escape") {
        if (this.chosen) this.choose(null);
        else this.setEditing(false);
      } else if (move) this.scene?.steer(move[0] * 0.9, move[1] * 0.9);
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    });
  }

  private pan(dx: number, dy: number): void {
    const scene = this.scene!;
    const k = (2 * scene.orbit.far * Math.tan((scene.camera.fov * Math.PI) / 360)) / Math.max(1, this.host.canvas.clientHeight);
    scene.steer(-dx * k, (-dy * k) / Math.sin(scene.orbit.tilt));
  }

  /** Let go: stays, or jumps back where it does not fit. */
  private drop(): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    const { piece, from, before } = drag;
    if (piece.x === from.x && piece.z === from.z) return;
    const why = homeProblem(piece, this.home.pieces);
    if (why) {
      Object.assign(piece, from);
      playSfx("reject");
      this.say(`${why}.`);
      this.scene?.sync(this.home);
      this.scene?.choose(piece, this.home.pieces);
      return;
    }
    this.remember(before);
    playSound("buildWood", 0.5);
    this.changed();
  }
}
