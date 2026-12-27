/**
 * "Hände hoch!" on screen: the HUD, the raised arms and the lap result with the local top list.
 * Only runs in the camera "Im Sitz". Purely local (localStorage), the park state is never touched.
 */
import { BOARD_SIZE, HandsGame, addScore, loadBoard, type Entry, type GameEvent, type Outcome, type Press, type Store } from "./handsUpGame.ts";

const SLEEVE = "#3b6fb5";
const SKIN = "#f0c49a";
const OUT = "#3a2a1a";

/** One drawn arm raised high (concept-art outline), mirrored for the other side. */
const arm = (mirror: boolean) => `<svg viewBox="0 0 120 300" class="ha-arm${mirror ? " mirror" : ""}" aria-hidden="true" fill="none" stroke="${OUT}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
  <path d="M40 300 L52 150 L84 150 L96 300 Z" fill="${SLEEVE}"/>
  <path d="M52 154 L84 154" stroke="#2a4f86" stroke-width="5"/>
  <path d="M54 150 L56 104 L82 104 L84 150 Z" fill="${SKIN}"/>
  <path d="M50 108 C42 88 38 64 42 44 C45 36 54 38 55 46 L57 78 L60 26 C61 17 71 17 72 26 L73 74 L77 24 C79 15 88 17 88 26 L86 76 L92 40 C94 32 103 35 101 44 L94 100 C92 112 86 118 80 118 L60 118 C54 118 52 114 50 108 Z" fill="${SKIN}"/>
</svg>`;

export class HandsUp {
  readonly el: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly marker: HTMLElement;
  private readonly perfectZone: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly callout: HTMLElement;
  private readonly title: HTMLElement;
  private readonly idle: HTMLElement;
  private readonly arms: HTMLElement;
  private readonly card: HTMLElement;
  readonly button: HTMLButtonElement;
  private game: HandsGame | null = null;
  private key = "";
  private active = false;
  private armsUntil = 0;
  private calloutTimer = 0;
  private cardTimer = 0;
  private best = 0;
  /** Perfekt hits without a break, also over laps. */
  private streak = 0;
  /** Last results, for tests and the e2e hook. */
  readonly log: { hits: string[]; laps: { score: number; max: number; rank: number }[] } = { hits: [], laps: [] };

