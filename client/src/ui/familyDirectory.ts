/**
 * 0.204: Bewohner- & Familien-Verzeichnis im Stadt-Dock (Parkschild-Design).
 * Gruppiert alle Bewohner nach Familien/Haushalten, zeigt politische Gesinnungen,
 * konkrete Gründe, Stadt-Stimmungs-Balken, Filter/Suche und Rathaus-Forderungen.
 * Nutzt die echte Charakter-Portrait-Pipeline (renderAvatarPortrait + defaultAvatarForSeed).
 */
import {
  LEANING_INFO,
  POLITICAL_LEANING_ORDER,
  PRICE_TIERS,
  cityPoliticsSummary,
  type CityPoliticsSummary,
  type CityState,
  type PoliticalLeaning,
} from "../../../shared/src/index.ts";
import { renderAvatarPortrait } from "../render/avatarBuilder.ts";
import { childAvatarForSeed, defaultAvatarForSeed } from "./avatarConfig.ts";
import type { Cue } from "../audio/sfx.ts";

export interface FamilyDirectoryHooks {
  sound(cue: Cue): void;
  focusCell(cell: number): void;
  opened(): void;
}

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CHILD = "kind:";
const portraitCache = new Map<string, string>();
function residentPortrait(seedKey: string): string {
  const cached = portraitCache.get(seedKey);
  if (cached) return cached;
  try {
    const cfg = seedKey.startsWith(CHILD) ? childAvatarForSeed(seedKey) : defaultAvatarForSeed(seedKey);
    const url = renderAvatarPortrait(cfg);
    if (portraitCache.size > 240) portraitCache.clear();
    portraitCache.set(seedKey, url);
    return url;
  } catch {
    return "";
  }
}

function hydratePortraits(root: HTMLElement): void {
  const imgs = Array.from(root.querySelectorAll<HTMLImageElement>("img[data-avatar-seed]"));
  if (imgs.length === 0) return;
  let i = 0;
  const step = () => {
    const end = Math.min(i + 2, imgs.length);
    for (; i < end; i += 1) {
      const img = imgs[i];
      if (!img.isConnected) continue;
      const seed = img.dataset.avatarSeed;
      if (!seed) continue;
      const url = residentPortrait(seed);
      if (url) {
        img.src = url;
        img.removeAttribute("data-avatar-seed");
      }
    }
    if (i < imgs.length) window.setTimeout(step, 20);
  };
  window.setTimeout(step, 20);
}

export class FamilyDirectoryPanel {
  private readonly panel: HTMLElement;
  private open = false;
  private filter: PoliticalLeaning | "all" = "all";
  private query = "";
  private city: CityState | null = null;
  private lastSig = "";
  private lastSummary: CityPoliticsSummary | null = null;

  constructor(private readonly hooks: FamilyDirectoryHooks) {
    this.panel = document.createElement("aside");
    this.panel.id = "family-dir";
    this.panel.className = "family-dir";
    this.panel.hidden = true;
    this.panel.setAttribute("aria-label", "Bewohner- und Familien-Verzeichnis");
    document.body.append(this.panel);

    this.panel.addEventListener("click", (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>("[data-fd]");
      if (!target) return;
      const act = target.dataset.fd;
      if (act === "close") {
        this.toggle(false);
      } else if (act === "filter") {
        this.filter = (target.dataset.val as PoliticalLeaning | "all") ?? "all";
        this.hooks.sound("click");
        this.render(true);
      } else if (act === "jump") {
        const cell = Number(target.dataset.cell);
        if (Number.isFinite(cell) && cell >= 0) {
          this.hooks.sound("click");
          this.hooks.focusCell(cell);
          if (window.innerWidth <= 760) this.toggle(false);
        }
      }
    });

    this.panel.addEventListener("input", (event) => {
      const input = (event.target as HTMLElement).closest<HTMLInputElement>("[data-fd-search]");
      if (!input) return;
      this.query = input.value;
      this.renderBodyOnly();
    });
  }

  get isOpen(): boolean {
    return this.open;
  }

  toggle(next = !this.open): void {
    this.open = next;
    this.panel.hidden = !next;
    document.body.dataset.familyDir = next ? "on" : "off";
    document.querySelector("#open-families")?.setAttribute("aria-pressed", String(next));
    if (next) {
      this.hooks.sound("click");
      this.hooks.opened();
      this.render(true);
    }
  }

  update(city: CityState): void {
    this.city = city;
    if (!this.open) return;
    this.render(false);
  }

