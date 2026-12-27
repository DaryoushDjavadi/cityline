/** 0.200 / 0.202: In-game "Test-Checkliste" tab inside #notes with server-synced status & bot feedback webhook. */

import { apiUrl } from "../game/serverUrl.ts";

export interface ChecklistFeature {
  id: string;
  version: string;
  title: string;
  desc: string;
}

export interface ChecklistEntryState {
  tested: boolean;
  submitted?: boolean;
  note: string;
  playerName?: string;
  sentAt?: string;
  forwarded?: boolean;
}

export type ChecklistFilter = "open" | "tested" | "all";

export const CHECKLIST_STORAGE_KEY = "cityline-test-checklist-v1";

export const CHECKLIST_FEATURES: ChecklistFeature[] = [
  {
    id: "ski-resort-snow-cannons-0207",
    version: "0.207",
    title: "Skigebiet: Schneegrenze, Sessellift, Berghütte, Verleih & Schneekanonen",
    desc: "Im Tab „Skigebiet“ Sessellift, Berghütte, Verleih & Schneekanone (Auto/Ein/Aus mit Schnee-Wolke) platzieren; bei Niederschlag fällt auf Gipfeln Schnee und im Tal Regen.",
  },
  {
    id: "snowboard-funpark-tricks-0207",
    version: "0.207",
    title: "Snowboard fahren (1P/3P), Funpark-Grinds/Airs & Multiplayer",
    desc: "Am Sessellift „Snowboard fahren“ starten: bergab carven, über Kicker/Halfpipe springen, auf Rail/Funbox grinden, 360°/Grab/Backflip landen, 1P↔3P & Handy-HUD prüfen.",
  },
  {
    id: "wakeboard-harbor-launch-0206",
    version: "0.206",
    title: "Hafen-Inspector: Wakeboard fahren starten & beenden",
    desc: "Im Hafen-Inspector auf „Wakeboard fahren“ tippen: Zugboot fährt kollisionsfrei auf offenem Wasser, „Beenden“ kehrt sauber zur Stadt zurück.",
  },
  {
    id: "wakeboard-carve-tricks-0206",
    version: "0.206",
    title: "Wakeboard: Carven, V-Wellen-Sprung, Tricks & 1P/3P-Kamera",
    desc: "Links/Rechts über die V-Heckwelle carven, per Leertaste/Button abspringen, 360° Spin / Grab / Backflip landen (Style-Punkte) und zwischen 3P & 1P wechseln.",
  },
  {
    id: "park-rides-tab-fix-0204",
    version: "0.204",
    title: "Park-Baumenü: Achterbahnen/Fahrgeschäfte-Tab",
    desc: "Klick auf Fahrgeschäfte öffnet sofort + Selbst bauen (Achterbahn, Rafting, Pitbike-Strecke), Vorgefertigt & Flatrides ohne Fehler.",
  },
  {
    id: "pitbike-joystick-0204",
    version: "0.204",
    title: "Pitbike Virtueller Joystick (Lenken & Lehnen)",
    desc: "2D-Thumbstick links für Links/Rechts-Lenken & Vor/Zurück-Lehnen (Wheelie mit Balance, Rampen-Preload, Whip links/rechts, Flips selbst zu Ende drehen) auf Handy & PC.",
  },
  {
    id: "family-directory-0204",
    version: "0.204",
    title: "Bewohner- & Familien-Verzeichnis im Stadt-Dock",
    desc: "Button „Familien“ öffnet alle Bewohner nach Familien gruppiert mit Portraits, Stimmungs-Balken, Filter, Suche & „Zum Haus“-Sprung.",
  },
  {
    id: "supermarket-gasstation-0204",
    version: "0.204",
    title: "Supermarkt & Tankstelle mit Preis-Reglern",
    desc: "Beide Gebäude im Baumenü baubar; im Inspector Lebensmittel- bzw. Spritpreis auf Günstig / Normal / Teuer umschaltbar.",
  },
  {
    id: "politics-demands-0204",
    version: "0.204",
    title: "Politische Gesinnungen & Rathaus-Forderungen",
    desc: "Wenig Bildung, teure Grundnahrungsmittel & teurer Sprit verschieben Bewohner nach Rechts und lösen konkrete Rathaus-Forderungen aus.",
  },
  {
    id: "expressive-avatars-0202",
    version: "0.202",
    title: "Ausdrucksstarke Charaktere & Portraits",
    desc: "Mimik (Freundlich/Grinsen/Schmunzeln), Sommersprossen & Bärte, neue Frisuren, Outfits, Accessoires & 3/4-Studio-Portraits.",
  },
  {
    id: "parachute-fp-0202",
    version: "0.202",
    title: "Fallschirm in First-Person (iPhone & PC)",
    desc: "Bunte Kappe oben, Leinen seitlich und beide Hände an den Steuergriffen sofort im Bild — auch auf 375×812.",
  },
  {
    id: "auto-accidents-0201",
    version: "0.201",
    title: "Automatische Unfälle & Einsatzkräfte",
    desc: "Kein Unfall-Button mehr; gelegentliche Unfälle lösen sich selbst auf, Polizei & Einsatzkräfte räumen sichtbar schneller.",
  },
  {
    id: "overlay-longpress-0201",
    version: "0.201",
    title: "Long-Press-Overlay-Menü",
    desc: "Langes Gedrückthalten auf dem Overlay-Button klappt alle Modi als Icon-Auswahl nach oben auf (Handy & PC).",
  },
  {
    id: "mobile-build-preview-0201",
    version: "0.201",
    title: "3D-Bauvorschau auf Handy",
    desc: "Geistervorschau inkl. Feld-Markierung & Ausrichtungs-Pfeil bleibt im Baumodus immer klar sichtbar.",
  },
  {
    id: "parking-no-clip-0201",
    version: "0.201",
    title: "Parkplätze ohne Clipping",
    desc: "Kein Z-Fighting der Asphaltflächen und kein Hineinragen geparkter Autos in Schranke oder Häuschen.",
  },
  {
    id: "flight-hud-parachute-0201",
    version: "0.201",
    title: "Flug-HUD ohne Überlagerungen",
    desc: "Stadt-Topbar und Aufträge überlagern im Flug- oder Fahrzeugmodus keine Flieger-Buttons mehr.",
  },
  {
    id: "coaster-tabs-0201",
    version: "0.201",
    title: "Achterbahn-Tabs „+ Selbst bauen / Vorgefertigt“",
    desc: "Klare Trennung zwischen eigenem Streckenbau (+-Badge) und vorgefertigten Bauplänen; kompakter Streit-Button.",
  },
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

interface ServerStatusItem {
  tested?: boolean;
  submitted?: boolean;
  playerName?: string;
  updatedAt?: string;
}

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
        submitted: Boolean(item.submitted),
        note: typeof item.note === "string" ? item.note.slice(0, 1500) : "",
        playerName: typeof item.playerName === "string" ? item.playerName : undefined,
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
  // 0.202: Default to "open" so submitted/tested items vanish immediately from the active list.
  let filter: ChecklistFilter = "open";
  let copyNotice = "";
  let copyTimer = 0;
  let toastNotice = "";
  let toastTimer = 0;
  let syncInFlight = false;

  const entryOf = (id: string): ChecklistEntryState => {
    if (!state[id]) state[id] = { tested: false, submitted: false, note: "" };
    return state[id]!;
  };

  const isDone = (entry: ChecklistEntryState): boolean => Boolean(entry.tested || entry.submitted);

  const showToast = (msg: string) => {
    toastNotice = msg;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastNotice = "";
      render();
    }, 3200);
  };

  const syncFromServer = async () => {
    if (syncInFlight) return;
    syncInFlight = true;
    try {
      const res = await fetch(apiUrl("/api/feedback/status"), { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as { ok?: boolean; items?: Record<string, ServerStatusItem> } | null;
      if (!data?.ok || !data.items) return;
      let changed = false;
      for (const feat of CHECKLIST_FEATURES) {
        const remote = data.items[feat.id];
        if (!remote) continue;
        const entry = entryOf(feat.id);
        if ((remote.tested || remote.submitted) && (!entry.tested || !entry.submitted)) {
          entry.tested = true;
          entry.submitted = true;
          entry.note = "";
          if (remote.playerName) entry.playerName = remote.playerName;
          if (remote.updatedAt) entry.sentAt = remote.updatedAt;
          changed = true;
        }
      }
      if (changed) {
        saveState(state);
        render();
      }
    } catch {
      /* offline or local static preview */
    } finally {
      syncInFlight = false;
    }
  };

  const render = () => {
    const doneCount = CHECKLIST_FEATURES.filter((f) => isDone(entryOf(f.id))).length;
    const totalCount = CHECKLIST_FEATURES.length;
    const openCount = totalCount - doneCount;
    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

    const visible = CHECKLIST_FEATURES.filter((f) => {
      const done = isDone(entryOf(f.id));
      if (filter === "open") return !done;
      if (filter === "tested") return done;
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
    progressText.innerHTML = `<strong class="tcl-count">${doneCount} / ${totalCount} erledigt</strong><span class="tcl-pct">${pct} %</span>`;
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
      { id: "open", label: `Offen (${openCount})` },
      { id: "tested", label: `Erledigt (${doneCount})` },
      { id: "all", label: `Alle (${totalCount})` },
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
        `# Cityline Test-Checkliste (${options.getAppVersion()}) — ${doneCount}/${totalCount} erledigt`,
        ...CHECKLIST_FEATURES.map((f) => {
          const e = entryOf(f.id);
          const mark = isDone(e) ? "[x]" : "[ ]";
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

    if (toastNotice) {
      const banner = document.createElement("p");
      banner.className = "tcl-banner";
      banner.setAttribute("role", "status");
      banner.textContent = toastNotice;
      options.container.append(banner);
    }

    // Feature cards
    const list = document.createElement("div");
    list.className = "tcl-list";

    if (visible.length === 0) {
      const empty = document.createElement("p");
      empty.className = "tcl-empty";
      empty.textContent = filter === "open" ? "Alle offenen Punkte sind erledigt — stark!" : "Noch keine Einträge in diesem Filter.";
      list.append(empty);
    }

    for (const feat of visible) {
      const entry = entryOf(feat.id);
      const done = isDone(entry);
      const card = document.createElement("article");
      card.className = done ? "tcl-card is-tested" : "tcl-card";
      card.dataset.featureId = feat.id;

      const head = document.createElement("div");
      head.className = "tcl-card-head";

      const checkBtn = document.createElement("button");
      checkBtn.type = "button";
      checkBtn.className = done ? "tcl-check checked" : "tcl-check";
      checkBtn.setAttribute("role", "checkbox");
      checkBtn.setAttribute("aria-checked", String(done));
      checkBtn.setAttribute("aria-label", `${feat.title} als erledigt markieren`);
      checkBtn.innerHTML = done
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>'
        : '<span class="tcl-check-box" aria-hidden="true"></span>';
      checkBtn.addEventListener("click", () => {
        const next = !done;
        entry.tested = next;
        if (!next) entry.submitted = false;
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
      if (entry.submitted || (entry.sentAt && entry.forwarded)) {
        badge.classList.add("ok");
        badge.textContent = entry.playerName ? `Erledigt (${entry.playerName}) ✓` : "Gesendet & erledigt ✓";
      } else if (entry.sentAt) {
        badge.classList.add("local");
        badge.textContent = "Lokal gespeichert";
      } else if (entry.note.trim() || entry.tested) {
        badge.classList.add("local");
        badge.textContent = "Lokal gespeichert";
      } else {
        badge.textContent = "Offen";
      }

      const sendBtn = document.createElement("button");
      sendBtn.type = "button";
      sendBtn.className = "tcl-send-btn";
      sendBtn.textContent = "Abschicken";
      sendBtn.addEventListener("click", async () => {
        sendBtn.disabled = true;
        badge.className = "tcl-status sending";
        badge.textContent = "Sende …";
        const sentAt = new Date().toISOString();
        const trimmedNote = noteInput.value.trim();
        const playerName = options.getPlayerName();
        try {
          const response = await fetch(apiUrl("/api/feedback"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              featureId: feat.id,
              featureTitle: feat.title,
              version: feat.version,
              tested: true,
              submitted: true,
              note: trimmedNote,
              playerName,
              appVersion: options.getAppVersion(),
              sentAt,
            }),
          });
          const data = (await response.json().catch(() => null)) as { ok?: boolean; forwarded?: boolean } | null;
          entry.tested = true;
          entry.submitted = true;
          entry.note = "";
          entry.playerName = playerName || entry.playerName;
          entry.sentAt = sentAt;
          entry.forwarded = Boolean(response.ok && data?.ok && data?.forwarded);
          saveState(state);
          showToast(`„${feat.title}“ abgeschickt & erledigt ✓`);
          render();
          void syncFromServer();
        } catch {
          entry.tested = true;
          entry.submitted = true;
          entry.note = "";
          entry.playerName = playerName || entry.playerName;
          entry.sentAt = sentAt;
          entry.forwarded = false;
          saveState(state);
          showToast(`„${feat.title}“ lokal als erledigt gespeichert`);
          render();
        }
      });

      foot.append(badge, sendBtn);
      card.append(head, noteInput, foot);
      list.append(card);
    }

    options.container.append(list);
  };

  render();
  void syncFromServer();
  return {
    refresh: () => {
      render();
      void syncFromServer();
    },
  };
}
