/**
 * The first contracts, one step at a time: a line under the contract says what to do right now,
 * with the button for it. For the first street a hand shows the gesture.
 */
import "./coach.css";
import type { GoalStep } from "../../../shared/src/index.ts";
import { coachButton, coachLine } from "./coachText.ts";

export interface CoachNow {
  bit: number;
  text: string;
  step: GoalStep;
  tool: string;
  /** A building is standing on the map as a preview. */
  placing: boolean;
}

const HAND = '<svg viewBox="0 0 48 56" aria-hidden="true"><path d="M17 30V8a5 5 0 0 1 10 0v16l12 3a6 6 0 0 1 5 7l-2 11a9 9 0 0 1-9 8H23a9 9 0 0 1-8-5L6 35a4.5 4.5 0 0 1 7-5z" fill="#faf3e4" stroke="#382d36" stroke-width="3" stroke-linejoin="round"/></svg>';

export class Coach {
  private readonly root = document.createElement("div");
  private readonly line = document.createElement("p");
  private readonly button = document.createElement("button");
  private readonly hand = document.createElement("div");
  private step: GoalStep | null = null;
  private drawn = false;

  constructor(private readonly quest: HTMLElement, go: (step: GoalStep) => void) {
    this.root.id = "coach";
    this.root.hidden = true;
    this.root.setAttribute("role", "status");
    this.button.type = "button";
    this.button.addEventListener("click", () => this.step && go(this.step));
    this.root.append(this.line, this.button);
    quest.append(this.root);
    this.hand.id = "coach-hand";
    this.hand.hidden = true;
    this.hand.innerHTML = `<i></i>${HAND}`;
    document.body.append(this.hand);
    // The gesture is understood as soon as somebody starts it
    document.querySelector("canvas")?.addEventListener("pointerdown", () => {
      if (this.hand.hidden) return;
      this.drawn = true;
      this.hand.hidden = true;
    });
  }

  /** `alone`: the town has no contracts, so the line stands by itself under the top bar. */
  show(now: CoachNow | null, alone = false): void {
    const place = alone ? this.quest.parentElement! : this.quest;
    if (now && this.root.parentElement !== place) {
      if (alone) this.quest.after(this.root);
      else place.append(this.root);
    }
    this.step = now?.step ?? null;
    this.root.hidden = now === null;
    const busy = now !== null && now.step.tool === now.tool;
    if (!busy) this.drawn = false;
    this.hand.hidden = !(busy && now.bit === 1 && !this.drawn);
    if (!now) return;
    const text = coachLine(now, matchMedia("(pointer: coarse)").matches);
    if (this.line.textContent !== text) this.line.textContent = text;
    // 0.303.49: Am PC steht der Auftragstext schon in der Karte darüber – nicht doppelt im gelben Hinweis.
    const questText = this.quest.querySelector<HTMLElement>("#quest-text");
    const dup = !alone && this.root.parentElement === this.quest && text === now.text && !!questText && questText.textContent === text && questText.getClientRects().length > 0;
    this.line.hidden = dup;
    if (dup && coachButton(now) === null) this.root.hidden = true;
    const label = coachButton(now);
    this.button.hidden = label === null;
    if (label !== null && this.button.textContent !== label) this.button.textContent = label;
  }
}