  private render(force: boolean): void {
    if (!this.city) return;
    const summary = cityPoliticsSummary(this.city);
    const sig = [
      summary.totalResidents,
      summary.totalFamilies,
      summary.counts.mitte,
      summary.counts.rechts,
      summary.counts.links,
      summary.counts.oeko,
      summary.avgFoodPrice ?? "-",
      summary.avgFuelPrice ?? "-",
      summary.demands.map((d) => `${d.id}:${d.supporters}`).join(","),
      this.filter,
    ].join("|");
    this.lastSummary = summary;
    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;

    const focusedSearch = this.panel.querySelector<HTMLInputElement>("[data-fd-search]") === document.activeElement;
    const selStart = focusedSearch ? (document.activeElement as HTMLInputElement).selectionStart : null;

    this.panel.innerHTML = this.buildHtml(summary);
    hydratePortraits(this.panel);

    if (focusedSearch) {
      const inp = this.panel.querySelector<HTMLInputElement>("[data-fd-search]");
      if (inp) {
        inp.focus();
        if (selStart !== null) inp.setSelectionRange(selStart, selStart);
      }
    }
  }

  private renderBodyOnly(): void {
    if (!this.city) return;
    const listEl = this.panel.querySelector<HTMLElement>(".fd-list");
    if (!listEl) {
      this.render(true);
      return;
    }
    const summary = this.lastSummary ?? cityPoliticsSummary(this.city);
    listEl.innerHTML = this.buildFamiliesHtml(summary);
    hydratePortraits(listEl);
  }

  private buildHtml(summary: CityPoliticsSummary): string {
    const barSegments = POLITICAL_LEANING_ORDER.map((l) => {
      const pct = summary.percents[l];
      if (pct <= 0) return "";
      const info = LEANING_INFO[l];
      return `<span class="fd-bar-seg" style="width:${pct}%;background:${info.color}" title="${info.label}: ${pct}%"></span>`;
    }).join("");

    const legendPills = POLITICAL_LEANING_ORDER.map((l) => {
      const info = LEANING_INFO[l];
      const pct = summary.percents[l];
      const cnt = summary.counts[l];
      return `<span class="fd-leg-item"><i class="fd-dot" style="background:${info.color}"></i><b>${info.label}</b> <span>${pct}% (${cnt})</span></span>`;
    }).join("");

    const priceBadges: string[] = [];
    if (summary.supermarkets > 0 && summary.avgFoodPrice) {
      const p = PRICE_TIERS[summary.avgFoodPrice];
      priceBadges.push(`<span class="fd-price-chip ${summary.avgFoodPrice}">Supermarkt: ${p.label} (${p.foodPriceText})</span>`);
    } else {
      priceBadges.push(`<span class="fd-price-chip muted">Kein Supermarkt</span>`);
    }
    if (summary.gasStations > 0 && summary.avgFuelPrice) {
      const p = PRICE_TIERS[summary.avgFuelPrice];
      priceBadges.push(`<span class="fd-price-chip ${summary.avgFuelPrice}">Tankstelle: ${p.label} (${p.fuelPriceText})</span>`);
    } else {
      priceBadges.push(`<span class="fd-price-chip muted">Keine Tankstelle</span>`);
    }

    const demandsHtml = summary.demands.length > 0
      ? `<div class="fd-demands">
          <div class="fd-demands-head">Aktive Rathaus-Forderungen (${summary.demands.length})</div>
          ${summary.demands.map((d) => `
            <div class="fd-demand-row ${d.severity}">
              <div class="fd-demand-copy">
                <strong>${esc(d.title)}</strong>
                <span>${esc(d.detail)}</span>
              </div>
              ${d.targetCell !== null ? `<button type="button" class="fd-jump-btn" data-fd="jump" data-cell="${d.targetCell}">Zeigen</button>` : ""}
            </div>
          `).join("")}
        </div>`
      : "";

    const filtersHtml = [
      `<button type="button" class="fd-filter${this.filter === "all" ? " active" : ""}" data-fd="filter" data-val="all">Alle (${summary.totalResidents})</button>`,
      ...POLITICAL_LEANING_ORDER.map((l) => {
        const info = LEANING_INFO[l];
        return `<button type="button" class="fd-filter${this.filter === l ? " active" : ""}" data-fd="filter" data-val="${l}"><i class="fd-dot" style="background:${info.color}"></i>${info.label} (${summary.counts[l]})</button>`;
      }),
    ].join("");

    return `
      <header class="fd-head">
        <div>
          <h2>Familien</h2>
          <span class="fd-count">${summary.totalFamilies.toLocaleString("de-DE")} Familien · ${summary.totalResidents.toLocaleString("de-DE")} Bewohner mit Namen</span>
        </div>
        <button type="button" class="fd-close" data-fd="close" aria-label="Schließen">×</button>
      </header>
      <section class="fd-overview" aria-label="Stadt-Stimmung">
        <div class="fd-bar-track" role="img" aria-label="Verteilung der politischen Gesinnungen">
          ${summary.totalResidents > 0 ? barSegments : '<span class="fd-bar-empty">Noch keine Einwohner</span>'}
        </div>
        <div class="fd-legend">${legendPills}</div>
        <div class="fd-prices">${priceBadges.join("")}</div>
      </section>
      ${demandsHtml}
      <div class="fd-controls">
        <div class="fd-filters" role="tablist" aria-label="Nach Gesinnung filtern">${filtersHtml}</div>
        <input type="search" class="fd-search" data-fd-search="1" value="${esc(this.query)}" placeholder="Familie oder Bewohner suchen…" aria-label="Familie suchen" />
      </div>
      <div class="fd-list">${this.buildFamiliesHtml(summary)}</div>
    `;
  }

