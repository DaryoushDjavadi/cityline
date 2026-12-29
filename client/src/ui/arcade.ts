/** "Möwenalarm", the game in the arcade machine: gulls are after the chips on the pier. Drawn in big pixels. */
export const ARCADE_W = 168;
export const ARCADE_H = 216;
const INK = { a: "#f6ebd9", b: "#5b4c58", c: "#f5b83a", d: "#d9482c", e: "#2f9c9c", f: "#e8652d", g: "#ffffff", h: "#9c2f1b", i: "#8fe3dc" } as const;
const GULL = [
  ["..gg.....gg..", ".g..g...g..g.", "g...ggggg...g", "...ggbgbgg...", "....gccg.....", ".....gg......"],
  [".............", "ggg.......ggg", "..gg.ggg.gg..", "...ggbgbgg...", "....gccg.....", ".....gg......"],
];
const CRAB = [["d.d.....d.d", "ddd.b.b.ddd", "..ddddddd..", ".ddgdddgdd.", "..ddddddd..", ".d.d...d.d."]];
const CART = ["....ee....", "....ee....", "..dddddd..", ".dadadada.", "eeeeeeeeee", "eaeeeeeeae", "eeeeeeeeee", ".bb....bb.", ".bb....bb."];
const FRIES = [".c.c.c.", "ccccccc", "ddddddd", "dadadad", ".ddddd.", ".ddddd."];

interface Bird { x: number; y: number; row: number; dive: number; dx: number }
interface Drop { x: number; y: number; vx: number }
export interface ArcadeKeys { left: boolean; right: boolean; fire: boolean; /** Finger: where the cart should go, 0–1. */ to: number | null }

export class Arcade {
  state: "title" | "play" | "over" = "title";
  score = 0;
  wave = 1;
  /** Chips left. */
  lives = 3;
  best = 0;
  readonly sounds: ("shot" | "hit" | "hurt" | "wave" | "over")[] = [];
  birds: Bird[] = [];
  private shots: { x: number; y: number }[] = [];
  private drops: Drop[] = [];
  private bits: { x: number; y: number; vx: number; vy: number; t: number; ink: string }[] = [];
  private cart = ARCADE_W / 2;
  private march = 1;
  private crab: { x: number; dir: number } | null = null;
  private crabWait = 9;
  private wait = 0;
  private dropWait = 1;
  private diveWait = 4;
  private time = 0;
  private safe = 0;
  private pop: { x: number; y: number; t: number; text: string }[] = [];

  constructor(private readonly rand: () => number = Math.random) {}

  start(): void {
    Object.assign(this, { state: "play", score: 0, wave: 1, lives: 3, cart: ARCADE_W / 2, safe: 1.5, crab: null, crabWait: 9 });
    this.drops = [];
    this.shots = [];
    this.flock();
  }

  private flock(): void {
    this.birds = [];
    const rows = Math.min(5, 3 + Math.floor(this.wave / 3));
    for (let r = 0; r < rows; r += 1) for (let k = 0; k < 7; k += 1) this.birds.push({ x: 24 + k * 19, y: 30 + r * 14 + Math.min(20, this.wave * 3), row: r, dive: 0, dx: 0 });
    this.march = 1;
    this.diveWait = 3.5;
  }

