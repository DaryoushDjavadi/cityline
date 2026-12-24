/**
 * Stadt-Feedback-Tafel: Lob, Beschwerden und Wünsche der Einwohner.
 * Inhalte kommen aus cityFeedback() (shared) — deterministic for coop.
 */
import {
  FB_CATEGORIES,
  FB_CATEGORY_NAME,
  cityFbGoLabel,
  cityFeedback,
  cityFeedbackDetail,
  type CityState,
  type PoliceIncidentStatus,
  type FbCategory,
  type FbPick,
  type FbTarget,
} from "../../../shared/src/index.ts";
import { fbCategoryIcon, fbIcon } from "./icons.ts";
import type { Cue } from "../audio/sfx.ts";

export interface CityFeedbackHooks {
  sound(cue: Cue): void;
  locate(target: FbTarget): void;
  opened(): void;
}

const setHtml = (el: HTMLElement, html: string): void => {
  if (el.dataset.html === html) return;
  el.dataset.html = html;
  el.innerHTML = html;
};

export class CityFeedbackBoard {
  private readonly panel: HTMLElement;
  private open = false;
  private filter: FbCategory | "all" = "all";
  private pick: FbPick | null = null;
  private city: CityState | null = null;
  private policeStatus?: PoliceIncidentStatus;
  private lastKey = "";

  constructor(private readonly hooks: CityFeedbackHooks) {
    this.panel = document.createElement("aside");
    this.panel.id = "city-fb";
    this.panel.className = "pk-fb city-fb";
    this.panel.hidden = true;
    this.panel.setAttribute("aria-label", "Feedback-Tafel der Stadt");
    document.body.append(this.panel);
    this.panel.addEventListener("click", (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
      if (!target) return;
      const act = target.dataset.act;
      if (act === "close") this.toggle(false);
      else if (act === "fb-filter") {
        this.filter = (target.dataset.cat as FbCategory | "all") ?? "all";
        this.render();
      } else if (act === "fb-open") this.openEntry(target);
      else if (act === "fb-back") {
        this.pick = null;
        this.render();
      } else if (act === "fb-go") {
        const kind = target.dataset.kind;
        const tile = Number(target.dataset.tile);
        if (!kind || !Number.isFinite(tile)) return;
        const go: FbTarget = {
          kind: kind as FbTarget["kind"],
          tile,
          label: target.dataset.label ?? "Ort",
          ...(target.dataset.id ? { id: Number(target.dataset.id) } : {}),
        };
        this.hooks.locate(go);
      }
    });
  }

  get isOpen(): boolean {
    return this.open;
  }

  toggle(next = !this.open): void {
    this.open = next;
    this.panel.hidden = !next;
    if (!next) this.pick = null;
    document.body.dataset.cityFb = next ? "on" : "off";
    if (next) {
      this.hooks.opened();
      this.render();
    }
  }

