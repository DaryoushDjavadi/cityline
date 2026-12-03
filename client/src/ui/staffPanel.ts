/**
 * Staff window of the Erlebnispark (RCT3-style): a list of everyone hired, then the
 * selected person with wage, training, dismissal and thoughts taken from the sim.
 */
import {
  ACT_INFO,
  JANITOR,
  MAX_ACTS,
  SKILL_NAME,
  TRAIN_COST,
  litterShare,
  litterTotal,
  listStaff,
  nextWage,
  parkReport,
  staffThoughts,
  type ActKind,
  type StaffEntry,
  type StaffRole,
  type ZooOp,
  type ZooState,
} from "../../../shared/src/index.ts";
import type { Cue } from "../audio/sfx.ts";
import { toolIcon } from "./icons.ts";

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
  tool: () => string | null;
}

export class StaffPanel {
  readonly el: HTMLElement;
  open = false;
  selected: { role: StaffRole; name: string } | null = null;
  private confirmFire = false;
  private lastHtml = "";
  private zoo: ZooState | null = null;
  private funds = 0;

  constructor(private readonly hooks: StaffPanelHooks) {
    this.el = document.createElement("aside");
    this.el.id = "pk-staff";
    this.el.className = "pk-fb pk-staff";
    this.el.hidden = true;
    this.el.setAttribute("aria-label", "Personal");
    this.el.lang = "de";
    this.el.addEventListener("click", (event) => this.onClick(event));
  }

  show(zoo: ZooState, funds: number): void {
    this.open = true;
    this.el.hidden = false;
    this.render(zoo, funds);
    this.hooks.layout();
  }

  hide(): void {
    this.open = false;
    this.el.hidden = true;
    this.confirmFire = false;
    this.hooks.layout();
  }

  update(zoo: ZooState, funds: number): void {
    if (this.open) this.render(zoo, funds);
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

  render(zoo: ZooState, funds: number): void {
    const crew = this.crew(zoo);
    const person = this.pick(zoo);
    const report = parkReport(zoo, this.hooks.tick());
    const litter = report ? litterShare(litterTotal(zoo), report.summary.paths) : 0;
    const list = crew.length === 0
      ? `<p class="stf-empty">Noch niemand eingestellt. Unten stellst du Hausmeister, Straßenkünstler und Maskottchen ein.</p>`
      : `<ul class="stf-list">${crew.map((entry) => {
        const on = person && entry.role === person.role && entry.name === person.name;
        const status = entry.training ? "In Schulung" : `${euro.format(entry.wageDay)} €/Tag`;
        return `<li><button type="button" class="stf-row${on ? " on" : ""}" data-act="stf-pick" data-role="${entry.role}" data-name="${entry.name}"><span class="stf-ic">${toolIcon(entry.role === "janitor" ? "janitor" : entry.role === "mascot" ? "act:mascot" : "act:artist", 22)}</span><span class="stf-who"><b>${entry.label}</b><small>${status}</small></span></button></li>`;
      }).join("")}</ul>`;
    const detail = person ? this.detail(person, funds, litter, zoo.visitors) : "";
    const html = `<header class="fb-head"><h3>${toolIcon("staff", 20)} Personal</h3><button type="button" class="fb-x" data-act="stf-close" aria-label="Personal schließen">×</button></header>
      <div class="stf-body">${list}${detail}</div>
      ${this.hireBar(zoo, funds)}`;
    this.zoo = zoo;
    this.funds = funds;
    const scroll = this.el.querySelector<HTMLElement>(".stf-body")?.scrollTop ?? 0;
    if (html === this.lastHtml) return;
    this.lastHtml = html;
    this.el.innerHTML = html;
    const body = this.el.querySelector<HTMLElement>(".stf-body");
    if (body) body.scrollTop = scroll;
  }

  private hireBar(zoo: ZooState, funds: number): string {
    const janitors = zoo.janitors ?? 0;
    const acts = zoo.acts ?? [];
    const tool = this.hooks.tool();
    const janitorFull = janitors >= JANITOR.max || funds < JANITOR.cost;
    const actFull = acts.length >= MAX_ACTS;
    const artistOn = tool === "act:artist";
    const mascotOn = tool === "act:mascot";
    const artistPoor = actFull || funds < ACT_INFO.artist.cost;
    const mascotPoor = actFull || funds < ACT_INFO.mascot.cost;
    const actCount = acts.length;
    const place = artistOn || mascotOn
      ? `<p class="stf-hint">Klick auf einen Weg im Park, um ${artistOn ? "den Straßenkünstler" : "das Maskottchen"} zu platzieren.</p>`
      : "";
    return `<section class="stf-hire" aria-label="Einstellen">
      <h4>Einstellen</h4>
      <div class="stf-hire-row">
        <button type="button" class="stf-hire-btn${janitorFull ? " poor" : ""}" data-act="stf-hire-janitor" ${janitorFull ? "disabled" : ""} title="Hausmeister fegen den Müll von den Wegen.">
          <span>${toolIcon("janitor", 20)}</span><b>Hausmeister</b><small>${euro.format(JANITOR.cost)} € · ${janitors}/${JANITOR.max}</small>
        </button>
        <button type="button" class="stf-hire-btn${artistOn ? " on" : ""}${artistPoor ? " poor" : ""}" data-act="stf-hire-act" data-kind="artist" ${artistPoor && !artistOn ? "disabled" : ""} title="Straßenkünstler: macht gute Laune in der Nähe.">
          <span>${toolIcon("act:artist", 20)}</span><b>Straßen&shy;künstler</b><small>${euro.format(ACT_INFO.artist.cost)} € · ${actCount}/${MAX_ACTS}</small>
        </button>
        <button type="button" class="stf-hire-btn${mascotOn ? " on" : ""}${mascotPoor ? " poor" : ""}" data-act="stf-hire-act" data-kind="mascot" ${mascotPoor && !mascotOn ? "disabled" : ""} title="Maskottchen: macht gute Laune in der Nähe.">
          <span>${toolIcon("act:mascot", 20)}</span><b>Maskottchen</b><small>${euro.format(ACT_INFO.mascot.cost)} € · ${actCount}/${MAX_ACTS}</small>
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
      this.hooks.command({ op: "strain", role, name });
      this.confirmFire = false;
      this.hooks.sound("place");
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
      this.hooks.hireJanitor();
      return;
    }
    if (act === "stf-hire-act") {
      const kind = target.dataset.kind === "mascot" ? "mascot" : "artist";
      this.hooks.placeAct(kind);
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
    if (this.zoo) this.render(this.zoo, this.funds);
  }
}