  step(dt: number, keys: ArcadeKeys): void {
    this.time += dt;
    for (const bit of this.bits) { bit.t -= dt; bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.vy += 160 * dt; }
    this.bits = this.bits.filter((bit) => bit.t > 0);
    for (const one of this.pop) { one.t -= dt; one.y -= 14 * dt; }
    this.pop = this.pop.filter((one) => one.t > 0);
    if (this.state !== "play") return;
    const want = keys.to === null ? this.cart + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 999 : 10 + keys.to * (ARCADE_W - 20);
    this.cart += Math.max(-112 * dt, Math.min(112 * dt, want - this.cart));
    this.cart = Math.max(9, Math.min(ARCADE_W - 9, this.cart));
    this.safe = Math.max(0, this.safe - dt);
    this.wait -= dt;
    if (keys.fire && this.wait <= 0 && this.shots.length < 4) {
      this.wait = 0.27;
      this.shots.push({ x: this.cart, y: ARCADE_H - 34 });
      this.sounds.push("shot");
    }
    for (const shot of this.shots) shot.y -= 175 * dt;

    // The flock goes to and fro, faster the fewer are left
    const calm = this.birds.filter((bird) => bird.dive === 0);
    const pace = (9 + this.wave * 2.2 + 34 * (1 - this.birds.length / 24) ** 2) * this.march;
    let edge = false;
    for (const bird of calm) {
      bird.x += pace * dt;
      if ((bird.x > ARCADE_W - 10 && this.march > 0) || (bird.x < 10 && this.march < 0)) edge = true;
    }
    if (edge) {
      this.march *= -1;
      for (const bird of calm) bird.y += 5;
    }
    this.diveWait -= dt;
    if (this.diveWait <= 0 && calm.length) {
      const bird = calm[Math.floor(this.rand() * calm.length)]!;
      bird.dive = 0.001;
      bird.dx = Math.max(-46, Math.min(46, (this.cart - bird.x) * 0.55));
      this.diveWait = Math.max(0.9, 3.6 - this.wave * 0.25);
    }
    for (const bird of this.birds) {
      if (bird.dive > 0) {
        bird.dive += dt;
        bird.x += (bird.dx + Math.sin(bird.dive * 5) * 30) * dt;
        bird.y += (46 + this.wave * 4) * dt;
      }
    }
    this.dropWait -= dt;
    if (this.dropWait <= 0 && this.birds.length) {
      const bird = this.birds[Math.floor(this.rand() * this.birds.length)]!;
      this.drops.push({ x: bird.x, y: bird.y + 5, vx: (this.rand() - 0.5) * 14 });
      this.dropWait = Math.max(0.34, 1.35 - this.wave * 0.09) * (0.6 + this.rand() * 0.8);
    }
    for (const drop of this.drops) { drop.y += (62 + this.wave * 5) * dt; drop.x += drop.vx * dt; }

    this.crabWait -= dt;
    if (!this.crab && this.crabWait <= 0) {
      const dir = this.rand() < 0.5 ? 1 : -1;
      this.crab = { x: dir > 0 ? -8 : ARCADE_W + 8, dir };
      this.crabWait = 13 + this.rand() * 8;
    }
    if (this.crab) {
      this.crab.x += this.crab.dir * 36 * dt;
      if (this.crab.x < -12 || this.crab.x > ARCADE_W + 12) this.crab = null;
    }

    for (const shot of this.shots) {
      const bird = this.birds.find((one) => Math.abs(one.x - shot.x) < 7.5 && Math.abs(one.y - shot.y) < 5);
      if (bird) {
        shot.y = -99;
        this.birds.splice(this.birds.indexOf(bird), 1);
        this.gain(bird.dive > 0 ? 60 : 20 + (3 - Math.min(3, bird.row)) * 10, bird.x, bird.y);
        this.burst(bird.x, bird.y, INK.g);
      } else if (this.crab && Math.abs(this.crab.x - shot.x) < 7 && Math.abs(18 - shot.y) < 5) {
        shot.y = -99;
        this.gain(250, this.crab.x, 20);
        this.burst(this.crab.x, 18, INK.d);
        this.crab = null;
      }
    }
    this.shots = this.shots.filter((shot) => shot.y > 8);
    const floor = ARCADE_H - 24;
    const hit = (x: number, y: number): boolean => Math.abs(x - this.cart) < 7 && y > floor - 6 && y < floor + 9;
    let hurt = false;
    this.drops = this.drops.filter((drop) => {
      if (this.safe <= 0 && hit(drop.x, drop.y)) { hurt = true; return false; }
      return drop.y < ARCADE_H - 13;
    });
    this.birds = this.birds.filter((bird) => {
      if (this.safe <= 0 && hit(bird.x, bird.y)) { hurt = true; return false; }
      if (bird.dive > 0 && bird.y > ARCADE_H + 6) {
        // Past the cart: it comes back from above
        Object.assign(bird, { y: 24, dive: 0, x: Math.max(12, Math.min(ARCADE_W - 12, bird.x)) });
      }
      if (bird.dive === 0 && bird.y > floor - 14) { hurt = true; return false; }
      return true;
    });
    if (hurt) {
      this.lives -= 1;
      this.safe = 1.8;
      this.burst(this.cart, floor, INK.c);
      this.sounds.push("hurt");
      if (this.lives <= 0) {
        this.state = "over";
        this.best = Math.max(this.best, this.score);
        this.sounds.push("over");
        return;
      }
    }
    if (!this.birds.length) {
      this.wave += 1;
      this.gain(100 * this.wave, ARCADE_W / 2, 80);
      this.sounds.push("wave");
      this.flock();
    }
  }

  private gain(n: number, x: number, y: number): void {
    this.score += n;
    this.pop.push({ x, y, t: 0.7, text: String(n) });
    this.sounds.push("hit");
  }
  private burst(x: number, y: number, ink: string): void {
    for (let i = 0; i < 9; i += 1) this.bits.push({ x, y, vx: (this.rand() - 0.5) * 90, vy: -this.rand() * 70, t: 0.35 + this.rand() * 0.3, ink });
  }