  update(city: CityState, policeStatus?: PoliceIncidentStatus): void {
    this.city = city;
    this.policeStatus = policeStatus;
    if (!this.open) return;
    const pKey = policeStatus ? `${policeStatus.noStation ? 1 : 0}${policeStatus.overloaded ? 1 : 0}${policeStatus.waitingIncidents}` : "0";
    const key = `${city.revision}:${city.tick}:${city.funds}|${city.food}|${pKey}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.render();
  }

  private openEntry(target: HTMLElement): void {
    const open = target.dataset.open;
    if (open === "comment" && target.dataset.id) this.pick = { open: "comment", id: target.dataset.id };
    else if (open === "topic" && target.dataset.topic && target.dataset.cat) {
      this.pick = { open: "topic", topic: target.dataset.topic, category: target.dataset.cat as FbCategory };
    } else return;
    this.hooks.sound("click");
    this.render();
    const body = this.panel.querySelector<HTMLElement>(".fb-body");
    if (body) body.scrollTop = 0;
  }

  private render(): void {
    const city = this.city;
    if (!city) return;
    const report = cityFeedback(city, this.policeStatus);
    const total = report.counts.lob + report.counts.beschwerde + report.counts.wunsch;
    const filter = this.filter;
    const tab = (id: FbCategory | "all", label: string, count: number) =>
      `<button type="button" class="fb-tab${filter === id ? " on" : ""}" data-act="fb-filter" data-cat="${id}" aria-pressed="${filter === id}">${id === "all" ? "" : fbCategoryIcon(id, 16)}<b>${label}</b><em>${count}</em></button>`;
    const attr = (value: string) => value.replace(/"/g, "&quot;");
    const go = (target: FbTarget) =>
      ` data-act="fb-go" data-kind="${target.kind}" data-tile="${target.tile}"${target.id !== undefined ? ` data-id="${target.id}"` : ""} data-label="${attr(target.label)}"`;
    const comments = report.comments.filter((entry) => filter === "all" || entry.category === filter);
    const topics = report.topics.filter((entry) => filter === "all" || entry.category === filter).slice(0, 6);
    const detail = this.pick ? cityFeedbackDetail(city, this.pick) : null;
    if (this.pick && !detail) this.pick = null;
    const selectedComment = this.pick?.open === "comment" ? this.pick.id : null;
    const selectedTopic = this.pick?.open === "topic" ? `${this.pick.topic}:${this.pick.category}` : null;
    const detailHtml = detail
      ? `<section class="fb-detail ${detail.category}" aria-label="Eintrag im Detail">
        <header><small>${FB_CATEGORY_NAME[detail.category]}</small><b>${detail.title}</b></header>
        ${detail.name ? `<p class="fb-who">${detail.name}</p>` : ""}
        <p class="fb-quote">${detail.text}</p>
        <ul class="fb-facts">${detail.place ? `<li><b>Ort</b> ${detail.place}</li>` : `<li><b>Ort</b> Kein bestimmter Ort</li>`}${detail.count !== null ? `<li><b>Einwohner</b> ${detail.count} äußern das</li>` : ""}${detail.facts.map((fact) => `<li>${fact}</li>`).join("")}</ul>
        <div class="fb-detail-act">
          ${detail.target ? `<button type="button" class="fb-go"${go(detail.target)}>${cityFbGoLabel(detail.target)}</button>` : ""}
          <button type="button" class="fb-back" data-act="fb-back">Zurück zur Liste</button>
        </div>
      </section>`
      : "";
    const body = report.visitors <= 0
      ? `<p class="fb-empty">Noch keine Einwohner – sobald Häuser stehen, hängen hier ihre Meinungen.</p>`
      : `${detailHtml}<section class="fb-top" aria-label="Top-Themen"><h4>Top-Themen</h4><ol>${topics.map((topic) => {
        const on = selectedTopic === `${topic.topic}:${topic.category}`;
        return `<li class="${topic.category}"><button type="button" class="${on ? "on" : ""}" data-act="fb-open" data-open="topic" data-topic="${attr(topic.topic)}" data-cat="${topic.category}"><span class="fb-ic">${fbIcon(topic.icon, 20)}</span><span class="fb-t">${topic.title}</span><i class="fb-n" title="${topic.count} Einwohner">${topic.count}</i></button></li>`;
      }).join("") || `<li class="fb-none">Nichts in dieser Kategorie.</li>`}</ol></section>
      <section class="fb-list" aria-label="Kommentare">${comments.map((entry) => {
        const on = selectedComment === entry.id;
        return `<article class="fb-c ${entry.category}${on ? " on" : ""}"><button type="button" class="fb-open" data-act="fb-open" data-open="comment" data-id="${attr(entry.id)}"><span class="fb-av">${fbIcon(entry.icon, 28)}<span class="fb-badge">${fbCategoryIcon(entry.category, 14)}</span></span><div><header><b>${entry.name}</b><small>${FB_CATEGORY_NAME[entry.category]}</small></header><p>${entry.text}</p></div></button></article>`;
      }).join("") || `<p class="fb-empty">Keine Kommentare in dieser Kategorie.</p>`}</section>`;
    const html = `
      <header class="fb-head"><h3>${fbIcon("board", 20)} Bürger-Feedback</h3><button type="button" class="fb-x" data-act="close" aria-label="Tafel schließen">×</button></header>
      <nav class="fb-tabs" aria-label="Kategorien">${tab("all", "Alle", total)}${FB_CATEGORIES.map((cat) => tab(cat, FB_CATEGORY_NAME[cat], report.counts[cat])).join("")}</nav>
      <div class="fb-body">${body}</div>`;
    const scroll = this.panel.querySelector<HTMLElement>(".fb-body")?.scrollTop ?? 0;
    setHtml(this.panel, html);
    const next = this.panel.querySelector<HTMLElement>(".fb-body");
    if (next) next.scrollTop = scroll;
  }
}
