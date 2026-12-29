/** Everything around races: what the city has, who challenges whom, the ride itself and its result. The map and the sports come in through the host. */
import { EARN_CAP, MARK_KINDS, MARK_PLACES, markText, type MarkBook, formatScore, lettersFor, type Duel, type EarnKind, type Race, type RaceMode, type RaceSport, type RaceTrack } from "../../../shared/src/index.ts";
import { RaceCards, type RaceView } from "./raceCards.ts";
import { GhostRide, RaceRun, gateYaw, type RacePose } from "./raceRun.ts";

export interface RaceHost {
  /** Code of the city, or null in the menu. */
  city: () => string | null;
  /** Null without a connection or profile. */
  ask: (body: Record<string, unknown>) => Promise<unknown>;
  /** Friends in the city right now. */
  friends: () => number;
  tell: (message: { act: "go" | "new" | "end"; race: string; duel?: string; wait?: number }) => void;
  /** Puts the player at the start with the right vehicle. */
  mount: (sport: RaceSport, x: number, z: number, yaw: number) => boolean;
  /** Who rides what right now. */
  rider: () => (RacePose & { sport: RaceSport; points: number }) | null;
  /** Direction the camera looks, 0 = +z. */
  look: () => number;
  leave: () => void;
  starts: (races: readonly RaceTrack[]) => void;
  track: (points: readonly number[] | null) => void;
  aim: (gate: number) => void;
  ghost: (pose: RacePose | null, sport: RaceSport, name: string) => void;
  fly: (x: number, z: number) => void;
  edit: (race: Race | null) => void;
  earn: (kind: EarnKind, amount: number) => void;
  coins: () => number;
  /** Money moved on the server. */
  refreshCoins: () => Promise<unknown>;
  /** Second place: everybody sees it on the back for a while. */
  second: () => void;
  say: (text: string) => void;
  sound: (name: "count" | "go" | "gate" | "win" | "lose" | "miss") => void;
}

interface Answer { ok?: boolean; reason?: string; id?: string; you?: string; races?: Race[]; duels?: Duel[]; marks?: MarkBook; places?: Record<string, number>; place?: number; record?: boolean; ghost?: number[] }

const PROBLEMS: Record<string, string> = {
  poor: "Dafür fehlen dir Taler.", busy: "Hier läuft schon eine Herausforderung.", missing: "Das gibt es nicht mehr.", full: "Mehr geht hier nicht.", own: "Das ist deine eigene Herausforderung.", bad: "Das hat nicht geklappt.",
};
const SEEN = "cityline-rennen-gesehen";
const COUNT = 3;
/** Long enough for a friend to read the invitation and tap. */
const LIVE_WAIT = 12;

export class RaceDirector {
  races: Race[] = [];
  duels: Duel[] = [];
  marks: MarkBook = {};
  you = "";
  private code: string | null = null;
  private race: Race | null = null;
  private duel: string | null = null;
  private run: RaceRun | null = null;
  /** Seconds until the start; below zero it runs. */
  private wait = 0;
  /** By the real clock, so that friends set off together even when one device is slow. */
  private startAt = 0;
  private settle = 0;
  private rival: { ride: GhostRide; name: string; splits: number[] } | null = null;
  private gap: { text: string; good: boolean; until: number } | null = null;
  private readonly pose: RacePose = { x: 0, y: 0, z: 0, yaw: 0 };
  private painted = "";
  private readonly cards: RaceCards;
  /** Duel whose result the player waits for. */
  private waiting: string | null = null;

  constructor(private readonly host: RaceHost) {
    this.cards = new RaceCards({
      ride: (race) => void this.start(race, null),
      challenge: (race, stake) => void this.challenge(race, stake),
      accept: (duel) => void this.accept(duel),
      edit: (race) => { this.cards.close(); this.host.edit(race); },
      drop: (race) => void this.drop(race),
      fly: (race) => { this.cards.close(); this.host.fly(race.points[0]!, race.points[1]!); },
      coins: () => this.host.coins(),
      quit: () => this.quit(true),
      again: () => { const race = this.race; if (race) void this.start(race, null); },
      done: () => { this.waiting = null; },
    });
  }

