/**
 * Staff window of the Erlebnispark (RCT3-style): a list of everyone hired, then the
 * selected person with wage, training, dismissal and thoughts taken from the sim.
 */
import {
  DAY_TICKS,
  JANITOR,
  MAX_ACTS,
  MECH,
  jobPhase,
  isBroken,
  SKILL_NAME,
  TRAIN_COST,
  ZOO_EVERY,
  hireAction,
  litterShare,
  litterTotal,
  listStaff,
  nextWage,
  parkReport,
  reserveByRole,
  staffThoughts,
  type ActKind,
  type CityState,
  type StaffEntry,
  type StaffRole,
  type ZooOp,
  type ZooState,
} from "../../../shared/src/index.ts";
import type { Cue } from "../audio/sfx.ts";
import { parkDockIcon, toolIcon } from "./icons.ts";
import { setStableHtml } from "./stableHtml.ts";
import { syncActionButtonVisual, triggerActionWithProgress } from "./actionButton.ts";

const euro = new Intl.NumberFormat("de-DE");
const KIND: Record<string, string> = { wunsch: "Wunsch", lob: "Lob", status: "Status" };

export interface StaffPanelHooks {
  command: (op: ZooOp) => void;
  sound: (cue: Cue) => void;
  locate: (role: StaffRole, name: string) => void;
  layout: () => void;
  tick: () => number;
  hireJanitor: () => void;
  placeAct: (kind: ActKind) => void;
  postJob: (role: "janitor" | "artist" | "mascot" | "ranger") => void;
  tool: () => string | null;
}

export class StaffPanel {
  readonly el: HTMLElement;
  open = false;
  selected: { role: StaffRole; name: string } | null = null;
  private confirmFire = false;
  /** Mechanic waiting for the second click on "Entlassen". */
  private confirmMech = "";
  private lastHtml = "";
  private zoo: ZooState | null = null;
  private city: CityState | null = null;
  private funds = 0;

