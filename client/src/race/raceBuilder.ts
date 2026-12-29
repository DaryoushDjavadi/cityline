/** Laying out a race on the map: tap for the next gate, drag to move it, name it, choose the sport. */
import { cleanTrack, RACE_MAX_GATES, RACE_MODES, RACE_SPORTS, trackLength, type RaceMode, type RaceSport, type RaceTrack } from "../../../shared/src/index.ts";
import { PointEditor, type PointHost } from "../ui/pointEditor.ts";
import { MODE_NAMES, SPORT_NAMES } from "./raceCards.ts";

export interface RaceBuilderHost extends PointHost {
  /** Can this sport go here? */
  fits: (sport: RaceSport, x: number, z: number) => boolean;
  save: (track: Omit<RaceTrack, "id">) => Promise<boolean>;
}

export class RaceBuilder extends PointEditor<RaceBuilderHost> {
  private sport: RaceSport = "skate";
  private mode: RaceMode = "race";

  constructor() { super(2); }

  open(race: RaceTrack | null, suggested: { name: string; sport: RaceSport }, host: RaceBuilderHost): void {
    this.close(false);
    this.sport = race?.sport ?? suggested.sport;
    this.mode = race?.mode ?? "race";
    this.begin(host, "race-build", `
      <div class="sk-build-top">
        <div class="sk-build-title"><b>${race ? "Strecke ändern" : "Neue Strecke"}</b><span data-r="hint" role="status"></span></div>
        <button type="button" class="sk-btn" data-a="undo">Rückgängig</button>
        <button type="button" class="sk-btn sk-exit" data-a="cancel">Verwerfen</button>
      </div>
      <div class="sk-build-low">
        <div class="sk-build-bar rb-picks">
          <div role="group" aria-label="Sportart">${RACE_SPORTS.map((sport) => `<button type="button" class="sk-tool" data-sport="${sport}">${SPORT_NAMES[sport]}</button>`).join("")}</div>
          <div role="group" aria-label="Spielart">${RACE_MODES.map((mode) => `<button type="button" class="sk-tool" data-mode="${mode}">${MODE_NAMES[mode]}</button>`).join("")}</div>
        </div>
        <div class="sk-build-bar">
          <input type="text" maxlength="28" aria-label="Name der Strecke" autocomplete="off">
          <button type="button" class="sk-tool sk-bad" data-a="remove">Tor entfernen</button>
          <p data-r="sum"></p>
          <button type="button" class="sk-tool sk-ok" data-a="save">Speichern</button>
        </div>
      </div>`, race?.points ?? [], race?.name ?? suggested.name);
  }

  private get most(): number { return this.mode === "race" ? RACE_MAX_GATES : 1; }

  protected hint(text = ""): void {
    this.root!.querySelector('[data-r="hint"]')!.textContent = text || (this.chosen >= 0 ? "Ziehen verschiebt das Tor. Daneben tippen lässt es los." : this.mode !== "race" ? (this.count ? "Hier geht es los. Ziehen verschiebt den Platz." : "Tippe dahin, wo es losgehen soll.") : this.count === 0 ? "Tippe auf die Karte: Hier ist der Start." : this.count === 1 ? "Weiter tippen: Jeder Punkt wird ein Tor, der letzte ist das Ziel." : "Weiter tippen oder Tore ziehen.");
  }

  protected refuse(x: number, z: number): string | null {
    return this.host!.fits(this.sport, x, z) ? null : this.sport === "jetski" ? "Das Jetski braucht tiefes Wasser." : this.sport === "snow" ? "Hier liegt kein Schnee." : "Hier kommt niemand durch.";
  }

  protected tapped(x: number, z: number): number[] | string {
    if (this.mode !== "race") return [x, z];
    return this.count >= this.most ? `Mehr als ${this.most} Tore gehen nicht.` : [...this.points, x, z];
  }

  protected async act(name: string): Promise<void> {
    const host = this.host;
    if (!host || this.busy) return;
    if (name === "undo") this.undo();
    else if (name === "cancel") this.close();
    else if (name === "remove") this.removePoint();
    else if (name === "save") {
      const input = this.root!.querySelector("input")!;
      const track = cleanTrack({ name: input.value, sport: this.sport, mode: this.mode, points: this.points });
      if (!track) {
        if (!input.value.trim()) input.focus();
        return this.hint(input.value.trim() ? "Die Tore stehen zu dicht beieinander." : "Die Strecke braucht einen Namen.");
      }
      this.busy = true;
      const done = await host.save(track);
      this.busy = false;
      if (done && this.host === host) this.close(false);
    }
  }

  protected clicked(button: HTMLButtonElement): void {
    const { sport, mode } = button.dataset;
    if (sport) this.sport = sport as RaceSport;
    if (mode) this.mode = mode as RaceMode;
    // On foot there is nothing but running
    if (this.sport === "foot" && this.mode !== "race") {
      if (sport) this.mode = "race";
      else this.sport = "skate";
    }
    if (this.count > this.most) this.lay(this.points.slice(0, this.most * 2));
    else this.paint();
  }

  protected paint(): void {
    if (!this.root || !this.host) return;
    this.host.show(this.points, this.chosen);
    this.hint();
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-sport], [data-mode]")) button.setAttribute("aria-pressed", String(button.dataset.sport === this.sport || button.dataset.mode === this.mode));
    this.able("undo", this.history.length > 0);
    this.able("remove", this.count > 0);
    this.able("save", this.count >= (this.mode === "race" ? 2 : 1));
    this.root.querySelector('[data-r="sum"]')!.textContent = this.mode === "race" ? `${Math.round(trackLength(this.points))} m, ${Math.max(0, this.count - 1)} ${this.count === 2 ? "Tor" : "Tore"}` : "";
  }
}
