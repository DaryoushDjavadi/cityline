/** 0.200: In-game "Test-Checkliste" tab inside #notes with localStorage persistence & automatic bot feedback webhook. */

import { apiUrl } from "../game/serverUrl.ts";

export interface ChecklistFeature {
  id: string;
  version: string;
  title: string;
  desc: string;
}

export interface ChecklistEntryState {
  tested: boolean;
  note: string;
  sentAt?: string;
  forwarded?: boolean;
}

export type ChecklistFilter = "all" | "open" | "tested";

export const CHECKLIST_STORAGE_KEY = "cityline-test-checklist-v1";

export const CHECKLIST_FEATURES: ChecklistFeature[] = [
  {
    id: "building-rotate",
    version: "0.200",
    title: "Gebäude drehen",
    desc: "90°-Drehen im Inspector (Stadt & Park) dreht sofort sichtbar in 3D und schließt das Overlay.",
  },
  {
    id: "avatar-portraits",
    version: "0.200",
    title: "Charakter-Editor & neue Portraits",
    desc: "Freundlichere 3D-Gesichter ohne gruselige Augen, weiches Licht & Profil-Icon-Editor.",
  },
  {
    id: "backdrop-scrim-fix",
    version: "0.200",
    title: "Kein grauer Schleier im Flug",
    desc: "Keine hängengebliebene dunkle transparente Fläche mehr im Sportflieger- oder Spezialmodus.",
  },
  {
    id: "profile-delete",
    version: "0.200",
    title: "Profile löschen",
    desc: "Spielerprofile unter „Wer spielt?“ mit Bestätigung sauber entfernen.",
  },
  {
    id: "brawl-park",
    version: "0.197",
    title: "Prügelei im Park",
    desc: "Besucher-Schlägerei, zentrierte Kampf-Kamera & 3D-Boxer-Animationen.",
  },
  {
    id: "unified-build",
    version: "0.198",
    title: "Einheitlicher Baumodus",
    desc: "Gemeinsame Vorschau- & Bestätigungsleiste (Bauen, Drehen, Abbrechen) in Stadt & Park.",
  },
  {
    id: "build-over-pipes",
    version: "0.198",
    title: "Bauen über Leitungen",
    desc: "Häuser & Gebäude direkt über Strom- und Wasserleitungen setzen.",
  },
  {
    id: "picking-3d",
    version: "0.198",
    title: "3D-Klick-Erkennung",
    desc: "Treffsicheres Antippen von Gebäuden, Fahrzeugen & Terrain.",
  },
  {
    id: "construction-workers",
    version: "0.199",
    title: "Baustellen & Arbeiter",
    desc: "Bewohner-Modelle mit Warnweste, Helm, Werkzeug & 4 Animationen ohne Wand-Clipping.",
  },
  {
    id: "buy-progress-bar",
    version: "0.199",
    title: "Kauf-Button Progress-Bar",
    desc: "Kauf- & Personal-Buttons reagieren beim 1. Tippen mit animiertem Fortschrittsbalken.",
  },
  {
    id: "loading-tips",
    version: "0.199.1",
    title: "Lade-Texte & Tipps",
    desc: "Kompakte „Lädt …“-Pille & wechselnde Tipps beim Laden ohne Überdeckung.",
  },
  {
    id: "unlimited-coasters",
    version: "0.199.1",
    title: "Unbegrenzte Achterbahnen",
    desc: "Kein 4er-Limit mehr für Achterbahnen im Erlebnispark.",
  },
];

type StoredMap = Record<string, ChecklistEntryState>;

function loadState(): StoredMap {
  try {
    const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<ChecklistEntryState>>;
    const out: StoredMap = {};
    for (const feat of CHECKLIST_FEATURES) {
      const item = parsed?.[feat.id];
      if (!item || typeof item !== "object") continue;
      out[feat.id] = {
        tested: Boolean(item.tested),
        note: typeof item.note === "string" ? item.note : "",
        sentAt: typeof item.sentAt === "string" ? item.sentAt : undefined,
        forwarded: typeof item.forwarded === "boolean" ? item.forwarded : undefined,
      };
    }
    return out;
  } catch {
    return {};
  }
}