  get riding(): boolean { return this.run !== null; }
  /** The board stands still until the start. */
  get frozen(): boolean { return this.run !== null && this.wait > 0 && this.settle <= 0; }
  get open(): boolean { return this.cards.open; }

  view(): RaceView { return { races: this.races, duels: this.duels, you: this.you, marks: this.marks }; }

  show(race?: RaceTrack | null): void {
    this.cards.show(this.view(), race?.id ?? null);
    void this.refresh();
  }

  showMarks(): void {
    this.cards.showMarks(this.view());
    void this.refresh();
  }

  /** Values of a ride that is over: only what gets onto the board goes to the server. */
  async rode(values: Readonly<Record<string, number>>): Promise<void> {
    const good = Object.entries(values).filter(([id, value]) => {
      const list = this.marks[id] ?? [];
      const own = list.find((entry) => entry.who === this.you);
      return value > (own?.score ?? 0) && (list.length < MARK_PLACES || value > list[list.length - 1]!.score);
    });
    if (good.length === 0) return;
    const answer = await this.call({ op: "marks", values: Object.fromEntries(good) });
    const first = MARK_KINDS.find((kind) => answer?.places?.[kind.id] === 1);
    if (!first) return;
    this.host.sound("win");
    this.host.say(`Stadtrekord! ${first.name}: ${markText(first.id, this.marks[first.id]![0]!.score)}`);
  }

  close(): void { this.cards.close(); }

  /** Another city, or none: its races come from the server. */
  private look(): void {
    const code = this.host.city();
    if (code === this.code) return;
    this.quit(false);
    this.code = code;
    this.races = [];
    this.duels = [];
    this.marks = {};
    this.waiting = null;
    this.cards.close();
    this.host.starts([]);
    if (code) void this.refresh();
  }

  async refresh(): Promise<void> { await this.call({ op: "list" }); }

  private async call(body: Record<string, unknown>): Promise<Answer | null> {
    const code = this.host.city();
    if (!code) return null;
    const answer = (await this.host.ask({ ...body, city: code })) as Answer | null;
    if (code !== this.host.city()) return null;
    if (!answer) return null;
    if (answer.races && answer.duels) {
      const before = JSON.stringify(this.races.map((race) => [race.id, race.name, race.points]));
      this.races = answer.races;
      this.duels = answer.duels;
      this.marks = answer.marks ?? {};
      this.you = answer.you ?? "";
      if (JSON.stringify(this.races.map((race) => [race.id, race.name, race.points])) !== before) this.host.starts(this.races);
      this.cards.update(this.view());
      this.news();
    }
    return answer;
  }

  async save(id: string | null, track: Omit<RaceTrack, "id">): Promise<string | null> {
    const answer = await this.call({ op: "save", id, track });
    if (!answer?.ok || !answer.id) {
      this.host.say(answer ? PROBLEMS[answer.reason ?? ""] ?? PROBLEMS.bad! : "Keine Verbindung zum Server.");
      return null;
    }
    this.host.tell({ act: "new", race: answer.id });
    return answer.id;
  }

  private async drop(race: Race): Promise<void> {
    await this.call({ op: "drop", id: race.id });
    this.host.tell({ act: "new", race: race.id });
    void this.host.refreshCoins();
  }

  private async challenge(race: Race, stake: number): Promise<void> {
    await this.host.refreshCoins();
    const answer = await this.call({ op: "open", id: race.id, stake });
    if (!answer?.ok || !answer.id) return this.host.say(answer ? PROBLEMS[answer.reason ?? ""] ?? PROBLEMS.bad! : "Keine Verbindung zum Server.");
    void this.host.refreshCoins();
    // Tricks have to be shown before anybody can repeat them
    const live = this.host.friends() > 0 && race.mode !== "tricks";
    if (live) this.host.tell({ act: "go", race: race.id, duel: answer.id, wait: LIVE_WAIT });
    await this.start(race, answer.id, live ? LIVE_WAIT : COUNT);
  }

