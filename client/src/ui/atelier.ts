/** The studio: everything painted by hand, by you or by friends in this city, to wear, hoist, take over or paint on. */
import "./photo.css";
import "./atelier.css";
import { isArtId, isArtKind, type ArtEntry, type ArtKind } from "../../../shared/src/art.ts";
import { apiUrl } from "../game/serverUrl.ts";
import { artUrl, knowArt } from "../render/artTextures.ts";
import type { Painter } from "./painter.ts";
import { escapeText, Sheet } from "./sheet.ts";

const WHY: Record<string, string> = { busy: "Gerade kommen zu viele Bilder an. Versuch es später noch einmal.", missing: "Diese Stadt ist noch nicht gespeichert.", bad_art: "Das Bild ist zu groß. Nimm etwas weniger Sprühdose." };
type Answer = { arts: ArtEntry[]; id?: string } | { why: string };

async function call(city: string, body?: object): Promise<Answer> {
  try {
    const answer = await fetch(apiUrl(`/api/arts/${encodeURIComponent(city)}`), body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    const data = await answer.json() as { ok?: boolean; arts?: ArtEntry[]; id?: string; reason?: string };
    if (data.ok && data.arts) return { arts: data.arts, id: data.id };
    return { why: WHY[data.reason ?? ""] ?? "Das hat nicht geklappt." };
  } catch {
    return { why: "Keine Verbindung." };
  }
}

/** Own pictures, remembered on this device: they come along to every city. */
const KEY = "cityline-malereien";
interface Mine { id: string; kind: ArtKind }
function mine(): Mine[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? (list as Mine[]).filter((entry) => isArtId(entry?.id) && isArtKind(entry?.kind)) : [];
  } catch {
    return [];
  }
}
function keep(list: Mine[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // Storage full or blocked: the city still has it
  }
}

export interface AtelierHooks {
  city: () => string | null;
  me: () => string;
  /** What is worn or hoisted right now, "" for nothing. */
  worn: (kind: ArtKind) => string;
  use: (kind: ArtKind, id: string) => void;
  /** On foot in front of a wall: may be sprayed; `old` hangs there already. */
  wall: () => { old: { art: string; by: string } | null } | null;
  /** Wash the picture off the wall. */
  scrub: () => void;
  /** Colour of the shirt behind a print. */
  cloth: () => string;
}

const TABS: readonly { kind: ArtKind; label: string; empty: string; use: string; on: string; off: string }[] = [
  { kind: "board", label: "Brett", empty: "Male dein eigenes Design. Es passt auf Skateboard, Snowboard, Surfbrett und Wakeboard.", use: "Drauf damit", on: "Ist auf deinem Brett", off: "Runter damit" },
  { kind: "shirt", label: "Shirt", empty: "Male einen Aufdruck für Brust und Rücken.", use: "Anziehen", on: "Hast du an", off: "Ausziehen" },
  { kind: "flag", label: "Stadtflagge", empty: "Male eine Flagge für eure Stadt. Sie weht am Rathaus, an Schulen und bei der Polizei.", use: "Hissen", on: "Weht über der Stadt", off: "Einholen" },
  { kind: "tag", label: "Graffiti", empty: "Male ein Graffiti. Durchsichtige Stellen lassen die Wand frei.", use: "An die Wand sprühen", on: "Hängt vor dir", off: "Wegputzen" },
];

export class Atelier extends Sheet {
  private kind: ArtKind = "board";
  private arts: ArtEntry[] | null = null;
  private big: string | null = null;
  private why = "";
  private sure = false;

  constructor(private readonly painter: Painter, private readonly hooks: AtelierHooks) { super("Atelier"); }

  show(kind: ArtKind = this.kind): void {
    this.kind = kind;
    this.arts = null;
    this.big = null;
    this.sure = false;
    this.why = "";
    this.reveal();
    this.paint();
    const city = this.hooks.city();
    if (city) void call(city).then((answer) => this.took(answer));
    else {
      this.arts = [];
      this.why = "Malen geht, sobald du in einer eigenen Stadt bist.";
      this.paint();
    }
  }

  private took(answer: Answer): void {
    if ("arts" in answer) {
      this.arts = answer.arts;
      this.why = "";
    } else {
      this.arts ??= [];
      this.why = answer.why;
    }
    if (this.open) this.paint();
  }

  /** Pictures of this tab: the city's, then own ones from elsewhere. */
  private list(): { id: string; by: string; mine: boolean }[] {
    const own = mine().filter((entry) => entry.kind === this.kind);
    const here = (this.arts ?? []).filter((art) => art.kind === this.kind).map((art) => ({ id: art.id, by: art.by, mine: own.some((entry) => entry.id === art.id) }));
    const rest = own.filter((entry) => !here.some((art) => art.id === entry.id)).map((entry) => ({ id: entry.id, by: "", mine: true }));
    const worn = this.hooks.worn(this.kind);
    if (worn && ![...here, ...rest].some((art) => art.id === worn)) rest.unshift({ id: worn, by: "", mine: false });
    return [...here, ...rest];
  }

