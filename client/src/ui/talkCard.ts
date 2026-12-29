/** Talking to somebody of the city: a face, a few words, three answers, presents and an invitation to move in. */
import {
  answerTo, bondWord, HEARTS, HEARTS_WED, hello, MEAL, MEAL_WED, natureOf, PRESENTS, talkGain, TALK_ROUNDS, TOPICS, topicsFor, type Bond, type Topic,
} from "../../../shared/src/index.ts";
import { playSfx, playSound } from "../audio/sfx.ts";
import { wallet } from "../game/wallet.ts";
import { renderAvatarPortrait } from "../render/avatarBuilder.ts";
import type { AvatarConfig } from "./avatarConfig.ts";

export interface TalkPartner { id: string; name: string; look: AvatarConfig; /** What they are up to, or their job. */ note: string }
export interface TalkHost {
  /** Day of the city. */
  day(): number;
  bond(id: string): Bond | null;
  /** New or changed, as it stands now; null = the city says no. */
  save(partner: TalkPartner, change: Partial<Bond>): Bond | null;
  /** Pays into the till of the city, where the shops are. */
  pay(amount: number): Promise<boolean>;
  /** Own houses with room for one more. */
  houses(): { kind: number; name: string }[];
  /** True in the home of the player, where there is something to eat. */
  home(): boolean;
  /** Married to this one; to somebody else = "other". */
  wed(id: string): "me" | "other" | null;
  /** They said yes: choose a place. */
  marry(partner: TalkPartner): void;
  part(partner: TalkPartner): void;
  closed(): void;
}