  /** `wait`: a friend starts in so many seconds. */
  async accept(duel: Duel, wait = COUNT): Promise<void> {
    const race = this.races.find((entry) => entry.id === duel.race);
    if (!race) return;
    const from = performance.now();
    await this.host.refreshCoins();
    const answer = await this.call({ op: "join", id: duel.id });
    if (!answer?.ok) return this.host.say(answer ? PROBLEMS[answer.reason ?? ""] ?? PROBLEMS.bad! : "Keine Verbindung zum Server.");
    void this.host.refreshCoins();
    this.host.tell({ act: "new", race: race.id });
    await this.start(race, duel.id, Math.max(COUNT, wait - (performance.now() - from) / 1000));
  }

  /** The invitation of a friend who is about to set off. */
  invited(race: string, duel: string, name: string, wait: number): { text: string; join: () => void } | null {
    const track = this.races.find((entry) => entry.id === race);
    const from = performance.now();
    const open = this.duels.find((entry) => entry.id === duel);
    if (!track) return null;
    return {
      text: `${name} startet „${track.name}“${open && open.stake > 0 ? ` um ${open.stake} Taler` : ""}`,
      join: () => {
        const now = this.duels.find((entry) => entry.id === duel);
        if (now) void this.accept(now, wait - (performance.now() - from) / 1000);
      },
    };
  }

  private async start(old: Race, duel: string | null, wait = COUNT): Promise<void> {
    // The board may have changed since the card was drawn
    const race = this.races.find((entry) => entry.id === old.id) ?? old;
    this.quit(false);
    this.cards.close();
    this.cards.hideResult();
    const begun = performance.now();
    // Whose ghost rides along: the first one of the duel, otherwise the record
    const other = duel ? this.duels.find((entry) => entry.id === duel)?.entries.find((entry) => entry.who !== this.you && entry.score !== null) : race.mode === "race" ? race.best[0] : undefined;
    const ghost = other && race.mode === "race" ? (await this.call({ op: "ghost", id: duel ?? race.id, who: other.who }))?.ghost ?? [] : [];
    if (!this.host.mount(race.sport, race.points[0]!, race.points[1]!, race.points.length > 2 ? gateYaw(race.points, 0) : 0)) {
      this.host.say("Der Start ist gerade nicht frei.");
      if (duel) void this.call({ op: "quit", id: duel });
      return;
    }
    const ride = ghost.length > 7 ? new GhostRide(ghost) : null;
    this.rival = ride && other ? { ride, name: other.who === this.you ? "Deine Bestzeit" : other.name, splits: ride.splits(race.points) } : null;
    this.race = race;
    this.duel = duel;
    this.waiting = null;
    const tricks = duel && race.mode === "tricks" ? this.duels.find((entry) => entry.id === duel) : undefined;
    this.run = new RaceRun(race.mode, race.points, tricks && tricks.entries[0]?.who !== this.you ? tricks.tricks ?? [] : null);
    this.wait = Math.max(COUNT, wait - (performance.now() - begun) / 1000);
    this.startAt = performance.now() + this.wait * 1000;
    // The rider drops onto the ground before everything stands still
    this.settle = 0.5;
    this.gap = null;
    this.painted = "";
    this.host.track(race.points);
    this.host.aim(race.mode === "race" ? 1 : 0);
  }

  /** `tell`: the player gave up, a duel is lost with that. */
  quit(tell: boolean): void {
    if (!this.run) return;
    const { duel } = this;
    this.finishRide();
    if (duel) void this.call({ op: "quit", id: duel }).then(() => this.host.tell({ act: "end", race: "", duel }));
    if (tell) this.host.leave();
  }

  private finishRide(): void {
    this.run = null;
    this.duel = null;
    this.rival = null;
    this.host.track(null);
    this.host.ghost(null, "foot", "");
    this.cards.hud(null);
  }

  /** Clean landing, with the names of the trick list; null = fell. */
  trick(names: readonly string[] | null): void {
    if (!this.run || this.wait > 0) return;
    this.happened(names ? this.run.landed(names) : this.run.fell());
  }

