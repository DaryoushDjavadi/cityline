/** Cards of the races: list and one race, clock while riding, result. */
import "./race.css";
import { MARK_KINDS, beats, formatScore, markText, type MarkBook, type MarkSport, RACE_STAKES, trackLength, type Duel, type Race, type RaceMode, type RaceResult, type RaceSport } from "../../../shared/src/index.ts";
import { coins } from "../ui/shop.ts";

export const SPORT_NAMES: Record<RaceSport, string> = { skate: "Skateboard", bike: "Pitbike", snow: "Snowboard", jetski: "Jetski", foot: "Zu Fuß" };
export const MODE_NAMES: Record<RaceMode, string> = { race: "Rennen", points: "Punkte", tricks: "S.K.A.T.E." };
/** Shown instead of a race. */
const MARKS = "*";
const MARK_SPORTS: Record<MarkSport, string> = { skate: "Skateboard", snow: "Snowboard", surf: "Surfen", wake: "Wakeboard", bike: "Pitbike", water: "Jetski, Kite, Segeln, Delfin", bmx: "BMX", drive: "Auto und Schneemobil" };
const MODE_HELP: Record<RaceMode, string> = {
  race: "Durch alle Tore, der Weg dazwischen ist frei. Die schnellste Zeit gewinnt.",
  points: "60 Sekunden, die meisten Punkte gewinnen.",
  tricks: "Zeig fünf Tricks. Wer sie nachmacht, braucht mehr als die Hälfte. Für jeden Fehler gibt es einen Buchstaben.",
};

export interface RaceView { races: Race[]; duels: Duel[]; you: string; marks: MarkBook }
export interface RaceHud { count: string; big: string; small: string; letters: string; gap: string; good: boolean; turn: number | null; riders: string }
export interface RaceResultCard { title: string; lines: string[]; again: boolean; won?: boolean; best: { name: string; text: string; me: boolean }[] }

export interface RaceCardHooks {
  ride: (race: Race) => void;
  challenge: (race: Race, stake: number) => void;
  accept: (duel: Duel) => void;
  edit: (race: Race | null) => void;
  drop: (race: Race) => void;
  fly: (race: Race) => void;
  coins: () => number;
  quit: () => void;
  again: () => void;
  done: () => void;
}

const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const board = (rows: RaceResultCard["best"]): string => (rows.length ? `<ol class="rc-best">${rows.map((row) => `<li${row.me ? ' class="me"' : ""}><b>${escape(row.name)}</b><span>${row.text}</span></li>`).join("")}</ol>` : "");

export class RaceCards {
  private readonly root = document.createElement("div");
  private readonly clock = document.createElement("div");
  private readonly end = document.createElement("section");
  private data: RaceView = { races: [], duels: [], you: "", marks: {} };
  private shown: string | null = null;
  private stake = 0;
  private sure = "";
  private cameFrom: Element | null = null;