function saveState(state: StoredMap): void {
  try {
    localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore storage quota */
  }
}

export interface TestChecklistOptions {
  container: HTMLElement;
  getPlayerName: () => string;
  getAppVersion: () => string;
}

export function mountTestChecklist(options: TestChecklistOptions): { refresh: () => void } {
  const state: StoredMap = loadState();
  let filter: ChecklistFilter = "all";
  let copyNotice = "";
  let copyTimer = 0;

  const entryOf = (id: string): ChecklistEntryState => {
    if (!state[id]) state[id] = { tested: false, note: "" };
    return state[id]!;
  };

  const render = () => {
    const testedCount = CHECKLIST_FEATURES.filter((f) => entryOf(f.id).tested).length;
    const totalCount = CHECKLIST_FEATURES.length;
    const pct = totalCount > 0 ? Math.round((testedCount / totalCount) * 100) : 0;

    const visible = CHECKLIST_FEATURES.filter((f) => {
      const tested = entryOf(f.id).tested;
      if (filter === "open") return !tested;
      if (filter === "tested") return tested;
      return true;
    });

    options.container.replaceChildren();

    // Header summary + progress bar + copy fallback
    const top = document.createElement("div");
    top.className = "tcl-top";

    const progressWrap = document.createElement("div");
    progressWrap.className = "tcl-progress-wrap";
    const progressText = document.createElement("div");
    progressText.className = "tcl-progress-row";
    progressText.innerHTML = `<strong class="tcl-count">${testedCount} / ${totalCount} getestet</strong><span class="tcl-pct">${pct} %</span>`;
    const bar = document.createElement("div");
    bar.className = "tcl-bar";
    const fill = document.createElement("span");
    fill.className = "tcl-bar-fill";
    fill.style.width = `${pct}%`;
    bar.append(fill);
    progressWrap.append(progressText, bar);

    const controls = document.createElement("div");
    controls.className = "tcl-controls";

    const filters = document.createElement("div");
    filters.className = "tcl-filters";
    filters.setAttribute("role", "tablist");
    filters.setAttribute("aria-label", "Filter");
    const filterDefs: Array<{ id: ChecklistFilter; label: string }> = [
      { id: "all", label: `Alle (${totalCount})` },
      { id: "open", label: `Offen (${totalCount - testedCount})` },
      { id: "tested", label: `Getestet (${testedCount})` },
    ];
    for (const def of filterDefs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = filter === def.id ? "tcl-pill active" : "tcl-pill";
      btn.setAttribute("aria-pressed", String(filter === def.id));
      btn.textContent = def.label;
      btn.addEventListener("click", () => {
        filter = def.id;
        render();
      });
      filters.append(btn);
    }

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "tcl-copy-btn";
    copyBtn.textContent = copyNotice || "Alles kopieren";
    copyBtn.addEventListener("click", async () => {
      const lines = [
        `# Cityline Test-Checkliste (${options.getAppVersion()}) — ${testedCount}/${totalCount} getestet`,
        ...CHECKLIST_FEATURES.map((f) => {
          const e = entryOf(f.id);
          const mark = e.tested ? "[x]" : "[ ]";
          const notePart = e.note.trim() ? ` — ${e.note.trim()}` : "";
          return `- ${mark} ${f.title} (v${f.version})${notePart}`;
        }),
      ];
      try {
        await navigator.clipboard.writeText(lines.join("\n"));
        copyNotice = "Kopiert";
      } catch {
        copyNotice = "Kopieren nicht möglich";
      }
      render();
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        copyNotice = "";
        render();
      }, 2200);
    });

    controls.append(filters, copyBtn);
    top.append(progressWrap, controls);
    options.container.append(top);

    // Feature cards
    const list = document.createElement("div");
    list.className = "tcl-list";

    if (visible.length === 0) {
      const empty = document.createElement("p");
      empty.className = "tcl-empty";
      empty.textContent = filter === "open" ? "Alle Features abgehakt — stark!" : "Noch keine Features in diesem Filter.";
      list.append(empty);
    }

    for (const feat of visible) {
      const entry = entryOf(feat.id);
      const card = document.createElement("article");
      card.className = entry.tested ? "tcl-card is-tested" : "tcl-card";
      card.dataset.featureId = feat.id;

      const head = document.createElement("div");
      head.className = "tcl-card-head";

      const checkBtn = document.createElement("button");
      checkBtn.type = "button";
      checkBtn.className = entry.tested ? "tcl-check checked" : "tcl-check";
      checkBtn.setAttribute("role", "checkbox");
      checkBtn.setAttribute("aria-checked", String(entry.tested));
      checkBtn.setAttribute("aria-label", `${feat.title} als getestet markieren`);
      checkBtn.innerHTML = entry.tested
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>'
        : '<span class="tcl-check-box" aria-hidden="true"></span>';
      checkBtn.addEventListener("click", () => {
        entry.tested = !entry.tested;
        saveState(state);
        render();
      });

      const meta = document.createElement("div");
      meta.className = "tcl-meta";
      const titleRow = document.createElement("div");
      titleRow.className = "tcl-title-row";
      const titleEl = document.createElement("h3");
      titleEl.className = "tcl-title";
      titleEl.textContent = feat.title;
      const verEl = document.createElement("span");
      verEl.className = "tcl-ver";
      verEl.textContent = `v${feat.version}`;
      titleRow.append(titleEl, verEl);

      const descEl = document.createElement("p");
      descEl.className = "tcl-desc";
      descEl.textContent = feat.desc;
      meta.append(titleRow, descEl);

      head.append(checkBtn, meta);

      const noteInput = document.createElement("textarea");
      noteInput.className = "tcl-note";
      noteInput.rows = 2;
      noteInput.maxLength = 1500;
      noteInput.placeholder = "Wie fandest du's? Bugs, Ideen …";
      noteInput.value = entry.note;
      noteInput.setAttribute("aria-label", `Feedback zu ${feat.title}`);
      noteInput.addEventListener("input", () => {
        entry.note = noteInput.value;
        saveState(state);
      });

      const foot = document.createElement("div");
      foot.className = "tcl-card-foot";

      const badge = document.createElement("span");
      badge.className = "tcl-status";
      if (entry.sentAt && entry.forwarded) {
        badge.classList.add("ok");
        badge.textContent = "Gesendet ✓";
      } else if (entry.sentAt) {
        badge.classList.add("local");
        badge.textContent = "Lokal gespeichert";
      } else if (entry.note.trim() || entry.tested) {
        badge.classList.add("local");
        badge.textContent = "Lokal gespeichert";
      } else {
        badge.textContent = "Bereit";
      }

      const sendBtn = document.createElement("button");
      sendBtn.type = "button";
      sendBtn.className = "tcl-send-btn";
      sendBtn.textContent = "An Bot senden";
      sendBtn.addEventListener("click", async () => {
        sendBtn.disabled = true;
        badge.className = "tcl-status sending";
        badge.textContent = "Sende …";
        const sentAt = new Date().toISOString();
        entry.note = noteInput.value;
        saveState(state);
        try {
          const response = await fetch(apiUrl("/api/feedback"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              featureId: feat.id,
              featureTitle: feat.title,
              version: feat.version,
              tested: entry.tested,
              note: entry.note.trim(),
              playerName: options.getPlayerName(),
              appVersion: options.getAppVersion(),
              sentAt,
            }),
          });
          const data = (await response.json().catch(() => null)) as { ok?: boolean; forwarded?: boolean } | null;
          if (response.ok && data?.ok) {
            entry.sentAt = sentAt;
            entry.forwarded = Boolean(data.forwarded);
            saveState(state);
            badge.className = data.forwarded ? "tcl-status ok" : "tcl-status local";
            badge.textContent = data.forwarded ? "Gesendet ✓" : "Lokal gespeichert";
          } else {
            badge.className = "tcl-status local";
            badge.textContent = "Lokal gespeichert";
          }
        } catch {
          badge.className = "tcl-status local";
          badge.textContent = "Lokal gespeichert";
        } finally {
          sendBtn.disabled = false;
        }
      });

      foot.append(badge, sendBtn);
      card.append(head, noteInput, foot);
      list.append(card);
    }

    options.container.append(list);
  };

  render();
  return { refresh: render };
}
