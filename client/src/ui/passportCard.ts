/** The passport to look at, and the small stamp that lands on the picture when one is earned. */
import "./passport.css";
import { playSfx } from "../audio/sfx.ts";
import { FULL_COINS, STAMP_COINS, STAMPS, type Passport, type Stamp } from "./passport.ts";
import { escapeText, Sheet } from "./sheet.ts";

export class PassportCard extends Sheet {
  constructor(private readonly pass: Passport, private readonly go: (id: string) => void) {
    super("Entdeckerpass");
    this.root.classList.add("passport");
  }

  show(): void {
    const next = this.pass.next;
    const cell = (stamp: Stamp, i: number): string => {
      const got = this.pass.has(stamp.id);
      return `<button type="button" class="pp-cell${got ? " got" : ""}${stamp === next ? " next" : ""}" data-act="go" data-id="${stamp.id}" style="--turn:${((i * 37) % 17) - 8}deg"${got ? ` aria-label="${escapeText(stamp.title)}, gestempelt"` : ""}><img src="/karten/${stamp.picture}.webp" alt="" loading="lazy"><b>${escapeText(stamp.title)}</b><span>${escapeText(stamp.text)}</span></button>`;
    };
    this.fill("Entdeckerpass", false, `<p class="pp-sum">${next ? `<b>${this.pass.count} von ${STAMPS.length} Stempeln in dieser Stadt.</b> Jeder bringt ${STAMP_COINS} Taler, der volle Pass noch einmal ${FULL_COINS}. Tipp an, was du ausprobieren willst.` : "<b>Alle Stempel gesammelt.</b> Du kennst diese Stadt in- und auswendig."}</p><div class="pp-grid">${STAMPS.map(cell).join("")}</div>`);
    this.reveal();
  }

  protected act(name: string, button: HTMLButtonElement): void {
    if (name !== "go") return;
    this.close();
    this.go(button.dataset.id!);
  }
}

let timer = 0;
/** Lands with a thump, stays for a moment, never catches a tap. */
export function showStamp(stamp: Stamp, count: number, full: boolean, coins: number): void {
  document.getElementById("pp-stamp")?.remove();
  window.clearTimeout(timer);
  const box = document.createElement("div");
  box.id = "pp-stamp";
  box.setAttribute("role", "status");
  box.innerHTML = `<i><img src="/karten/${stamp.picture}.webp" alt=""></i><span><b>${escapeText(full ? "Entdeckerpass voll!" : stamp.title)}</b><span>Stempel ${count} von ${STAMPS.length}${coins > 0 ? `, +${coins} Taler` : ""}</span></span>`;
  document.body.append(box);
  playSfx(full ? "rank" : "achievement");
  timer = window.setTimeout(() => box.remove(), 4200);
}