  constructor(private readonly hooks: RaceCardHooks) {
    this.root.id = "races";
    this.root.hidden = true;
    this.root.innerHTML = `<section class="rc" role="dialog" aria-modal="true" aria-labelledby="rc-title" tabindex="-1"><header><button type="button" class="rc-back" data-act="back" aria-label="Alle Rennen">‹</button><h2 id="rc-title"></h2><button type="button" class="rc-x" data-act="close" aria-label="Schließen">×</button></header><div class="rc-body"></div></section>`;
    this.clock.id = "race-hud";
    this.clock.hidden = true;
    this.clock.innerHTML = `<div class="rh-card"><i class="rh-arrow" aria-hidden="true"></i><b></b><span></span><button type="button">Aufgeben</button></div><div class="rh-gap" role="status"></div><div class="rh-count" role="status"></div>`;
    this.end.id = "race-result";
    this.end.hidden = true;
    this.end.setAttribute("role", "status");
    document.body.append(this.root, this.clock, this.end);
    this.root.addEventListener("click", (event) => (event.target === this.root ? this.close() : this.click((event.target as HTMLElement).closest("button"))));
    this.root.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") this.close();
    });
    // The boards steer with touches anywhere on the screen
    for (const type of ["pointerdown", "touchstart"]) for (const el of [this.clock.querySelector("button")!, this.end, this.root]) el.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
    this.clock.querySelector("button")!.addEventListener("click", (event) => {
      (event.currentTarget as HTMLElement).blur();
      this.hooks.quit();
    });
    this.end.addEventListener("click", (event) => {
      const act = (event.target as HTMLElement).closest("button")?.dataset.act;
      if (!act) return;
      this.hideResult();
      if (act === "again") this.hooks.again();
      else this.hooks.done();
    });
  }

  get open(): boolean { return !this.root.hidden; }

  show(data: RaceView, race: string | null): void {
    this.cameFrom = document.activeElement;
    if (document.pointerLockElement) document.exitPointerLock();
    this.data = data;
    this.shown = race;
    this.sure = "";
    this.root.hidden = false;
    this.fill(true);
    this.root.querySelector<HTMLElement>(".rc")!.focus({ preventScroll: true });
  }

  update(data: RaceView): void {
    const same = JSON.stringify(data) === JSON.stringify(this.data);
    this.data = data;
    if (this.open && !same) this.fill(false);
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    if (this.cameFrom instanceof HTMLElement) this.cameFrom.focus({ preventScroll: true });
  }

  private openDuels(race: Race): Duel[] {
    return this.data.duels.filter((duel) => !duel.done && duel.race === race.id && !duel.entries.some((entry) => entry.who === this.data.you) && (race.mode !== "tricks" || (duel.entries[0]!.score !== null && duel.entries.length < 2)));
  }

  private fill(top: boolean): void {
    const body = this.root.querySelector<HTMLElement>(".rc-body")!;
    const race = this.data.races.find((entry) => entry.id === this.shown);
    const at = top ? 0 : body.scrollTop;
    this.root.querySelector("h2")!.textContent = race ? race.name : this.shown === MARKS ? "Stadtrekorde" : "Rennen";
    this.root.querySelector<HTMLElement>(".rc-back")!.hidden = !race && this.shown !== MARKS;
    body.innerHTML = race ? this.detail(race) : this.shown === MARKS ? this.marks() : this.list();
    body.scrollTop = at;
  }

  private list(): string {
    const { races } = this.data;
    const rows = races.map((race) => {
      const open = this.openDuels(race);
      const best = race.best[0];
      const note = open.length > 0 ? `<em>${escape(open[0]!.entries[0]!.name)} fordert heraus${open[0]!.stake ? `, ${open[0]!.stake} Taler` : ""}</em>` : best ? `<span>Rekord: ${escape(best.name)}, ${formatScore(race.mode, best.score)}</span>` : `<span>${race.mode === "tricks" ? "Wer kann mehr Tricks?" : "Noch keine Fahrt"}</span>`;
      return `<button type="button" class="rc-row" data-race="${race.id}"><b>${escape(race.name)}</b><small>${SPORT_NAMES[race.sport]}, ${race.mode === "race" ? `${Math.round(trackLength(race.points))} m` : MODE_NAMES[race.mode]}</small>${note}</button>`;
    });
    return `${rows.length ? `<div class="rc-rows">${rows.join("")}</div>` : "<p>Hier gibt es noch keine Strecke. Setz ein paar Tore auf die Karte und fahr gegen deine Freunde. Wer gerade nicht da ist, fährt später gegen deinen Geist.</p>"}<button type="button" class="rc-main" data-act="new">Neue Strecke</button><button type="button" class="rc-second" data-act="marks">Rekorde der Stadt</button>`;
  }

  private marks(): string {
    const { marks, you } = this.data;
    return (Object.keys(MARK_SPORTS) as MarkSport[]).map((sport) => {
      const kinds = MARK_KINDS.filter((kind) => kind.sport === sport).map((kind) => {
        const list = marks[kind.id] ?? [];
        return `<h4>${kind.name}</h4>${list.length ? board(list.map((entry) => ({ name: entry.name, text: markText(kind.id, entry.score), me: entry.who === you }))) : "<p>Noch frei</p>"}`;
      });
      return `<div class="rc-marks"><h3>${MARK_SPORTS[sport]}</h3>${kinds.join("")}</div>`;
    }).join("");
  }

  showMarks(view: RaceView): void {
    this.show(view, null);
    this.shown = MARKS;
    this.fill(true);
  }

  private detail(race: Race): string {
    const mine = this.data.duels.find((duel) => !duel.done && duel.race === race.id && duel.entries.some((entry) => entry.who === this.data.you));
    const open = this.openDuels(race).map((duel) => `<button type="button" class="rc-duel" data-duel="${duel.id}"><span><b>${escape(duel.entries.map((entry) => entry.name).join(", "))}</b> ${duel.entries[0]!.score !== null && race.mode !== "tricks" ? `mit ${formatScore(race.mode, duel.entries[0]!.score)}` : duel.tricks ? `mit ${duel.tricks.length} Tricks` : "fährt gerade"}</span><strong>Annehmen${duel.stake ? ` ${coins(duel.stake)}` : ""}</strong></button>`).join("");
    const stakes = RACE_STAKES.map((stake) => `<button type="button" data-stake="${stake}" aria-pressed="${stake === this.stake}" ${stake > this.hooks.coins() ? "disabled" : ""}>${stake ? coins(stake) : "Ohne Geld"}</button>`).join("");
    return `<p>${SPORT_NAMES[race.sport]}. ${MODE_HELP[race.mode]}</p>
      ${open}
      ${race.mode === "tricks" ? "" : `<button type="button" class="rc-main" data-act="ride">Allein fahren</button>`}
      <div class="rc-bet"><h3>Freunde herausfordern</h3>${mine ? `<p>Deine Herausforderung läuft${mine.stake ? ` um ${mine.stake} Taler` : ""}. Es fehlt nur noch jemand, der sie annimmt.</p>` : `<div class="rc-stakes" role="group" aria-label="Einsatz">${stakes}</div><button type="button" class="${race.mode === "tricks" ? "rc-main" : "rc-second"}" data-act="bet">${this.stake ? "Einsatz zahlen und starten" : "Herausfordern"}</button>`}</div>
      ${board(race.best.map((entry) => ({ name: entry.name, text: formatScore(race.mode, entry.score), me: entry.who === this.data.you })))}
      <div class="rc-foot"><span>Von ${escape(race.by)}</span><button type="button" data-act="fly">Zeigen</button><button type="button" data-act="edit">Ändern</button><button type="button" class="bad" data-act="drop">${this.sure === race.id ? "Wirklich löschen?" : "Löschen"}</button></div>`;
  }

  private click(button: HTMLButtonElement | null): void {
    if (!button) return;
    const race = this.data.races.find((entry) => entry.id === this.shown);
    const { act } = button.dataset;
    if (button.dataset.race) {
      this.shown = button.dataset.race;
      this.sure = "";
      this.fill(true);
    } else if (button.dataset.duel) {
      const duel = this.data.duels.find((entry) => entry.id === button.dataset.duel);
      if (duel) this.hooks.accept(duel);
    } else if (button.dataset.stake) {
      this.stake = Number(button.dataset.stake);
      this.fill(false);
    } else if (act === "close") this.close();
    else if (act === "back") {
      this.shown = null;
      this.fill(true);
    } else if (act === "marks") {
      this.shown = MARKS;
      this.fill(true);
    } else if (act === "new") this.hooks.edit(null);
    else if (!race) return;
    else if (act === "ride") this.hooks.ride(race);
    else if (act === "bet") this.hooks.challenge(race, Math.min(this.stake, this.hooks.coins()));
    else if (act === "fly") this.hooks.fly(race);
    else if (act === "edit") this.hooks.edit(race);
    else if (act === "drop") {
      // Asks once more on the button itself
      if (this.sure === race.id) {
        this.shown = null;
        this.hooks.drop(race);
      } else this.sure = race.id;
      this.fill(false);
    }
  }

  hud(view: RaceHud | null): void {
    this.clock.hidden = view === null;
    if (!view) return;
    const text = (selector: string, value: string): void => {
      const node = this.clock.querySelector<HTMLElement>(selector)!;
      if (node.textContent !== value) node.textContent = value;
    };
    text(".rh-card b", view.big);
    text(".rh-card span", view.letters ? `${view.small} · ${view.letters}` : view.small);
    text(".rh-gap", view.gap);
    this.clock.querySelector<HTMLElement>(".rh-gap")!.dataset.good = String(view.good);
    text(".rh-count", view.count && view.riders ? `${view.count}\n${view.riders}` : view.count);
    const arrow = this.clock.querySelector<HTMLElement>(".rh-arrow")!;
    arrow.hidden = view.turn === null;
    if (view.turn !== null) arrow.style.rotate = `${view.turn}deg`;
  }

  result(card: RaceResultCard): void {
    this.end.dataset.won = String(card.won ?? true);
    this.end.innerHTML = `<h2>${escape(card.title)}</h2><div class="rr-lines"></div><div class="rr-best">${board(card.best)}</div><div class="rr-acts">${card.again ? '<button type="button" data-act="again">Sofort nochmal</button>' : ""}<button type="button" class="ok" data-act="done">Fertig</button></div>`;
    this.end.hidden = false;
    this.lines(card.lines);
  }

  lines(lines: readonly string[], best?: readonly RaceResult[], mode: RaceMode = "race", you = ""): void {
    const box = this.end.querySelector<HTMLElement>(".rr-lines");
    if (!box) return;
    box.replaceChildren(...lines.map((line) => Object.assign(document.createElement("p"), { textContent: line })));
    if (best) this.end.querySelector(".rr-best")!.innerHTML = board([...best].sort((a, b) => (beats(mode, a.score, b.score) ? -1 : 1)).slice(0, 5).map((entry) => ({ name: entry.name, text: formatScore(mode, entry.score), me: entry.who === you })));
  }

  hideResult(): void { this.end.hidden = true; }
}