  step(dt: number): void {
    this.look();
    const { run, race } = this;
    if (!run || !race) return;
    const at = this.host.rider();
    if (!at || at.sport !== race.sport) return this.quit(false);
    if (this.wait > 0) {
      const before = Math.ceil(this.wait);
      this.wait = (this.startAt - performance.now()) / 1000;
      this.settle -= dt;
      const now = Math.ceil(this.wait);
      if (this.wait <= 0) this.host.sound("go");
      else if (now !== before && now <= COUNT) this.host.sound("count");
      if (this.wait > 0) return this.paint(at);
    }
    const news = run.step(dt, at, at.points);
    if (this.rival) this.host.ghost(run.clock < this.rival.ride.seconds + 2 ? this.rival.ride.pose(run.clock, this.pose) : null, race.sport, this.rival.name);
    this.happened(news);
    if (this.run) this.paint(at);
  }

  private happened(news: ReturnType<RaceRun["step"]>): void {
    const { run, race } = this;
    if (!news || !run || !race) return;
    if (news === "end") return void this.arrive();
    if (news === "gate") {
      this.host.aim(run.gate);
      const split = this.rival?.splits[run.gate - 1];
      if (split !== undefined) {
        const by = run.clock - split;
        this.gap = { text: `${by < 0 ? "−" : "+"}${Math.abs(by).toFixed(1).replace(".", ",")}`, good: by < 0, until: run.clock + 2.5 };
      }
    }
    if (news === "trick" || news === "miss") this.gap = { text: news === "trick" ? run.rounds.at(-1)! : run.repeat ? "Daneben" : "Kein Trick", good: news === "trick", until: run.clock + 2 };
    this.host.sound(news === "miss" ? "miss" : "gate");
  }

  private paint(at: RacePose): void {
    const { run, race } = this;
    if (!run || !race) return;
    const gap = this.gap && run.clock < this.gap.until ? this.gap : null;
    const missed = run.rounds.length - run.made;
    const next = run.mode === "race" ? run.points.slice(run.gate * 2, run.gate * 2 + 2) : [];
    // The way to the next gate, seen from the camera; in steps, so that the page is only touched when it moves
    const turn = next.length === 2 ? Math.round((((this.host.look() - Math.atan2(next[0]! - at.x, next[1]! - at.z)) * 180) / Math.PI) / 5) * 5 : null;
    const view = {
      count: this.wait > 0 ? (this.wait > COUNT ? `Start in ${Math.ceil(this.wait)}` : String(Math.ceil(this.wait))) : run.clock < 0.8 ? "Los!" : "",
      big: run.mode === "race" ? formatScore("race", run.clock * 1000) : run.mode === "points" ? run.score.toLocaleString("de-DE") : run.repeat ? run.wanted : `Trick ${run.rounds.length + 1} von ${run.need}`,
      small: run.mode === "race" ? `Tor ${Math.min(run.gate, run.gates)}/${run.gates}` : run.mode === "points" ? `noch ${Math.ceil(run.left)} s` : `${run.repeat ? "Mach das nach" : "Zeig etwas Neues"} · ${Math.ceil(run.left)} s`,
      letters: run.mode === "tricks" ? lettersFor(missed) : "",
      gap: gap?.text ?? "", good: gap?.good ?? true, turn,
      riders: this.wait > 0 && this.duel ? this.duels.find((entry) => entry.id === this.duel)?.entries.map((entry) => entry.name).join(", ") ?? "" : "",
    };
    const key = JSON.stringify(view);
    if (key === this.painted) return;
    this.painted = key;
    this.cards.hud(view);
  }

