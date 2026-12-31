/** What is going on in the city, and what one can drive oneself: fire engine, ambulance, patrol car, getaway. */
import "./callCard.css";
import { CALL_INFO, type CallKind, type CityCall } from "../../../shared/src/index.ts";
import { escapeText, Sheet } from "./sheet.ts";
import type { DutyKind } from "../walk/duty.ts";

export interface CallHooks {
  list(): readonly CityCall[];
  /** Minutes and seconds left, in words. */
  left(call: CityCall): string;
  /** Why this cannot be driven here, null = go. */
  problem(kind: DutyKind): string | null;
  take(call: CityCall): void;
  start(kind: DutyKind): void;
  look(call: CityCall): void;
  /** Whether the crew of the city is on its way to this call. */
  crew(call: CityCall): boolean;
  follow(call: CityCall): void;
}

const TILES: readonly { kind: DutyKind; title: string; text: string; picture: string }[] = [
  { kind: "fire", title: "Brand löschen", text: "Hinfahren und den Strahl auf die Flammen halten.", picture: "einsatz_feuer" },
  { kind: "rescue", title: "Leben retten", text: "Verletzte einladen und heil in die Klinik bringen.", picture: "einsatz_rtw" },
  { kind: "thief", title: "Dieb jagen", text: "Dranbleiben oder rammen, bis er aufgibt.", picture: "einsatz_streife" },
  { kind: "flee", title: "Fluchtfahrt", text: "Häng die Polizei ab. Wer erwischt wird, sitzt.", picture: "einsatz_flucht" },
];
const WHAT: Readonly<Record<CallKind, string>> = { fire: "Ein Haus brennt", rescue: "Jemand ist verletzt", thief: "Ein Dieb flieht im Auto" };

export class CallCard extends Sheet {
  constructor(private readonly hooks: CallHooks) {
    super("Einsätze");
    this.root.classList.add("calls");
  }

  show(): void {
    const list = this.hooks.list();
    const row = (call: CityCall): string => `<div class="cc-row"><span><b>${WHAT[call.kind]}</b><span>${escapeText(call.drill ? "Übung" : `noch ${this.hooks.left(call)}`)}</span></span><button type="button" class="cc-look" data-act="look" data-id="${call.id}">Zeigen</button>${this.hooks.crew(call) ? `<button type="button" class="cc-look" data-act="follow" data-id="${call.id}">Folgen</button>` : ""}<button type="button" class="rc-main" data-act="take" data-id="${call.id}">Hinfahren</button></div>`;
    const tile = ({ kind, title, text, picture }: (typeof TILES)[number]): string => {
      const why = this.hooks.problem(kind);
      return `<button type="button" class="cc-tile" data-act="start" data-kind="${kind}"${why ? " disabled" : ""}><img src="/karten/${picture}.webp" alt="" loading="lazy"><b>${title}</b><span>${escapeText(why ?? text)}</span></button>`;
    };
    this.fill("Einsätze", false, `${list.length > 0 ? `<div class="cc-now">${list.map(row).join("")}</div>` : ""}<div class="cc-grid">${TILES.map(tile).join("")}</div><p class="cc-note">Ab und zu passiert etwas in der Stadt. ${Object.values(CALL_INFO).map((info) => info.station).slice(0, 2).join(", ")} und ${CALL_INFO.thief.station} kümmern sich auch ohne dich darum.</p>`);
    this.reveal();
  }

  protected act(name: string, button: HTMLButtonElement): void {
    if (name === "start") {
      this.close();
      this.hooks.start(button.dataset.kind as DutyKind);
      return;
    }
    const call = this.hooks.list().find((one) => one.id === Number(button.dataset.id));
    this.close();
    if (!call) return;
    if (name === "take") this.hooks.take(call);
    else if (name === "look") this.hooks.look(call);
    else if (name === "follow") this.hooks.follow(call);
  }
}
