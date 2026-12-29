/** Rebuild the reef of a beach: another kind of wave for everybody in the city. The sea shows the choice at once. */
import "./reefCard.css";
import { BASE_URL } from "../base.ts";

export interface ReefBeach {
  /** Name of the coast. */
  name: string;
  /** Rebuilt kind, -1 = natural. */
  kind: number;
  /** Name of the natural reef. */
  natural: string;
}

export interface ReefHost {
  beaches: () => readonly ReefBeach[];
  /** Look at this beach and show this kind of wave there; null ends the preview. */
  show: (beach: number, kind: number | null) => void;
  cost: number;
  funds: () => number;
  build: (beach: number, kind: number) => boolean;
  surf: (beach: number) => void;
  closed: () => void;
}

const KINDS: readonly { name: string; text: string }[] = [
  { name: "Korallenriff", text: "Von allem etwas, dazu eine kurze Tube." },
  { name: "Skelettbucht", text: "Endlose Tubes, hoch und schnell." },
  { name: "Tube-Riff", text: "Zwei Tubes mit einer Wand dazwischen." },
  { name: "Lange Wand", text: "Sanft und lang, gut für den Anfang." },
  { name: "Monsterriff", text: "Riesige Wellen, nur für Mutige." },
];
const euro = (n: number): string => `${new Intl.NumberFormat("de-DE").format(n)} €`;

export class ReefCard {
  private root: HTMLElement | null = null;
  private host: ReefHost | null = null;
  private beach = 0;
  private kind = 0;

  get open(): boolean { return this.root !== null; }

  show(host: ReefHost, beach: number, kind: number | null): void {
    this.hide();
    this.host = host;
    this.beach = beach;
    this.kind = kind ?? host.beaches()[beach]?.kind ?? -1;
    const root = document.createElement("section");
    root.id = "reef-card";
    root.setAttribute("aria-label", "Riff umbauen");
    root.addEventListener("click", this.onClick);
    document.body.append(root);
    document.body.dataset.reef = "on";
    this.root = root;
    this.paint();
    host.show(this.beach, this.kind);
  }

  hide(): void {
    if (!this.root) return;
    this.root.remove();
    this.root = null;
    delete document.body.dataset.reef;
    const host = this.host!;
    this.host = null;
    host.show(this.beach, null);
    host.closed();
  }

  /** News from the server: money, or a friend rebuilt it. */
  refresh(): void {
    if (this.root) this.paint();
  }

  private shown = "";

  private paint(): void {
    const host = this.host!;
    const beaches = host.beaches();
    const at = beaches[this.beach]!;
    const same = at.kind === this.kind;
    const poor = !same && this.kind >= 0 && host.funds() < host.cost;
    const tile = (kind: number, name: string, text: string): string => `<button type="button" class="rf-kind" data-kind="${kind}" aria-pressed="${kind === this.kind}"><img src="${BASE_URL}karten/reef_${kind < 0 ? "natur" : kind}.webp" alt="" width="104" height="66" loading="lazy" /><b>${name}</b><span>${text}</span></button>`;
    const scroll = this.root!.querySelector(".rf-kinds")?.scrollLeft ?? 0;
    const html = `
      <div class="rf-head">
        ${beaches.length > 1 ? `<button type="button" class="rf-step" data-step="-1" aria-label="Vorheriger Strand">‹</button>` : ""}
        <div><b>${at.name}</b><span>${at.kind < 0 ? `Natürlich: ${at.natural}` : `Umgebaut: ${KINDS[at.kind]!.name}`}</span></div>
        ${beaches.length > 1 ? `<button type="button" class="rf-step" data-step="1" aria-label="Nächster Strand">›</button>` : ""}
        <button type="button" class="rf-step rf-close" data-act="close" aria-label="Schließen">×</button>
      </div>
      <div class="rf-kinds">${tile(-1, "Wie die Natur", at.natural)}${KINDS.map((k, i) => tile(i, k.name, k.text)).join("")}</div>
      <div class="rf-acts">
        <button type="button" data-act="surf">Hier surfen</button>
        <button type="button" class="rf-ok" data-act="build" ${same || poor ? "disabled" : ""}>${same ? "So ist es" : poor ? `Es fehlen ${euro(host.cost - Math.floor(host.funds()))}` : this.kind < 0 ? "Zurückbauen" : `Umbauen für ${euro(host.cost)}`}</button>
      </div>`;
    // News come twice a second: the buttons stay the same ones as long as nothing changes
    if (html === this.shown && this.root!.firstChild) return;
    this.shown = html;
    this.root!.innerHTML = html;
    const list = this.root!.querySelector<HTMLElement>(".rf-kinds")!;
    list.scrollLeft = scroll;
    const pressed = list.querySelector<HTMLElement>("[aria-pressed=true]");
    if (pressed && (pressed.offsetLeft < scroll || pressed.offsetLeft + pressed.offsetWidth > scroll + list.clientWidth)) list.scrollLeft = pressed.offsetLeft - 12;
  }

  private readonly onClick = (event: MouseEvent): void => {
    const button = (event.target as HTMLElement).closest("button");
    const host = this.host;
    if (!button || !host) return;
    const { step, kind, act } = button.dataset;
    if (step) {
      const n = host.beaches().length;
      host.show(this.beach, null);
      this.beach = (this.beach + Number(step) + n) % n;
      this.kind = host.beaches()[this.beach]!.kind;
      host.show(this.beach, this.kind);
    } else if (kind !== undefined) {
      this.kind = Number(kind);
      host.show(this.beach, this.kind);
    } else if (act === "close") return this.hide();
    else if (act === "surf") {
      const beach = this.beach;
      this.hide();
      return host.surf(beach);
    } else if (act === "build" && !host.build(this.beach, this.kind)) return;
    this.paint();
  };
}