  private buildFamiliesHtml(summary: CityPoliticsSummary): string {
    if (summary.families.length === 0) {
      return `<div class="fd-empty">Noch keine Wohnhäuser besiedelt. Baue Häuser an einer Straße mit Strom &amp; Wasser, dann ziehen die ersten Familien ein.</div>`;
    }
    const q = this.query.trim().toLowerCase();
    const filtered = summary.families.filter((fam) => {
      const matchesFilter =
        this.filter === "all" || fam.members.some((m) => m.leaning === this.filter);
      if (!matchesFilter) return false;
      if (!q) return true;
      if (fam.surname.toLowerCase().includes(q) || fam.houseLabel.toLowerCase().includes(q)) return true;
      return fam.members.some((m) => m.name.toLowerCase().includes(q) || m.job.toLowerCase().includes(q));
    });

    if (filtered.length === 0) {
      return `<div class="fd-empty">Keine Familie passt zum aktuellen Filter.</div>`;
    }

    return filtered.map((fam) => {
      const happyPct = Math.round(fam.happinessScore * 100);
      const visibleMembers = this.filter === "all"
        ? fam.members
        : fam.members.filter((m) => m.leaning === this.filter);
      const memberRows = visibleMembers.map((m) => {
        const info = LEANING_INFO[m.leaning];
        const seedKey = `${m.child ? CHILD : ""}${fam.home}-${fam.surname}-${m.name}`;
        const cachedAvatar = portraitCache.get(seedKey);
        const reasonChips = m.reasons
          .map((r) => `<span class="fd-reason">${esc(r)}</span>`)
          .join("");
        return `
          <div class="fd-member">
            <img class="fd-avatar" ${cachedAvatar ? `src="${cachedAvatar}"` : `data-avatar-seed="${esc(seedKey)}"`} alt="" width="34" height="34" />
            <div class="fd-member-main">
              <div class="fd-member-top">
                <strong class="fd-member-name">${esc(m.name)}</strong>
                <span class="fd-leaning-badge" style="background:${info.color}">${info.label}</span>
              </div>
              <div class="fd-member-meta">
                <span>${esc(m.job)}</span>
                <span>·</span>
                <span>${esc(m.educationLabel)}</span>
                <span>·</span>
                <span>Stimmung ${Math.round(m.happinessScore * 100)}%</span>
              </div>
              <div class="fd-reasons">${reasonChips}</div>
            </div>
          </div>
        `;
      }).join("");

      return `
        <article class="fd-family">
          <div class="fd-family-head">
            <div>
              <strong class="fd-family-title">Familie ${esc(fam.surname)}</strong>
              <span class="fd-family-sub">${fam.members.length} ${fam.members.length === 1 ? "Person" : "Personen"} · ${esc(fam.houseLabel)} · ${happyPct}% (${esc(fam.happinessLabel)})</span>
            </div>
            <button type="button" class="fd-jump-btn" data-fd="jump" data-cell="${fam.home}" title="Zum Wohnhaus springen">Zum Haus</button>
          </div>
          <div class="fd-members">${memberRows}</div>
        </article>
      `;
    }).join("");
  }
}