export class TalkCard {
  private readonly box = document.createElement("section");
  private partner: TalkPartner | null = null;
  private round = 0;
  private line = "";
  private view: "talk" | "gift" | "move" | "part" = "talk";
  private busy = false;
  /** As it stands after the last answer: a state of the city from before may still come in. */
  private now: Bond | null = null;
  private readonly key = (event: KeyboardEvent): void => {
    const n = ["Digit1", "Digit2", "Digit3"].indexOf(event.code);
    if (event.code !== "Escape" && n < 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (n < 0) return this.close();
    this.box.querySelectorAll<HTMLButtonElement>(".tk-list button")[n]?.click();
  };

  constructor(private readonly host: TalkHost) {
    this.box.id = "talk-card";
    this.box.hidden = true;
    this.box.setAttribute("role", "dialog");
    document.body.append(this.box);
    this.box.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      if (button) void this.click(button.dataset);
    });
  }

  get open(): string | null { return this.partner?.id ?? null; }

  show(partner: TalkPartner): void {
    if (this.partner) this.close(true);
    this.partner = partner;
    this.round = 0;
    this.view = "talk";
    this.now = null;
    const bond = this.bond(partner.id);
    const today = this.host.day();
    const cooked = this.canEat(bond);
    this.line = cooked ? `Ich habe ${natureOf(partner.id).dish} gekocht! Hast du Hunger?` : hello(partner.name.split(" ")[0]!, bond?.hearts ?? 0, today, partner.id);
    if (bond && bond.talked === today && !cooked) this.line = "Wir haben ja vorhin erst geredet. Morgen erzähle ich dir mehr!";
    window.addEventListener("keydown", this.key, true);
    this.box.hidden = false;
    playSound("open");
    this.paint();
  }

  close(quiet = false): void {
    if (!this.partner) return;
    this.partner = null;
    this.box.hidden = true;
    window.removeEventListener("keydown", this.key, true);
    if (quiet) return;
    playSound("close");
    this.host.closed();
  }

  private bond(id: string): Bond | null { return this.now ?? this.host.bond(id); }
  private keep(partner: TalkPartner, change: Partial<Bond>): boolean {
    const next = this.host.save(partner, { ...this.now, ...change });
    if (next) this.now = next;
    return !!next;
  }
  private canEat(bond: Bond | null): boolean { return this.host.home() && !!bond && bond.lives >= 0 && bond.ate !== this.host.day(); }

  private async click(data: DOMStringMap): Promise<void> {
    const { partner } = this;
    if (!partner || this.busy) return;
    const { act, topic, gift, house } = data;
    const today = this.host.day();
    const bond = this.bond(partner.id);
    const hearts = bond?.hearts ?? 0;
    const change = (by: number, more: Partial<Bond> = {}): void => {
      const next = Math.max(0, Math.min(100, hearts + by));
      if (!this.keep(partner, { hearts: next, ...more })) return;
      const [was, is] = [bondWord(hearts), bondWord(next)];
      if (by > 0) this.hearts(by);
      if (next > hearts && was !== is) {
        playSfx("achievement");
        this.line += next >= HEARTS.move ? " Weißt du was? Ich würde sofort bei dir einziehen." : next >= HEARTS.friend ? " Ich glaube, wir sind jetzt Freunde!" : "";
      }
    };
    if (act === "close") return this.close();
    if (act === "marry") {
      this.close(true);
      playSfx("win");
      return this.host.marry(partner);
    }
    if (act === "parted") {
      this.host.part(partner);
      this.view = "talk";
      this.line = "Schade. Aber Freunde bleiben wir, versprochen?";
      return this.paint();
    }
    if (act) {
      this.view = act as typeof this.view;
      playSound("tab");
    }
    if (topic) {
      const by = talkGain(partner.id, topic as Topic);
      this.line = answerTo(partner.id, topic as Topic, today + this.round);
      this.round += 1;
      playSound("tap");
      change(by, { talked: this.round >= TALK_ROUNDS ? today : bond?.talked ?? -1 });
    }
    if (gift) {
      const present = PRESENTS.find((one) => one.id === gift)!;
      if (wallet.coins < present.price) return;
      this.busy = true;
      this.paint();
      const paid = await this.host.pay(present.price);
      this.busy = false;
      if (this.partner !== partner) return;
      this.view = "talk";
      if (paid) {
        this.line = present.id === "blumen" ? "Für mich? Die riechen ja wunderbar!" : present.id === "kuchen" ? "Kuchen! Du weißt, wie man Freunde macht." : "Nein! Karten für das Konzert? Ich fasse es nicht!";
        playSfx("goal");
        change(present.gain, { gave: today });
      } else this.line = "Der Laden hat gerade keine Verbindung. Versuch es gleich noch mal.";
    }
    if (house !== undefined) {
      const lives = Number(house);
      this.view = "talk";
      if (this.keep(partner, { lives, hearts })) {
        this.line = lives >= 0 ? "Wirklich? Ich packe sofort meine Koffer! Bis gleich zu Hause." : "Schade. Aber wir bleiben Freunde, ja?";
        playSfx(lives >= 0 ? "win" : "toggle");
      } else this.line = "Das klappt leider nicht. Vielleicht ist kein Platz mehr frei.";
    }
    if (data.eat !== undefined) {
      const meal = this.host.wed(partner.id) === "me" ? MEAL_WED : MEAL;
      wallet.treat(meal.minutes, meal.more);
      this.line = `${meal === MEAL_WED ? "Mit ganz viel Liebe gekocht!" : "Lass es dir schmecken!"} ${meal.minutes} Minuten lang bekommst du ${Math.round(meal.more * 100)} % mehr Taler.`;
      playSfx("upgrade");
      change(2, { ate: today });
    }
    this.paint();
  }

  /** Little hearts float up beside the face. */
  private hearts(count: number): void {
    const face = this.box.querySelector(".tk-face");
    if (!face) return;
    window.setTimeout(() => {
      const at = this.box.querySelector(".tk-face");
      for (let i = 0; i < Math.min(5, count); i += 1) {
        const heart = document.createElement("i");
        heart.className = "tk-fly";
        heart.style.setProperty("--x", `${(i - 2) * 16 + 8}px`);
        heart.style.animationDelay = `${i * 90}ms`;
        at?.append(heart);
        window.setTimeout(() => heart.remove(), 1600);
      }
    }, 30);
  }

  private paint(): void {
    const { partner, box } = this;
    if (!partner) return;
    const today = this.host.day();
    const bond = this.bond(partner.id);
    const hearts = bond?.hearts ?? 0;
    const wed = this.host.wed(partner.id);
    const told = bond?.talked === today || this.round >= TALK_ROUNDS;
    const list: string[] = [];
    if (this.view === "gift") {
      for (const one of PRESENTS) list.push(`<button type="button" data-gift="${one.id}"${this.busy || wallet.coins < one.price ? " disabled" : ""}><span>${one.name}</span><span class="coins">${one.price}</span></button>`);
    } else if (this.view === "move") {
      for (const one of this.host.houses()) list.push(`<button type="button" data-house="${one.kind}">${one.name}</button>`);
      if (!list.length) list.push("<p>Dafür brauchst du ein eigenes Haus mit einem freien Platz. Du baust es im Baumenü unter „Mein Haus“.</p>");
    } else if (this.view === "part") list.push('<p>Wollt ihr euch wirklich trennen?</p><button type="button" data-act="parted">Ja, trennen</button>');
    else if (this.canEat(bond)) list.push(`<button type="button" data-eat>${natureOf(partner.id).dish} essen</button>`);
    else if (!told) for (const topic of topicsFor(partner.id, today, this.round)) list.push(`<button type="button" data-topic="${topic}">${TOPICS[topic]}</button>`);
    const more: string[] = [];
    if (this.view !== "talk") more.push('<button type="button" data-act="talk">Zurück</button>');
    else {
      if (bond?.gave !== today) more.push('<button type="button" data-act="gift">Schenken</button>');
      if (wed === "me") more.push('<button type="button" data-act="part">Trennen</button>');
      else if (hearts >= HEARTS_WED && !wed) more.push('<button type="button" class="big" data-act="marry">Willst du mich heiraten?</button>');
      if (wed === "me") { /* lives here for good */ }
      else if (bond && bond.lives >= 0) more.push('<button type="button" data-house="-1">Ausziehen bitten</button>');
      else if (hearts >= HEARTS.move) more.push('<button type="button" class="big" data-act="move">Zieh bei mir ein!</button>');
      more.push('<button type="button" data-act="close">Tschüss</button>');
    }
    box.setAttribute("aria-label", `Gespräch mit ${partner.name}`);
    box.innerHTML = `<div class="tk-face${wed === "me" ? " wed" : ""}"><img src="${renderAvatarPortrait(partner.look)}" alt=""></div>
      <header><b>${partner.name}</b><span>${partner.note} · ${natureOf(partner.id).name}</span>
      <div class="tk-bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${hearts}" aria-label="Freundschaft"><i style="width:${hearts}%"></i><u style="left:${HEARTS.friend}%"></u><u style="left:${HEARTS.move}%"></u></div><em>${wed === "me" ? "Mit dir verheiratet" : bondWord(hearts)}${bond && bond.lives >= 0 ? " · wohnt bei dir" : ""}</em></header>
      <p class="tk-line" aria-live="polite">${this.line}</p>
      <div class="tk-list">${list.join("")}</div><div class="tk-more">${more.join("")}</div>`;
  }
}