  draw(c: CanvasRenderingContext2D): void {
    const px = (map: readonly string[], x: number, y: number): void => {
      const [ox, oy] = [Math.round(x - map[0]!.length / 2), Math.round(y - map.length / 2)];
      map.forEach((line, r) => {
        for (let k = 0; k < line.length; k += 1) {
          const ink = INK[line[k] as keyof typeof INK];
          if (!ink) continue;
          c.fillStyle = ink;
          c.fillRect(ox + k, oy + r, 1, 1);
        }
      });
    };
    const text = (value: string, x: number, y: number, size: number, ink: string, align: CanvasTextAlign = "center"): void => {
      c.font = `700 ${size}px "CL Text", "Barlow Semi Condensed", "Arial Narrow", sans-serif`;
      c.textAlign = align;
      c.fillStyle = "#33213c";
      c.fillText(value, x + 1, y + 1);
      c.fillStyle = ink;
      c.fillText(value, x, y);
    };
    // Evening over the pier
    const bands = ["#3a2a52", "#573563", "#87456b", "#bd5c62", "#e27f58", "#f3a75a"];
    bands.forEach((ink, i) => { c.fillStyle = ink; c.fillRect(0, i * 28, ARCADE_W, 28); });
    c.fillStyle = "#ffd98a";
    c.beginPath();
    c.arc(118, 160, 17, 0, 7);
    c.fill();
    c.fillStyle = "#2d6f7c";
    c.fillRect(0, 160, ARCADE_W, ARCADE_H);
    c.fillStyle = "#67b7b4";
    for (let i = 0; i < 16; i += 1) c.fillRect(Math.round((i * 37 + this.time * (6 + (i % 3) * 4)) % (ARCADE_W + 14)) - 14, 163 + i * 3, 9 - (i % 3) * 2, 1);
    c.fillStyle = "#6d4534";
    c.fillRect(0, ARCADE_H - 15, ARCADE_W, 15);
    c.fillStyle = "#8c5c40";
    for (let x = 0; x < ARCADE_W; x += 12) c.fillRect(x, ARCADE_H - 15, 11, 5);

    const flap = Math.floor(this.time * 4) % 2;
    for (const bird of this.birds) px(GULL[bird.dive > 0 ? 1 : (flap + bird.row) % 2]!, bird.x, bird.y);
    if (this.crab) px(CRAB[0]!, this.crab.x, 18 + flap);
    c.fillStyle = INK.i;
    for (const shot of this.shots) { c.fillRect(Math.round(shot.x) - 1, Math.round(shot.y), 2, 5); c.fillRect(Math.round(shot.x), Math.round(shot.y) - 2, 1, 2); }
    c.fillStyle = INK.a;
    for (const drop of this.drops) { c.fillRect(Math.round(drop.x) - 1, Math.round(drop.y) - 1, 3, 3); c.fillRect(Math.round(drop.x), Math.round(drop.y) - 3, 1, 2); }
    if (this.state !== "over" && (this.safe <= 0 || Math.floor(this.time * 12) % 2)) px(CART, this.cart, ARCADE_H - 20);
    for (const bit of this.bits) { c.fillStyle = bit.ink; c.fillRect(Math.round(bit.x), Math.round(bit.y), 2, 2); }
    for (const one of this.pop) text(one.text, one.x, one.y, 9, INK.c);
    if (this.state === "play") {
      text(String(this.score), 5, 11, 11, INK.g, "left");
      for (let i = 0; i < this.lives; i += 1) px(FRIES, ARCADE_W - 8 - i * 11, 7);
      return;
    }
    c.fillStyle = "rgba(45, 28, 58, 0.72)";
    c.fillRect(0, 66, ARCADE_W, 78);
    if (this.state === "title") {
      text("MÖWENALARM", ARCADE_W / 2, 90, 25, INK.c);
      text("Rette die Pommes!", ARCADE_W / 2, 106, 12, INK.a);
    } else {
      text("GESCHNAPPT!", ARCADE_W / 2, 88, 22, INK.d);
      text(`${this.score} Punkte`, ARCADE_W / 2, 106, 15, INK.g);
    }
    text(`Rekord ${this.best}`, ARCADE_W / 2, 121, 12, INK.i);
    if (Math.floor(this.time * 1.7) % 2 === 0) text("Los geht’s: tippen oder Leertaste", ARCADE_W / 2, 137, 10, INK.g);
  }
}
