/**
 * 0.176: Parkschild Info-Overlay für wilde Tiere in der Stadt-Wildnis + dezente Warn-Pille.
 */
import {
  activeWildlife,
  speciesInfo,
  wildAnimalStatus,
  type CityState,
  type SafariAction,
  type WildAnimalState,
} from "../../../shared/src/index.ts";
import { setStableHtml } from "./stableHtml.ts";
const setHtml = (el: HTMLElement, html: string) => setStableHtml(el, html, (h) => h);

export interface WildlifeCardHooks {
  onAction: (id: number, action: SafariAction) => void;
  onFocusAnimal: (animal: WildAnimalState) => void;
  onClose: () => void;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function moodMeta(animal: WildAnimalState, hasMission: boolean, phase?: string): { label: string; tone: "good" | "warn" | "bad" | "info" } {
  if (hasMission) {
    if (phase === "driving_out") return { label: "Safari-Truck auf Anfahrt", tone: "info" };
    if (phase === "on_foot") return { label: "Zoo-Ranger vor Ort", tone: "warn" };
    return { label: "Rückfahrt zum Park", tone: "good" };
  }
  if (animal.mood === "attacking") return { label: "Greift Bewohner an!", tone: "bad" };
  if (animal.mood === "agitated") return { label: "Unruhig nahe der Stadt", tone: "warn" };
  if (animal.mood === "fleeing") return { label: "Flüchtet in die Wildnis", tone: "good" };
  return { label: "Ruhig in der Wildnis", tone: "good" };
}

export class WildlifeCard {
  private readonly card: HTMLElement;
  private readonly pill: HTMLButtonElement;
  private readonly hooks: WildlifeCardHooks;
  private openId: number | null = null;
  private alertAnimalId: number | null = null;
  private lastCity: CityState | null = null;

  constructor(hooks: WildlifeCardHooks) {
    this.hooks = hooks;

    this.card = document.createElement("aside");
    this.card.id = "wildlife-card";
    this.card.className = "wildlife-card";
    this.card.hidden = true;
    this.card.setAttribute("aria-label", "Wildtier-Info");
    document.body.appendChild(this.card);

    this.pill = document.createElement("button");
    this.pill.id = "wildlife-alert-pill";
    this.pill.type = "button";
    this.pill.className = "wildlife-alert-pill";
    this.pill.hidden = true;
    document.body.appendChild(this.pill);

    this.card.addEventListener("click", (ev) => {
      const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>("button[data-wl]");
      if (!btn || this.openId === null) return;
      const act = btn.dataset.wl;
      if (act === "close") {
        this.hide();
        this.hooks.onClose();
      } else if (act === "chase" || act === "capture") {
        this.hooks.onAction(this.openId, act);
      } else if (act === "focus" && this.lastCity) {
        const wl = activeWildlife(this.lastCity);
        const a = wl?.animals.find((entry) => entry.id === this.openId);
        if (a) this.hooks.onFocusAnimal(a);
      }
    });

    this.pill.addEventListener("click", () => {
      if (!this.lastCity || this.alertAnimalId === null) return;
      const wl = activeWildlife(this.lastCity);
      const a = wl?.animals.find((entry) => entry.id === this.alertAnimalId);
      if (!a) return;
      this.show(this.lastCity, a.id);
      this.hooks.onFocusAnimal(a);
    });
  }

  get isOpen(): boolean {
    return this.openId !== null && !this.card.hidden;
  }

  get selectedId(): number | null {
    return this.openId;
  }

  show(city: CityState, id: number): void {
    this.openId = id;
    this.card.hidden = false;
    this.sync(city, false);
  }

  hide(): void {
    this.openId = null;
    this.card.hidden = true;
  }

  sync(city: CityState, suppressPill: boolean): void {
    this.lastCity = city;
    const wl = activeWildlife(city);

    const attacker = wl?.animals.find((a) => a.mood === "attacking" && !wl.missions.some((m) => m.wildId === a.id));
    if (!suppressPill && attacker) {
      this.alertAnimalId = attacker.id;
      const name = speciesInfo(attacker.species)?.name ?? attacker.species;
      this.pill.hidden = false;
      setHtml(
        this.pill,
        "<span class=\"wl-pill-dot\" aria-hidden=\"true\"></span><span><b>Wildtier nahe Häusern:</b> " + escapeHtml(name) + "</span><span class=\"wl-pill-cta\">Ansehen</span>",
      );
    } else {
      this.alertAnimalId = null;
      this.pill.hidden = true;
    }

    if (this.openId === null || this.card.hidden) return;
    const animal = wl?.animals.find((a) => a.id === this.openId);
    if (!animal || animal.mood === "captured") {
      this.hide();
      this.hooks.onClose();
      return;
    }

    const st = wildAnimalStatus(city, animal);
    const mood = moodMeta(animal, !!st.mission, st.mission?.phase);
    const busy = !!st.mission || animal.mood === "fleeing";
    const roadHtml = st.road.hasRoad
      ? "<div class=\"wl-row wl-ok\"><span>Straßen-Anbindung</span><b>Bereit (" + Math.round(st.road.dist) + " Felder)</b></div>"
      : "<div class=\"wl-notice\">Bau eine Straße in diese Region, damit der Zoo-Ranger ausrücken kann.</div>";

    let actionsHtml = "";
    if (busy) {
      const phaseText =
        st.mission?.phase === "driving_out"
          ? "Safari-Truck fährt über das Straßennetz zur Wildnis…"
          : st.mission?.phase === "on_foot"
            ? st.mission.action === "capture"
              ? "Zoo-Ranger sichern das Tier für den Transport…"
              : "Zoo-Ranger vertreiben das Tier friedlich in die Wildnis…"
            : "Safari-Truck bringt das Tier zum Erlebnispark…";
      actionsHtml = "<p class=\"wl-mission-note\">" + escapeHtml(phaseText) + "</p>";
    } else if (st.road.hasRoad) {
      const canCapture = st.capture.ok;
      const hintText = !canCapture && st.capture.reason
        ? escapeHtml(st.capture.reason)
        : "Passt ins " + escapeHtml(st.capture.neededHabitat) + " im Erlebnispark.";
      actionsHtml =
        "<div class=\"wl-actions\">" +
        "<button type=\"button\" class=\"wl-btn wl-btn-chase\" data-wl=\"chase\">Verjagen</button>" +
        "<button type=\"button\" class=\"wl-btn wl-btn-capture\" data-wl=\"capture\"" + (canCapture ? "" : " disabled") + ">Einfangen &amp; in den Zoo bringen</button>" +
        "</div><p class=\"wl-hint\">" + hintText + "</p>";
    }

    setHtml(
      this.card,
      "<div class=\"wl-head\"><div><p class=\"eyebrow\">Wildnis · Tiersichtung</p><h3>" + escapeHtml(st.speciesName) + "</h3></div>" +
      "<button type=\"button\" class=\"wl-close\" data-wl=\"close\" aria-label=\"Schließen\">×</button></div>" +
      "<div class=\"wl-status wl-tone-" + mood.tone + "\">" + escapeHtml(mood.label) + "</div>" +
      "<div class=\"wl-meta\"><span>Lebensraum: <b>" + escapeHtml(st.capture.neededHabitat) + "</b></span>" +
      "<button type=\"button\" class=\"wl-link\" data-wl=\"focus\">Zentrieren</button></div>" +
      roadHtml + actionsHtml,
    );
  }
}