  private async arrive(): Promise<void> {
    const { run, race, duel } = this;
    if (!run || !race) return;
    const mode: RaceMode = race.mode;
    const old = race.best.find((entry) => entry.who === this.you);
    const score = run.score;
    this.finishRide();
    this.host.sound("win");
    this.cards.result({ title: mode === "tricks" ? (run.repeat ? `${score} von ${run.need} nachgemacht` : `${score} Tricks vorgelegt`) : formatScore(mode, score), lines: ["Wird eingetragen …"], again: !duel, best: [] });
    const body = { op: "ride", id: race.id, score, ghost: mode === "race" ? run.ghost.data : [], ...(duel ? { duel } : {}), tricks: run.rounds.filter(Boolean) };
    const answer = (await this.call(body)) ?? (await new Promise((done) => setTimeout(done, 2500)).then(() => this.call(body)));
    if (duel) this.host.tell({ act: "end", race: race.id, duel });
    if (!answer?.ok) return this.cards.lines(["Der Server ist nicht erreichbar, die Fahrt zählt nicht."]);
    const lines: string[] = [];
    if (answer.record) lines.push("Neuer Rekord der Stadt!");
    else if (mode !== "tricks" && (!old || (mode === "race" ? score < old.score : score > old.score))) lines.push("Deine beste Fahrt hier.");
    else if (old && mode === "race") lines.push(`${((score - old.score) / 1000).toFixed(1).replace(".", ",")} s hinter deiner Bestzeit.`);
    this.host.earn("race", answer.record ? 60 : lines.length > 0 && lines[0]!.startsWith("Deine beste") ? 30 : 15);
    const mine = duel ? this.duels.find((entry) => entry.id === duel) : undefined;
    if (mine && !mine.done) {
      this.waiting = duel;
      lines.push(mine.entries.length > 1 ? "Die anderen sind noch unterwegs." : "Deine Fahrt steht. Freunde können sie jederzeit annehmen, auch wenn du nicht da bist.");
    }
    if (!mine?.done) this.cards.lines(lines, this.races.find((entry) => entry.id === race.id)?.best, mode, this.you);
  }

  /** Decided duels the player does not know yet. */
  private news(): void {
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(SEEN) ?? "[]") as string[];
    } catch {
      // unreadable: told again
    }
    const fresh = this.duels.filter((duel) => duel.done && !seen.includes(duel.id) && duel.entries.some((entry) => entry.who === this.you));
    if (fresh.length === 0 || this.riding) return;
    try {
      localStorage.setItem(SEEN, JSON.stringify([...seen, ...fresh.map((duel) => duel.id)].slice(-120)));
    } catch {
      // full: shown again next time
    }
    for (const duel of fresh) {
      const race = this.races.find((entry) => entry.id === duel.race);
      const won = duel.done!.winner === this.you;
      const mode = race?.mode ?? "race";
      const home = duel.entries.filter((entry) => entry.score !== null).sort((a, b) => (a.who === duel.done!.winner ? -1 : b.who === duel.done!.winner ? 1 : mode === "race" ? a.score! - b.score! : b.score! - a.score!));
      const place = home.findIndex((entry) => entry.who === this.you);
      const winner = duel.entries.find((entry) => entry.who === duel.done!.winner);
      // The second one gets something as well, and a sticker everybody can see
      const prize = won ? 100 : place === 1 ? 50 : 0;
      if (prize > 0) this.host.earn("race", Math.min(EARN_CAP.race, prize));
      if (!won && winner && place === 1) this.host.second();
      this.host.sound(won ? "win" : "lose");
      this.cards.result({
        title: won ? "Gewonnen!" : winner ? `${winner.name} gewinnt` : "Unentschieden",
        lines: [race ? `„${race.name}“` : "Herausforderung", duel.stake > 0 ? (won ? `${duel.done!.pot} Taler gehören dir.` : winner ? `${duel.stake} Taler sind weg.` : "Alle bekommen ihren Einsatz zurück.") : "", !won && place === 1 && winner ? "Zweiter Platz: Der Aufkleber klebt ein paar Minuten auf deinem Rücken." : ""].filter(Boolean),
        again: false, won,
        best: duel.entries.map((entry) => ({ name: entry.name, text: entry.score === null ? "aufgegeben" : formatScore(mode, entry.score), me: entry.who === this.you })),
      });
      this.waiting = null;
    }
    void this.host.refreshCoins();
  }

  /** A friend changed or finished something. */
  heard(): void { void this.refresh(); }
  get expects(): boolean { return this.waiting !== null; }
}