  private paint(): void {
    const tab = TABS.find((entry) => entry.kind === this.kind)!;
    const worn = this.hooks.worn(this.kind);
    const look = this.kind === "shirt" ? ` style="background:${this.hooks.cloth()}"` : "";
    const art = this.list().find((entry) => entry.id === this.big);
    if (art) {
      this.fill(art.mine ? "Von dir" : art.by ? `Von ${art.by}` : "Bild", true, `<img class="at-big" data-kind="${this.kind}"${look} src="${artUrl(art.id)}" crossorigin="anonymous" alt="Gemaltes Bild">${this.why ? `<p>${this.why}</p>` : ""}<button type="button" class="rc-main" data-act="${worn === art.id ? "off" : "use"}">${worn === art.id ? tab.off : tab.use}</button><div class="rc-foot"><button type="button" class="tc-small" data-act="edit">${art.mine ? "Weitermalen" : "Kopieren und weitermalen"}</button><button type="button" class="tc-small tc-bad" data-act="drop">${this.sure ? "Wirklich wegwerfen?" : "Wegwerfen"}</button></div>`);
      return;
    }
    const list = this.list();
    const wall = this.kind === "tag" ? this.hooks.wall() : null;
    const hint = this.kind !== "tag" ? "" : !wall ? "<p>Geh zu Fuß nah an eine Hauswand, dann kannst du sprühen.</p>" : wall.old ? `<div class="rc-foot"><button type="button" class="tc-small" data-act="scrub">Von der Wand putzen</button></div>` : "<p>Such dir ein Bild aus oder male ein neues. Achtung, die Polizei darf dich nicht sehen.</p>";
    this.fill("Atelier", false, `<div class="at-tabs" role="tablist">${TABS.map((entry) => `<button type="button" role="tab" data-act="tab" data-kind="${entry.kind}" aria-selected="${entry.kind === this.kind}">${entry.label}</button>`).join("")}</div>${this.why ? `<p>${this.why}</p>` : list.length === 0 ? `<p>${tab.empty}</p>` : ""}${this.hooks.city() ? '<button type="button" class="rc-main" data-act="new">Neu malen</button>' : ""}${hint}${list.length > 0 ? `<div class="at-grid" data-kind="${this.kind}">${list.map((entry) => `<button type="button" data-act="big" data-id="${entry.id}"><span class="at-pic"${look}><img src="${artUrl(entry.id)}" crossorigin="anonymous" alt="" loading="lazy"></span><span>${entry.id === worn ? tab.on : escapeText(entry.mine ? "Von dir" : entry.by || "Von Freunden")}</span></button>`).join("")}</div>` : ""}`);
  }

  protected act(name: string, button: HTMLButtonElement): void {
    if (name !== "drop") this.sure = false;
    this.why = "";
    if (name === "tab") this.kind = button.dataset.kind as ArtKind;
    else if (name === "big") this.big = button.dataset.id!;
    else if (name === "back") this.big = null;
    else if (name === "use") this.hooks.use(this.kind, this.big!);
    else if (name === "scrub") {
      this.hooks.scrub();
      return this.close();
    } else if (name === "off") this.hooks.use(this.kind, "");
    else if (name === "new") return this.start(null);
    else if (name === "edit") {
      const image = this.root.querySelector<HTMLImageElement>(".at-big");
      if (image?.naturalWidth) return this.start(image);
      this.why = "Das Bild lädt noch.";
    } else if (name === "drop") {
      if (this.sure) {
        const id = this.big!;
        this.big = null;
        keep(mine().filter((entry) => entry.id !== id));
        const city = this.hooks.city();
        if (city && this.arts?.some((art) => art.id === id)) void call(city, { drop: id }).then((answer) => this.took(answer));
      }
      this.sure = !this.sure && this.big !== null;
    }
    this.paint();
  }

  /** Paint; the finished picture is worn at once. */
  start(from: CanvasImageSource | null, kind: ArtKind = this.kind): void {
    const city = this.hooks.city();
    if (!city) return;
    this.kind = kind;
    this.painter.open({
      kind,
      from,
      behind: kind === "shirt" ? this.hooks.cloth() : undefined,
      save: async (image, canvas) => {
        const answer = await call(city, { image, kind, by: this.hooks.me() });
        if ("why" in answer) return answer.why;
        const id = answer.id!;
        knowArt(id, kind, canvas);
        keep([{ id, kind }, ...mine().filter((entry) => entry.id !== id)]);
        this.arts = answer.arts;
        this.big = null;
        if (kind !== "tag" || this.hooks.wall()) this.hooks.use(kind, id);
        if (this.open) this.paint();
        return null;
      },
    });
  }
}