  constructor(private readonly hooks: StaffPanelHooks) {
    this.el = document.createElement("aside");
    this.el.id = "pk-staff";
    this.el.className = "pk-fb pk-staff";
    this.el.hidden = true;
    this.el.setAttribute("aria-label", "Personal");
    this.el.lang = "de";
    this.el.addEventListener("pointerdown", () => { this.pointerDown = true; });
    const release = () => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      if (this.deferredRender) {
        const d = this.deferredRender;
        this.deferredRender = null;
        this.render(d.zoo, d.funds, d.city);
      }
    };
    this.el.addEventListener("pointerup", release);
    this.el.addEventListener("pointercancel", release);
    window.addEventListener("pointerup", release);
    this.el.addEventListener("click", (event) => this.onClick(event));
  }
  private pointerDown = false;
  private deferredRender: { zoo: ZooState; funds: number; city?: CityState | null } | null = null;

  show(zoo: ZooState, funds: number, city?: CityState | null): void {
    this.open = true;
    this.el.hidden = false;
    this.render(zoo, funds, city);
    this.hooks.layout();
  }

  hide(): void {
    this.open = false;
    this.el.hidden = true;
    this.confirmFire = false;
    this.hooks.layout();
  }

  update(zoo: ZooState, funds: number, city?: CityState | null): void {
    if (this.open) this.render(zoo, funds, city);
  }

  select(role: StaffRole, name: string): void {
    this.selected = { role, name };
    this.confirmFire = false;
    this.redraw();
  }

  private crew(zoo: ZooState): StaffEntry[] {
    return listStaff(zoo, this.hooks.tick());
  }

  private pick(zoo: ZooState): StaffEntry | null {
    const crew = this.crew(zoo);
    if (this.selected) {
      const found = crew.find((entry) => entry.role === this.selected!.role && entry.name === this.selected!.name);
      if (found) return found;
    }
    this.selected = crew[0] ? { role: crew[0].role, name: crew[0].name } : null;
    this.confirmFire = false;
    return crew[0] ?? null;
  }

  render(zoo: ZooState, funds: number, city?: CityState | null): void {
    if (city !== undefined) this.city = city ?? null;
    if (this.pointerDown) {
      this.deferredRender = { zoo, funds, city };
      return;
    }
    const crew = this.crew(zoo);
    const person = this.pick(zoo);
    const report = parkReport(zoo, this.hooks.tick());
    const litter = report ? litterShare(litterTotal(zoo), report.summary.paths) : 0;
    const list = crew.length === 0
      ? `<p class="stf-empty">Noch kein Personal im Park — unten einstellen oder ausschreiben.</p>`
      : `<ul class="stf-list">${crew.map((entry) => {
        const on = person && entry.role === person.role && entry.name === person.name;
        const status = entry.training ? "In Schulung" : `${euro.format(entry.wageDay)} €/Tag`;
        return `<li><button type="button" class="stf-row${on ? " on" : ""}" data-act="stf-pick" data-role="${entry.role}" data-name="${entry.name}"><span class="stf-ic">${toolIcon(entry.role === "janitor" ? "janitor" : entry.role === "mascot" ? "act:mascot" : "act:artist", 22)}</span><span class="stf-who"><b>${entry.label}</b><small>${status}</small></span></button></li>`;
      }).join("")}</ul>`;
    const detail = person ? this.detail(person, funds, litter, zoo.visitors) : "";
    const html = `<header class="fb-head"><h3>${parkDockIcon("staff", 20)} Personal</h3><button type="button" class="fb-x" data-act="stf-close" aria-label="Personal schließen">×</button></header>
      <div class="stf-body"><div class="stf-crew">${list}${this.mechanics(zoo)}</div>${detail}</div>
      ${this.hireBar(zoo, funds)}`;
    this.zoo = zoo;
    this.funds = funds;
    const scroll = this.el.querySelector<HTMLElement>(".stf-body")?.scrollTop ?? 0;
    if (html === this.lastHtml) return;
    this.lastHtml = html;
    setStableHtml(this.el, html, (h) => h);
    for (const btn of this.el.querySelectorAll<HTMLButtonElement>(".stf-hire-btn, [data-act='stf-train']")) {
      const k = `stf:${btn.dataset.act ?? ""}:${btn.dataset.kind ?? btn.dataset.role ?? ""}:${btn.dataset.name ?? ""}`;
      syncActionButtonVisual(btn, k);
    }
    const body = this.el.querySelector<HTMLElement>(".stf-body");
    if (body) body.scrollTop = scroll;
  }

  /** Mechaniker: who works in the park, what they do right now, dismissal (two clicks). */
  private mechanics(zoo: ZooState): string {
    const names = zoo.mechanics ?? [];
    if (names.length === 0) return "";
    const tick = this.hooks.tick();
    const rows = names.map((name, index) => {
      const job = (zoo.jobs ?? []).find((entry) => entry.mech === index && !entry.done && jobPhase(entry, tick) !== "over");
      const ride = job ? [...(zoo.coasters ?? []), ...(zoo.flats ?? [])].find((entry) => entry.id === job.ride) : null;
      const doing = job && ride ? `${isBroken(ride) ? "repariert" : "prüft"}: ${ride.name}` : "Pause im Pausenraum";
      const ask = this.confirmMech === name;
      return `<li><div class="stf-row stf-mrow"><span class="stf-ic">${toolIcon("mechanic", 22)}</span><span class="stf-who"><b>Mechaniker ${name}</b><small>${doing} · ${euro.format(Math.round(MECH.upkeep * (DAY_TICKS / ZOO_EVERY)))} €/Tag</small></span><button type="button" class="stf-btn${ask ? " stf-danger" : ""}" data-act="${ask ? "stf-mech-fire" : "stf-mech-ask"}" data-name="${name}">${ask ? "Wirklich?" : "Entlassen"}</button></div></li>`;
    }).join("");
    return `<section class="stf-mech"><h4>Mechaniker (${names.length}/${MECH.max})</h4><ul class="stf-list">${rows}</ul></section>`;
  }

  private hireBar(zoo: ZooState, funds: number): string {
    const city = this.city;
    const janitors = zoo.janitors ?? 0;
    const acts = zoo.acts ?? [];
    const tool = this.hooks.tool();
    const artistOn = tool === "act:artist";
    const mascotOn = tool === "act:mascot";
    const actCount = acts.length;
    const tick = this.hooks.tick();
    const empty = { janitor: 0, artist: 0, mascot: 0, ranger: 0 };
    const reserve = city ? reserveByRole(city, tick) : empty;
    const janitor = city ? hireAction(city, "janitor", janitors, JANITOR.max, tick) : { kind: "post", label: "Hausmeister ausschreiben", title: "Tourismuszentrum oder Ausschreibung nötig.", enabled: true, reserve: 0 };
    const artist = city ? hireAction(city, "artist", actCount, MAX_ACTS, tick) : { kind: "post", label: "Künstler ausschreiben", title: "", enabled: true, reserve: 0 };
    const mascot = city ? hireAction(city, "mascot", actCount, MAX_ACTS, tick) : { kind: "post", label: "Maskottchen ausschreiben", title: "", enabled: true, reserve: 0 };
    const ranger = city ? hireAction(city, "ranger", 0, 0, tick) : { kind: "ranger", label: "Ranger · Einsatz folgt", title: "Ranger kannst du ausbilden und in der Reserve halten. Der Einsatz im Park folgt später.", enabled: false, reserve: 0 };
    const mechCount = zoo.mechanics?.length ?? 0;
    const mechFull = mechCount >= MECH.max;
    const mechOk = !mechFull && funds >= MECH.cost;
    const artistMode = artist.kind === "hire" || artist.kind === "applied";
    const mascotMode = mascot.kind === "hire" || mascot.kind === "applied";
    const place = artistOn || mascotOn
      ? `<p class="stf-hint">Klick auf einen Weg im Park, um ${artistOn ? "den Straßenkünstler" : "das Maskottchen"} zu platzieren.</p>`
      : "";
    return `<section class="stf-hire" aria-label="Einstellen">
      <h4>Einstellen</h4>
      <div class="stf-hire-row">
        <button type="button" class="stf-hire-btn${janitor.enabled ? "" : " poor"}" data-act="stf-hire-janitor" ${janitor.enabled ? "" : "disabled"} title="${janitor.title}">
          <span>${parkDockIcon("janitor", 18)}</span><b>Hausmeister</b><small>${janitor.label.replace(/^Hausmeister\s+/i, "")}</small><em class="stf-res">Res. ${reserve.janitor}</em>
        </button>
        <button type="button" class="stf-hire-btn${artistOn ? " on" : ""}${artist.enabled || artistOn ? "" : " poor"}" data-act="stf-hire-act" data-kind="artist" data-mode="${artistMode ? "hire" : artist.kind}" ${artist.enabled || artistOn ? "" : "disabled"} title="${artist.title}">
          <span>${parkDockIcon("act:artist", 18)}</span><b>Straßen&shy;künstler</b><small>${artist.label.replace(/^(Straßenkünstler|Künstler)\s+/i, "")}</small><em class="stf-res">Res. ${reserve.artist}</em>
        </button>
        <button type="button" class="stf-hire-btn${mascotOn ? " on" : ""}${mascot.enabled || mascotOn ? "" : " poor"}" data-act="stf-hire-act" data-kind="mascot" data-mode="${mascotMode ? "hire" : mascot.kind}" ${mascot.enabled || mascotOn ? "" : "disabled"} title="${mascot.title}">
          <span>${parkDockIcon("act:mascot", 18)}</span><b>Maskottchen</b><small>${mascot.label.replace(/^Maskottchen\s+/i, "")}</small><em class="stf-res">Res. ${reserve.mascot}</em>
        </button>
        <button type="button" class="stf-hire-btn${mechOk ? "" : " poor"}" data-act="stf-hire-mech" ${mechOk ? "" : "disabled"} title="${mechFull ? `Mehr als ${MECH.max} Mechaniker braucht der Park nicht.` : `Mechaniker reparieren defekte Fahrgeschäfte. ${euro.format(MECH.cost)} € einmalig.`}">
          <span>${parkDockIcon("mechanic", 18)}</span><b>Mechaniker</b><small>${mechFull ? `${mechCount}/${MECH.max}` : `${euro.format(MECH.cost)} € · ${mechCount}/${MECH.max}`}</small>
        </button>
        <button type="button" class="stf-hire-btn stf-ranger-row${ranger.enabled ? "" : " poor"}" data-act="stf-hire-ranger" ${ranger.enabled ? "" : "disabled"} title="${ranger.title}">
          <span>${parkDockIcon("ranger", 18)}</span><b>Ranger</b><small>Demnächst im Park · Res. ${reserve.ranger}</small>
        </button>
      </div>
      ${place}
    </section>`;
  }

  private detail(person: StaffEntry, funds: number, litter: number, visitors: number): string {
    const down = nextWage(person.role, person.wage, -1);
    const up = nextWage(person.role, person.wage, 1);
    const trainCost = TRAIN_COST[person.role];
    const canTrain = !person.training && person.skill < 2 && funds >= trainCost;
    const thoughts = staffThoughts(person, { litter, visitors });
    const fire = this.confirmFire
      ? `<button type="button" class="stf-btn stf-danger" data-act="stf-fire" data-role="${person.role}" data-name="${person.name}">Wirklich entlassen?</button>`
      : `<button type="button" class="stf-btn" data-act="stf-fire-ask" data-role="${person.role}" data-name="${person.name}">Entlassen</button>`;
    const show = `<button type="button" class="stf-btn" data-act="stf-show" data-role="${person.role}" data-name="${person.name}">Zeigen</button>`;
    const status = person.training
      ? "In Schulung — nicht im Park einsetzbar, kommt nach einem Parktag zurück."
      : `Im Park · ${SKILL_NAME[person.skill]}`;
    return `<section class="stf-detail" aria-label="${person.label}">
      <header><b>${person.label}</b><small>${status}</small></header>
      <p class="stf-wage"><span>Lohn</span><span class="stf-step">
        <button type="button" class="stf-pm" data-act="stf-wage" data-role="${person.role}" data-name="${person.name}" data-wage="${down ?? ""}" ${down === null ? "disabled" : ""} aria-label="Lohn senken">−</button>
        <b>${euro.format(person.wageDay)} € / Tag</b>
        <button type="button" class="stf-pm" data-act="stf-wage" data-role="${person.role}" data-name="${person.name}" data-wage="${up ?? ""}" ${up === null ? "disabled" : ""} aria-label="Lohn erhöhen">+</button>
      </span></p>
      <p class="stf-hint">${down === null && up !== null ? "Niedriger Lohn: schlechtere Arbeit und Kündigungsgefahr." : up === null ? "Hoher Lohn: teurer, die Person ist motivierter." : "Der übliche Lohn für diese Rolle."}</p>
      <div class="stf-actions">
        <button type="button" class="stf-btn" data-act="stf-train" data-role="${person.role}" data-name="${person.name}" ${canTrain ? "" : "disabled"}>${person.training ? "In Schulung" : person.skill >= 2 ? "Schon gut geschult" : `Schulen · ${euro.format(trainCost)} €`}</button>
        ${fire}
        ${show}
      </div>
      <h4>Wünsche und Lob</h4>
      <ul class="stf-thoughts">${thoughts.map((row) => `<li class="${row.kind}"><small>${KIND[row.kind]}</small><span>${row.text}</span></li>`).join("")}</ul>
    </section>`;
  }

  private onClick(event: Event): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!target) return;
    const act = target.dataset.act;
    const role = target.dataset.role as StaffRole | undefined;
    const name = target.dataset.name;
    if (act === "stf-close") {
      this.hide();
      this.hooks.sound("click");
      return;
    }
    if (act === "stf-pick" && role && name) {
      this.selected = { role, name };
      this.confirmFire = false;
      this.redraw();
      this.hooks.sound("click");
      return;
    }
    if (act === "stf-wage" && role && name) {
      const wage = Number(target.dataset.wage);
      if (!Number.isFinite(wage) || wage <= 0) return;
      this.hooks.command({ op: "swage", role, name, wage });
      this.confirmFire = false;
      this.hooks.sound("click");
      return;
    }
    if (act === "stf-train" && role && name) {
      const btn = target instanceof HTMLButtonElement ? target : null;
      const run = () => {
        this.hooks.command({ op: "strain", role, name });
        this.confirmFire = false;
        this.hooks.sound("place");
      };
      if (btn) triggerActionWithProgress(btn, `stf:stf-train:${role}:${name}`, run);
      else run();
      return;
    }
    if (act === "stf-fire-ask") {
      this.confirmFire = true;
      this.redraw();
      this.hooks.sound("click");
      this.el.querySelector<HTMLElement>(".stf-danger")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    if (act === "stf-hire-janitor") {
      const btn = target instanceof HTMLButtonElement ? target : null;
      const run = () => {
        const city = this.city;
        const zoo = this.zoo;
        if (city && zoo) {
          const action = hireAction(city, "janitor", zoo.janitors ?? 0, JANITOR.max, this.hooks.tick());
          if (action.kind === "post") this.hooks.postJob("janitor");
          else this.hooks.hireJanitor();
        } else this.hooks.hireJanitor();
      };
      if (btn) triggerActionWithProgress(btn, "stf:stf-hire-janitor::", run);
      else run();
      return;
    }

    if (act === "stf-hire-ranger") return;
    if (act === "stf-hire-mech") {
      const btn = target instanceof HTMLButtonElement ? target : null;
      if (btn) {
        triggerActionWithProgress(btn, "stf:stf-hire-mech::", () => {
          this.hooks.command({ op: "mech", hire: true });
          this.hooks.sound("place");
        });
        return;
      }
      this.hooks.command({ op: "mech", hire: true });
      this.hooks.sound("place");
      return;
    }
    if (act === "stf-mech-ask" && name) {
      this.confirmMech = name;
      this.redraw();
      this.hooks.sound("click");
      return;
    }
    if (act === "stf-mech-fire" && name) {
      this.hooks.command({ op: "mech", hire: false, name });
      this.confirmMech = "";
      this.hooks.sound("demolish");
      return;
    }
    if (act === "stf-hire-act") {
      const kind = target.dataset.kind === "mascot" ? "mascot" : "artist";
      const mode = target.dataset.mode;
      if (mode === "hire") this.hooks.placeAct(kind);
      else this.hooks.postJob(kind);
      this.redraw();
      return;
    }
    if (act === "stf-fire" && role && name) {
      this.hooks.command({ op: "sfire", role, name });
      this.confirmFire = false;
      this.selected = null;
      this.hooks.sound("demolish");
      return;
    }
    if (act === "stf-show" && role && name) {
      this.hooks.locate(role, name);
    }
  }

  private redraw(): void {
    this.lastHtml = "";
    if (this.zoo) this.render(this.zoo, this.funds, this.city);
  }
}
