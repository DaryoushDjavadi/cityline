/** Start a feast near a point of the city, see what is going on, take part in a contest. */
import { bigFest, contestRivals, DAY_TICKS, FEST_INFO, FEST_KINDS, festProblem, type CityState, type Fest, type FestKind } from "../../../shared/src/index.ts";
import { Sheet } from "./sheet.ts";
import "./photo.css";

export interface FestHooks {
  city: () => CityState;
  start: (kind: FestKind, x: number, z: number) => boolean;
  stop: (id: number) => void;
  fly: (fest: Fest) => void;
}

export class FestCard extends Sheet {
  private at = { x: 0, z: 0 };
  /** Only this one, tapped in the city. */
  private one = -1;
  private timer = 0;

  constructor(private readonly hooks: FestHooks) { super("Feste"); }

  show(x: number, z: number): void {
    this.at = { x, z };
    this.one = -1;
    this.reveal();
    this.paint();
  }

  /** A feast that is going on: what it brings and how long it lasts. */
  showFest(fest: Fest): void {
    this.one = fest.id;
    this.reveal();
    this.paint();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      if (this.one < 0 || !this.open) return void clearInterval(this.timer);
      this.paintOne(true);
    }, 1000);
  }

  private contest(fest: Fest): string {
    return fest.kind === "skate" || fest.kind === "surf" ? `<ol class="fe-list">${contestRivals(fest).map((rival) => `<li><b>${rival.name}</b><span>${rival.score.toLocaleString("de-DE")} Punkte</span></li>`).join("")}</ol><p>Fahr eine Runde ${fest.kind === "skate" ? "im Skatepark" : "auf der Welle"}. Deine Punkte zählen, wenn du aufhörst.</p>` : "";
  }

  private paintOne(onlyTime = false): void {
    const city = this.hooks.city();
    const fest = city.progress?.fests?.find((entry) => entry.id === this.one);
    if (!fest || fest.until <= city.tick) return this.close();
    const info = FEST_INFO[fest.kind];
    const left = fest.until - city.tick;
    const hours = Math.max(1, Math.round((left / DAY_TICKS) * 24));
    const minutes = left / 120;
    const time = `Noch ${hours} ${hours === 1 ? "Stunde" : "Stunden"} in der Stadt, für dich ${minutes < 1 ? "weniger als eine Minute" : `rund ${Math.round(minutes)} ${Math.round(minutes) === 1 ? "Minute" : "Minuten"}`}`;
    const done = Math.min(100, Math.max(0, (100 * (city.tick - fest.from)) / Math.max(1, fest.until - fest.from)));
    if (onlyTime) {
      const line = this.root.querySelector<HTMLElement>(".fe-time");
      if (line && line.textContent !== time) line.textContent = time;
      const bar = this.root.querySelector<HTMLElement>(".fe-bar i");
      if (bar) bar.style.width = `${done.toFixed(1)}%`;
      return;
    }
    const got = city.progress?.effects.find((effect) => effect.id === info.effect && effect.until > city.tick) ?? info;
    const brings = [
      got.mood > 0 ? ["Zufriedenheit", `+${Math.round(got.mood * 100)}`] : null,
      got.mult > 1 ? ["Einnahmen", `+${Math.round((got.mult - 1) * 100)} %`] : null,
      got.flat > 0 ? ["Extra-Einnahmen", `+${got.flat} € alle 2 Sekunden`] : null,
      fest.kind === "fire" ? ["Zusammensitzen", "zu Fuß hingehen und dazusetzen"] : null,
    ].filter((entry): entry is string[] => entry !== null);
    this.fill(info.name, false, `<div class="fe-now"><small class="fe-time">${time}</small><div class="fe-bar"><i style="width:${done.toFixed(1)}%"></i></div></div><p>${info.text}.</p><ul class="fe-list">${brings.map(([what, much]) => `<li><b>${what}</b><span>${much}</span></li>`).join("")}</ul>${this.contest(fest)}<div class="fe-acts"><button type="button" class="tc-small" data-act="fly">Hinfliegen</button><button type="button" class="tc-small" data-act="stop">Beenden</button></div>`);
  }

  private paint(): void {
    if (this.one >= 0) return this.paintOne();
    const city = this.hooks.city();
    const big = bigFest(city);
    const hours = big ? Math.max(1, Math.round(((big.until - city.tick) / DAY_TICKS) * 24)) : 0;
    const contest = big ? this.contest(big) : "";
    const now = big ? `<div class="fe-now"><b>${FEST_INFO[big.kind].name}</b><small>Noch ${hours} Stunden</small>${contest}<div><button type="button" class="tc-small" data-act="fly">Hinfliegen</button><button type="button" class="tc-small" data-act="stop">Beenden</button></div></div>` : "";
    const rows = FEST_KINDS.filter((kind) => kind !== "wedding" && (!big || kind === "fire")).map((kind) => {
      const info = FEST_INFO[kind];
      const problem = festProblem(city, kind, this.at.x, this.at.z);
      return `<button type="button" class="fe-row" data-act="start" data-kind="${kind}"${problem ? " disabled" : ""}><b>${info.name}</b><strong>${info.cost ? `${info.cost.toLocaleString("de-DE")} €` : "Kostenlos"}</strong><small>${problem ?? info.text}</small></button>`;
    });
    this.fill("Feste", false, now + rows.join(""));
  }

  protected act(name: string, button: HTMLButtonElement): void {
    const big = this.one >= 0 ? this.hooks.city().progress?.fests?.find((entry) => entry.id === this.one) : bigFest(this.hooks.city());
    if (name === "start") {
      if (this.hooks.start(button.dataset.kind as FestKind, this.at.x, this.at.z)) this.close();
      else this.paint();
    } else if (name === "fly" && big) {
      this.close();
      this.hooks.fly(big);
    } else if (name === "stop" && big) {
      this.hooks.stop(big.id);
      this.paint();
    }
  }
}