  constructor(parent: HTMLElement, private readonly store: Store | null, private readonly now: () => number = () => Date.now()) {
    this.el = document.createElement("div");
    this.el.id = "hands-up";
    this.el.hidden = true;
    this.el.innerHTML = `
      <div class="hu-panel" id="hu-panel" aria-live="polite">
        <div class="hu-top"><b id="hu-title">Hände hoch!</b><span class="hu-score"><small>Punkte</small> <b id="hu-score">0</b></span><button type="button" class="hu-best" id="hu-bestbtn" aria-label="Bestenliste dieser Bahn"><small>Rekord</small> <b id="hu-best">–</b></button></div>
        <div class="hu-bar" id="hu-bar" hidden><i class="hu-perfect" id="hu-perfect"></i><i class="hu-marker" id="hu-marker"></i></div>
        <p class="hu-idle" id="hu-idle"></p>
      </div>
      <p class="hu-callout" id="hu-callout" hidden></p>
      <div class="hu-card" id="hu-card" hidden></div>
      <div class="hu-arms" id="hu-arms" aria-hidden="true">${arm(false)}${arm(true)}</div>
      <button type="button" id="hands-btn" aria-label="Hände hoch (Leertaste)"><span class="hb-t">Hände<br>hoch!</span><kbd>Leertaste</kbd></button>`;
    parent.append(this.el);
    const q = <T extends HTMLElement>(id: string) => this.el.querySelector(`#${id}`) as T;
    this.bar = q("hu-bar");
    this.marker = q("hu-marker");
    this.perfectZone = q("hu-perfect");
    this.scoreEl = q("hu-score");
    this.bestEl = q("hu-best");
    this.callout = q("hu-callout");
    this.title = q("hu-title");
    this.idle = q("hu-idle");
    this.arms = q("hu-arms");
    this.card = q("hu-card");
    this.button = q("hands-btn") as HTMLButtonElement;
    // pointerdown: no 300 ms delay and works while the finger is still down; the camera button stays separate.
    this.button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.press();
    });
    this.button.addEventListener("click", (event) => event.preventDefault());
    this.card.addEventListener("click", () => this.hideCard());
    q("hu-bestbtn").addEventListener("click", () => this.showBoard());
  }

  /** Start for a coaster: `events` are its drops and loops on the track. */
  begin(key: string, events: GameEvent[], length: number): void {
    this.key = key;
    this.game = new HandsGame(events, length);
    this.best = loadBoard(this.store, key)[0]?.score ?? 0;
    this.armsUntil = 0;
    this.streak = 0;
    this.hideCard();
    this.scoreEl.textContent = "0";
    this.bestEl.textContent = this.best > 0 ? String(this.best) : "–";
    this.idle.textContent = events.length === 0 ? "Diese Bahn hat keine Abfahrt und keinen Looping – hier gibt es nichts zu jubeln." : "Bei jeder Abfahrt und jedem Looping: Hände hoch!";
    this.el.hidden = false;
  }

  end(): void {
    this.game = null;
    this.active = false;
    this.el.hidden = true;
    this.hideCard();
    window.clearTimeout(this.calloutTimer);
    this.callout.hidden = true;
  }

  get running(): boolean {
    return this.game !== null;
  }
  get on(): boolean {
    return this.game !== null && this.active;
  }

  /** Per frame while riding. `s` is the seat's arc position, `show` is true only in the camera "Im Sitz". */
  update(dt: number, s: number, show: boolean): void {
    const game = this.game;
    if (!game) return;
    this.active = show;
    this.el.classList.toggle("off", !show);
    this.button.tabIndex = show ? 0 : -1;
    const outcomes = game.step(dt, s, show);
    for (const outcome of outcomes) this.onOutcome(outcome);
    if (!show) {
      this.arms.classList.remove("up");
      return;
    }
    const open = game.open;
    this.bar.hidden = !open;
    this.idle.hidden = !!open;
    this.el.classList.toggle("lit", !!open);
    this.title.textContent = open ? "Jetzt: Hände hoch!" : "Hände hoch!";
    if (open) {
      this.perfectZone.style.left = `${open.perfect[0] * 100}%`;
      this.perfectZone.style.width = `${(open.perfect[1] - open.perfect[0]) * 100}%`;
      this.marker.style.left = `${open.t * 100}%`;
      this.el.classList.toggle("sweet", open.t >= open.perfect[0] && open.t <= open.perfect[1]);
    } else this.el.classList.remove("sweet");
    this.arms.classList.toggle("up", this.now() < this.armsUntil);
  }

  /** Space / tap. Returns the result (also used by tests). */
  press(): Press {
    const game = this.game;
    if (!game || !this.active) return { type: "none", points: 0 };
    this.armsUntil = this.now() + 1100;
    this.arms.classList.add("up");
    const result = game.press();
    if (result.type === "none") return result;
    this.log.hits.push(result.type);
    this.scoreEl.textContent = String(game.score);
    this.streak = result.type === "perfect" ? this.streak + 1 : 0;
    this.say(result.type === "perfect" ? (this.streak > 1 ? `Perfekt! ${this.streak} in Folge` : `Perfekt! +${result.points}`) : `Gut! +${result.points}`, result.type);
    return result;
  }

  private onOutcome(outcome: Outcome): void {
    if (outcome.type === "open") this.idle.hidden = true;
    else if (outcome.type === "miss") {
      this.streak = 0;
      this.say("Verpasst", "miss");
    }
    else {
      this.scoreEl.textContent = "0";
      if (!outcome.valid) return;
      const saved = outcome.score > 0 ? addScore(this.store, this.key, outcome.score, this.now()) : { board: loadBoard(this.store, this.key), rank: 0 };
      this.log.laps.push({ score: outcome.score, max: outcome.max, rank: saved.rank });
      this.best = saved.board[0]?.score ?? this.best;
      this.bestEl.textContent = this.best > 0 ? String(this.best) : "–";
      this.showCard(outcome, saved.board, saved.rank);
    }
  }

  private say(text: string, kind: "perfect" | "good" | "miss"): void {
    this.callout.textContent = text;
    this.callout.dataset.kind = kind;
    this.callout.hidden = false;
    // Restart the pop animation.
    this.callout.style.animation = "none";
    void this.callout.offsetWidth;
    this.callout.style.animation = "";
    window.clearTimeout(this.calloutTimer);
    this.calloutTimer = window.setTimeout(() => (this.callout.hidden = true), 1300);
  }

  private showCard(outcome: Extract<Outcome, { type: "lap" }>, board: Entry[], rank: number): void {
    const rows = board.slice(0, BOARD_SIZE).map((entry, index) => `<li class="${rank === index + 1 ? "me" : ""}"><span>${index + 1}.</span><b>${entry.score}</b><small>${new Date(entry.at).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}</small></li>`).join("");
    const head = rank === 1 ? "Neuer Rekord!" : rank > 0 ? `Platz ${rank} der Bestenliste` : "Runde geschafft";
    this.card.innerHTML = `<h4>${head}</h4><p><b>${outcome.score}</b> von ${outcome.max} Punkten · ${outcome.hits} von ${outcome.max / 100} Fenstern getroffen</p>${rows ? `<ol>${rows}</ol>` : ""}<small>Bestenliste dieser Bahn, nur auf diesem Gerät. Tippen zum Schließen.</small>`;
    this.card.hidden = false;
    window.clearTimeout(this.cardTimer);
    this.cardTimer = window.setTimeout(() => this.hideCard(), 7000);
  }

  /** The top list on demand (tap on "Rekord"). */
  showBoard(): void {
    const board = loadBoard(this.store, this.key);
    const rows = board.map((entry, index) => `<li><span>${index + 1}.</span><b>${entry.score}</b><small>${new Date(entry.at).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}</small></li>`).join("");
    this.card.innerHTML = `<h4>Bestenliste dieser Bahn</h4>${rows ? `<ol>${rows}</ol>` : "<p>Noch keine Runde gewertet. Fahre eine ganze Runde und hebe bei jeder Abfahrt und jedem Looping die Hände.</p>"}<small>Nur auf diesem Gerät. Tippen zum Schließen.</small>`;
    this.card.hidden = false;
    window.clearTimeout(this.cardTimer);
    this.cardTimer = window.setTimeout(() => this.hideCard(), 7000);
  }

  private hideCard(): void {
    window.clearTimeout(this.cardTimer);
    this.card.hidden = true;
  }

  /** Test access. */
  state(): { running: boolean; on: boolean; score: number; open: boolean; best: number; hits: string[]; laps: { score: number; max: number; rank: number }[]; events: number; card: boolean; armsUp: boolean } {
    return {
      running: this.running, on: this.on, score: this.game?.score ?? 0, open: !!this.game?.open, best: this.best, hits: [...this.log.hits], laps: [...this.log.laps],
      events: this.game?.count ?? 0, card: !this.card.hidden, armsUp: this.arms.classList.contains("up"),
    };
  }
}
