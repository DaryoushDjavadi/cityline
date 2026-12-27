/**
 * Markup of the zoo windows: enclosure sign, animal tiles, supplies, profile card, animal shop and the
 * overview of all habitats. Pure functions over the zoo state; zooView.ts owns the state and the clicks.
 */
import { BASE_URL } from "../base.ts";
import { toolIcon, uiIcon } from "./icons.ts";
import {
  BUY_ORIGINS,
  DECOR_MAX,
  GENE_RANGE,
  HABITAT_INFO,
  HABITAT_SPACE,
  HAND_FEED_COST,
  ITEM_INFO,
  ITEM_KINDS,
  KEEPER_FEE,
  MAX_ITEMS,
  NAME_MAX,
  ORIGIN_INFO,
  PET_COOLDOWN,
  SHOW,
  SPECIES,
  TURNABLE_ITEMS,
  VET_COOLDOWN,
  VET_COST,
  animalsIn,
  canBreed,
  clashWith,
  familyLabel,
  habitatComfort,
  isAdult,
  priceOf,
  refillCost,
  spaceUsed,
  speciesInfo,
  storyText,
  type Animal,
  type CareAct,
  type CityState,
  type Habitat,
  type ItemKind,
  type OriginId,
  type SpeciesInfo,
  type ZooState,
} from "../../../shared/src/index.ts";

const euro = new Intl.NumberFormat("de-DE");
export const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Real seconds for a number of ticks (2 per second). */
const secs = (ticks: number): string => `${Math.max(1, Math.ceil(ticks / 2))} s`;

const image = (name: string, cls: string): string => `<img class="${cls}" src="${BASE_URL}karten/${name}.webp" alt="" width="160" height="160" decoding="async" draggable="false">`;
const photo = (species: string, cls = ""): string => `<span class="zk-photo ${speciesInfo(species)?.habitat ?? ""} ${cls}">${image(`tier_${species}`, "zk-pic")}</span>`;

const ORIGIN_ICON: Record<OriginId, string> = { circus: "circus", rescue: "rescue", breeder: "medal", wild: "globe", born: "bottle" };

type Level = "good" | "ok" | "bad";
const level = (value: number): Level => (value >= 60 ? "good" : value >= 35 ? "ok" : "bad");

function meter(label: string, value: number, icon = ""): string {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return `<div class="zk-meter ${level(v)}"><span>${icon}${label}</span><i><b style="width:${v}%"></b></i><em>${v}</em></div>`;
}

const average = (list: Animal[], pick: (animal: Animal) => number): number => (list.length ? list.reduce((sum, animal) => sum + pick(animal), 0) / list.length : 0);

function fill(habitat: Habitat, kind: "food" | "water"): number | null {
  const list = habitat.items.filter((item) => item.kind === kind);
  return list.length ? list.reduce((sum, item) => sum + (item.fill ?? 0), 0) / list.length : null;
}

/** A button that solves the problem right where it is reported. */
interface Fix {
  label: string;
  act: string;
  id?: string | number;
}
interface Need {
  text: string;
  tone: "bad" | "warn" | "tip";
  fix?: Fix;
}
const fixButton = (fix: Fix): string => `<button type="button" class="zk-fix" data-act="${fix.act}"${fix.id === undefined ? "" : ` data-id="${fix.id}"`}>${esc(fix.label)}</button>`;

/** Everything wrong in a habitat, worst first. */
export function habitatNeeds(zoo: ZooState, habitat: Habitat): Need[] {
  const animals = animalsIn(zoo, habitat.cell);
  if (!animals.length) return [];
  const out: Need[] = [];
  for (const [kind, empty, low] of [["food", "Hier fehlt ein Futternapf.", "Das Futter ist fast leer."], ["water", "Hier fehlt ein Wassertrog.", "Das Wasser ist fast leer."]] as const) {
    const now = fill(habitat, kind);
    if (now === null) out.push({ text: empty, tone: "bad", fix: { label: "Aufstellen", act: "furnish", id: kind } });
    else if (now < 25) out.push({ text: low, tone: now < 6 ? "bad" : "warn", fix: { label: `Auffüllen · ${refillCost(habitat)} €`, act: "refill" } });
  }
  for (const animal of animals) if (animal.health < 40) out.push({ text: `${animal.name} ist krank.`, tone: "bad", fix: { label: "Ansehen", act: "animal", id: animal.id } });
  const place = habitatComfort(zoo, habitat);
  if (place.crowded) out.push({ text: "Hier ist es zu eng.", tone: "warn" });
  const shy = animals.filter((animal) => animal.trust < 30 && animal.health >= 40);
  if (shy.length) out.push({ text: shy.length === 1 ? `${shy[0]!.name} ist noch scheu.` : `${shy.length} Tiere sind noch scheu.`, tone: "tip", fix: { label: "Streicheln", act: "animal", id: shy[0]!.id } });
  if (!out.length && average(animals, (animal) => animal.happy) < 60) {
    if (!place.shelter) out.push({ text: "Ein Unterstand würde allen guttun.", tone: "tip", fix: { label: "Aufstellen", act: "furnish", id: "shelter" } });
    else if (!place.toy) out.push({ text: "Die Tiere langweilen sich.", tone: "tip", fix: { label: "Spielzeug", act: "furnish", id: "toy" } });
    else if (place.decor < DECOR_MAX) out.push({ text: "Etwas Grün würde das Gehege schöner machen.", tone: "tip", fix: { label: "Einrichten", act: "furnish", id: "plant" } });
  }
  return out;
}

// ---------------------------------------------------------------- sign on top

const chevron = (dir: "left" | "right"): string => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}"/></svg>`;
const CLOSE = `<button type="button" class="zk-key" id="zoo-close" data-act="close" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;

function sign(theme: string, back: Fix | null, title: string, sub: string, step: { act: string; what: string } | null): string {
  return `<header class="zk-sign ${theme}">
    ${back ? `<button type="button" class="zk-back" data-act="${back.act}" aria-label="${esc(back.act === "zoo" ? "Alle Gehege" : back.label)}">${chevron("left")}<b>${esc(back.label)}</b></button>` : ""}
    <div class="zk-name"><h2>${esc(title)}</h2><p>${sub}</p></div>
    ${step ? `<button type="button" class="zk-key" data-act="${step.act}" data-id="-1" aria-label="${step.what} davor">${chevron("left")}</button><button type="button" class="zk-key" data-act="${step.act}" data-id="1" aria-label="${step.what} danach">${chevron("right")}</button>` : ""}
    ${CLOSE}
  </header>`;
}

export function habitatHead(zoo: ZooState, habitat: Habitat, tab: string, building: boolean): string {
  const info = HABITAT_INFO[habitat.type];
  const used = spaceUsed(zoo, habitat.cell);
  const count = animalsIn(zoo, habitat.cell).length;
  if (building) return sign(habitat.type, { label: "Fertig", act: "build-done" }, "Einrichten", `${esc(info.name)} · ${habitat.items.length} von ${MAX_ITEMS} Teilen`, null);
  const pips = Array.from({ length: Math.max(HABITAT_SPACE, used) }, (_, i) => `<i class="${i >= HABITAT_SPACE ? "over" : i < used ? "on" : ""}"></i>`).join("");
  const tabs: [string, string, string][] = [
    ["animals", "Tiere", uiIcon("paw", 20)],
    ["care", "Versorgung", uiIcon("food", 20)],
    ["build", "Einrichten", uiIcon("hammer", 20)],
  ];
  return `${sign(habitat.type, { label: "Alle", act: "zoo" }, info.name, `<span class="zk-count">${count} ${count === 1 ? "Tier" : "Tiere"}</span><span class="zk-pips" title="Platz ${used} von ${HABITAT_SPACE}">${pips}</span>`, zoo.habitats.length > 1 ? { act: "step-habitat", what: "Gehege" } : null)}
    <nav class="zk-tabs" role="tablist" aria-label="Gehege">${tabs.map(([id, label, icon]) => `<button type="button" role="tab" class="${id === tab ? "on" : ""}" aria-selected="${id === tab}" data-act="ztab" data-tab="${id}"${id === "build" ? ' id="zoo-build"' : ""}>${icon}<b>${label}</b></button>`).join("")}</nav>`;
}

export function animalHead(zoo: ZooState, habitat: Habitat, animal: Animal): string {
  const info = HABITAT_INFO[habitat.type];
  return sign(habitat.type, { label: "Zurück", act: "list" }, animal.name, esc(info.name), animalsIn(zoo, habitat.cell).length > 1 ? { act: "step-animal", what: "Tier" } : null);
}

// ---------------------------------------------------------------- habitat: animals

const badges = (animal: Animal, tick: number): string => [
  animal.health < 40 ? `<i class="zk-tag bad">krank</i>` : "",
  animal.pregnantUntil ? `<i class="zk-tag good">trächtig</i>` : "",
  !isAdult(animal, tick) ? `<i class="zk-tag young">Jungtier</i>` : "",
  animal.trust < 30 ? `<i class="zk-tag">scheu</i>` : "",
].join("");

export function animalsTab(city: CityState, zoo: ZooState, habitat: Habitat): string {
  const animals = animalsIn(zoo, habitat.cell);
  const free = HABITAT_SPACE - spaceUsed(zoo, habitat.cell);
  const add = `<button type="button" class="zk-add ${animals.length ? "" : "first"}" data-act="shop" id="zoo-open-shop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><b>${animals.length ? "Aufnehmen" : "Erstes Tier aufnehmen"}</b><small>${free > 0 ? `${free} ${free === 1 ? "Platz" : "Plätze"} frei` : "voll"}</small></button>`;
  if (!animals.length) {
    const kinds = SPECIES.filter((entry) => entry.habitat === habitat.type).slice(0, 4);
    return `<div class="zk-empty"><div class="zk-row-photos">${kinds.map((entry) => photo(entry.id)).join("")}</div><p>Hier wohnt noch niemand. Tiere aus schlechter Haltung kosten wenig, brauchen aber Pflege.</p>${add}</div>`;
  }
  const needs = habitatNeeds(zoo, habitat);
  const list = needs.length
    ? `<ul class="zk-needs">${needs.slice(0, 3).map((need) => `<li class="${need.tone}"><span>${esc(need.text)}</span>${need.fix ? fixButton(need.fix) : ""}</li>`).join("")}</ul>`
    : `<p class="zk-fine">${uiIcon("care", 20)}Allen geht es gut${habitat.keeper ? ", der Pfleger kümmert sich" : ""}.</p>`;
  const tile = (animal: Animal) => {
    const happy = Math.round(animal.happy);
    return `<button type="button" class="zk-tile" data-act="animal" data-id="${animal.id}">${photo(animal.species)}<span class="zk-badges">${badges(animal, city.tick)}</span><b>${esc(animal.name)}</b><small>${esc(speciesInfo(animal.species)?.name ?? "")} ${animal.sex === "w" ? "♀" : "♂"}</small><span class="zk-joy ${level(happy)}" title="Glück ${happy}"><i style="width:${happy}%"></i></span></button>`;
  };
  return `${list}<div class="zk-tiles">${animals.map(tile).join("")}${add}</div>`;
}

// ---------------------------------------------------------------- habitat: supplies

export function careTab(city: CityState, zoo: ZooState, habitat: Habitat): string {
  const animals = animalsIn(zoo, habitat.cell);
  const cost = refillCost(habitat);
  const bowl = (kind: "food" | "water", label: string, missing: string) => {
    const now = fill(habitat, kind);
    return `<div class="zk-supply">${image(`moebel_${kind}`, "zk-thing")}<div>${now === null ? `<b>${label}</b><small>${missing}</small>` : meter(label, now)}</div>${now === null ? fixButton({ label: "Aufstellen", act: "furnish", id: kind }) : ""}</div>`;
  };
  const place = habitatComfort(zoo, habitat);
  const wish = (ok: boolean, title: string, text: string, kind: ItemKind) => `<li class="${ok ? "ok" : ""}">${image(`moebel_${kind}`, "zk-thing")}<span><b>${title}</b><small>${text}</small></span>${ok ? `<em aria-label="vorhanden"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.4"/></svg></em>` : fixButton({ label: "Aufstellen", act: "furnish", id: kind })}</li>`;
  return `
    <section class="zk-block">${bowl("food", "Futter", "Ohne Napf werden die Tiere krank.")}${bowl("water", "Wasser", "Ohne Trog werden die Tiere krank.")}
      <button type="button" class="zk-main" data-act="refill" ${cost === 0 || city.funds < cost ? "disabled" : ""}>${cost === 0 ? "Alles voll" : `Auffüllen · ${cost} €`}</button>
    </section>
    <section class="zk-block zk-lines">
      <button type="button" class="zk-line" role="switch" aria-checked="${habitat.keeper}" data-act="keeper">${uiIcon("care", 26)}<span><b>Tierpfleger</b><small>Füllt Futter und Wasser von allein auf. Lohn ${KEEPER_FEE}\u00a0€ alle 2\u00a0s.</small></span><i class="zk-switch ${habitat.keeper ? "on" : ""}"></i></button>
      ${showLine(city, habitat, animals.length)}
    </section>
    <h3 class="zk-h">Das macht die Tiere glücklich</h3>
    <ul class="zk-wishes">
      ${wish(place.shelter, "Unterstand", "Schatten und ein Rückzugsort", "shelter")}
      ${wish(place.toy, "Spielzeug", "Damit niemand sich langweilt", "toy")}
      ${wish(place.decor >= DECOR_MAX, "Natur", `${place.decor} von ${DECOR_MAX}: Pflanzen, Felsen, Bäume, Teich oder Heu`, "plant")}
    </ul>`;
}

/** Schaufütterung: a keeper show (fills the bowls, guests gather, the animals cheer up). */
function showLine(city: CityState, habitat: Habitat, animals: number): string {
  const running = typeof habitat.show === "number" && habitat.show > city.tick;
  const wait = !running && typeof habitat.showAt === "number" ? habitat.showAt + SHOW.cooldown - city.tick : 0;
  const poor = city.funds < SHOW.cost;
  const state = running ? `läuft noch ${secs(habitat.show! - city.tick)}` : wait > 0 ? `in ${secs(wait)}` : `${SHOW.cost} €`;
  const text = animals === 0 ? "Dafür braucht es erst Tiere." : "Lockt Gäste an. Tiere und Gäste freuen sich.";
  return `<button type="button" class="zk-line" data-act="show" ${running || wait > 0 || animals === 0 || poor ? "disabled" : ""}>${toolIcon("show", 26)}<span><b>Schaufütterung</b><small>${text}</small></span><strong>${state}</strong></button>`;
}

// ---------------------------------------------------------------- habitat: furniture

export function buildTab(city: CityState, habitat: Habitat, tool: ItemKind | "remove" | null): string {
  const full = habitat.items.length >= MAX_ITEMS;
  const palette = ITEM_KINDS.map((kind) => {
    const info = ITEM_INFO[kind];
    return `<button type="button" class="zb-item${tool === kind ? " on" : ""}${city.funds < info.cost || full ? " poor" : ""}" data-act="tool" data-id="${kind}" title="${esc(info.blurb)}" aria-pressed="${tool === kind}">${image(`moebel_${kind}`, "zk-thing")}<b>${esc(info.name)}</b><small>${info.cost} €</small></button>`;
  }).join("");
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const turnable = tool !== null && tool !== "remove" && TURNABLE_ITEMS.includes(tool);
  const hint = tool === "remove"
    ? "Tippe im Gehege an, was weg soll."
    : full
      ? "Mehr passt nicht hinein. Entferne zuerst etwas."
      : tool
        ? `${esc(ITEM_INFO[tool].blurb)} ${coarse ? "Tippe" : "Klicke"} auf ein freies Feld.`
        : "Wähle etwas aus und setze es ins Gehege.";
  return `
    <div class="zb-palette" role="toolbar" aria-label="Einrichtung">${palette}</div>
    <p class="zb-hint" id="zb-hint">${hint}</p>
    <div class="zk-pair">
      <button type="button" class="zk-second" data-act="turn" id="zb-turn" ${turnable ? "" : "disabled"}>Drehen${coarse ? "" : " (R)"}</button>
      <button type="button" class="zk-second ${tool === "remove" ? "on" : ""}" data-act="tool" data-id="remove" id="zb-remove" aria-pressed="${tool === "remove"}">Entfernen</button>
    </div>`;
}

// ---------------------------------------------------------------- one animal

const CARE: { act: CareAct; label: string; icon: string; cost: number }[] = [
  { act: "pet", label: "Streicheln", icon: "hand", cost: 0 },
  { act: "play", label: "Spielen", icon: "toy", cost: 0 },
  { act: "feed", label: "Füttern", icon: "carrot", cost: HAND_FEED_COST },
  { act: "vet", label: "Tierarzt", icon: "steth", cost: VET_COST },
];

/** What the animal misses most, in one sentence. */
function mood(zoo: ZooState, habitat: Habitat, animal: Animal): Need {
  if (!habitat.fed) return { text: "Ich habe Hunger!", tone: "bad", fix: fill(habitat, "food") === null ? { label: "Napf", act: "furnish", id: "food" } : { label: "Auffüllen", act: "refill" } };
  if (!habitat.watered) return { text: "Ich habe Durst!", tone: "bad", fix: fill(habitat, "water") === null ? { label: "Trog", act: "furnish", id: "water" } : { label: "Auffüllen", act: "refill" } };
  if (animal.health < 40) return { text: "Mir geht es nicht gut. Holst du den Tierarzt?", tone: "bad" };
  if (animal.trust < 30) return { text: "Ich kenne dich noch nicht. Mit Streicheln gewöhne ich mich an dich.", tone: "warn" };
  const place = habitatComfort(zoo, habitat);
  if (place.crowded) return { text: "Hier ist es mir zu eng.", tone: "warn" };
  if (!place.shelter) return { text: "Ein Unterstand wäre schön.", tone: "tip", fix: { label: "Aufstellen", act: "furnish", id: "shelter" } };
  if (!place.toy) return { text: "Mir ist langweilig. Gibt es Spielzeug?", tone: "tip", fix: { label: "Aufstellen", act: "furnish", id: "toy" } };
  if (place.decor < DECOR_MAX) return { text: "Ein paar Pflanzen oder Felsen wären toll.", tone: "tip", fix: { label: "Einrichten", act: "furnish", id: "plant" } };
  return { text: animal.happy >= 70 ? "Hier ist es wunderbar!" : "Es wird jeden Tag schöner hier.", tone: "tip" };
}

function geneWord(key: string, value: number): string {
  if (key === "hue") return value < -0.33 ? "kühl & hell" : value > 0.33 ? "warm & kräftig" : "klassisch";
  if (key === "size") return value < 0.93 ? "zierlich" : value > 1.07 ? "groß" : "mittel";
  if (key === "pattern") return value < 0.33 ? "zart" : value > 0.66 ? "kräftig" : "deutlich";
  if (key === "robust") return value < 0.33 ? "empfindlich" : value > 0.66 ? "robust" : "normal";
  return value < 0.33 ? "scheu" : value > 0.66 ? "verspielt" : "ausgeglichen";
}
const GENE_LABEL: Record<string, string> = { hue: "Fellton", size: "Größe", pattern: "Muster", robust: "Robustheit", temper: "Temperament" };

export type AnimalPage = "story" | "genes" | "family";

export function animalCard(city: CityState, zoo: ZooState, habitat: Habitat, animal: Animal, page: AnimalPage, state: { renaming: boolean; release: boolean }): string {
  const sp = speciesInfo(animal.species);
  const petWait = animal.petAt !== undefined ? animal.petAt + PET_COOLDOWN - city.tick : 0;
  const vetWait = animal.vetAt !== undefined ? animal.vetAt + VET_COOLDOWN - city.tick : 0;
  const hasToy = habitat.items.some((item) => item.kind === "toy");
  const care = CARE.map(({ act, label, icon, cost }) => {
    const wait = act === "vet" ? vetWait : petWait;
    const note = act === "play" && !hasToy ? "kein Ball" : wait > 0 ? secs(wait) : cost ? `${cost} €` : "gratis";
    return `<button type="button" data-act="care" data-care="${act}" ${wait > 0 || (act === "play" && !hasToy) || city.funds < cost ? "disabled" : ""}>${uiIcon(icon, 28)}<b>${label}</b><small>${note}</small></button>`;
  }).join("");
  const says = mood(zoo, habitat, animal);
  const pages: [AnimalPage, string][] = [["story", "Geschichte"], ["genes", "Eigenschaften"], ["family", "Familie"]];
  const pregnant = animal.pregnantUntil ? `<i class="zk-tag good">trächtig, noch ${secs(animal.pregnantUntil - city.tick)}</i>` : "";
  return `
    <article class="zk-card" data-animal="${animal.id}">
      <div class="zk-id">${photo(animal.species, "big")}
        <div>
          ${state.renaming
            ? `<div class="zk-rename"><input id="zoo-name" maxlength="${NAME_MAX + 4}" value="${esc(animal.name)}" aria-label="Neuer Name" autocomplete="off"><button type="button" class="zk-fix" data-act="rename">Speichern</button></div><p class="zoo-name-error" id="zoo-name-error" hidden></p>`
            : `<button type="button" class="zk-title" data-act="rename-open" title="Umbenennen"><b id="zoo-animal-name">${esc(animal.name)}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5l3 3L8 19z"/></svg></button>`}
          <p>${esc(sp?.name ?? animal.species)} · ${animal.sex === "w" ? "Weibchen" : "Männchen"}</p>
          <p class="zk-tags">${!isAdult(animal, city.tick) ? `<i class="zk-tag young">Jungtier</i>` : ""}${pregnant}${animal.nursed ? `<i class="zk-tag good">aufgepäppelt</i>` : ""}<i class="zk-tag">${animal.gen > 0 ? `${animal.gen}. Generation` : "Gründertier"}</i></p>
        </div>
      </div>
      <div class="zk-says ${says.tone}"><span>${esc(says.text)}</span>${says.fix ? fixButton(says.fix) : ""}</div>
      <div class="zk-meters">${meter("Gesundheit", animal.health)}${meter("Glück", animal.happy)}${meter("Vertrauen", animal.trust)}</div>
      <div class="zk-care">${care}</div>
      <nav class="zk-pages" role="tablist" aria-label="Über ${esc(animal.name)}">${pages.map(([id, label]) => `<button type="button" role="tab" class="${id === page ? "on" : ""}" aria-selected="${id === page}" data-act="page" data-id="${id}">${label}</button>`).join("")}</nav>
      <div class="zk-page">${page === "story" ? storyPage(animal, state.release) : page === "genes" ? genesPage(zoo, animal) : familyPage(city, zoo, animal)}</div>
    </article>`;
}

function storyPage(animal: Animal, release: boolean): string {
  return `<p class="zk-story"><b>${uiIcon(ORIGIN_ICON[animal.origin], 20)} ${esc(ORIGIN_INFO[animal.origin].name)}</b>${esc(storyText(animal))}</p>
    <button type="button" class="zk-second ${release ? "danger" : ""}" data-act="release">${release ? `${esc(animal.name)} wirklich abgeben?` : "An ein Schutzprojekt abgeben"}</button>`;
}

function genesPage(zoo: ZooState, animal: Animal): string {
  const parents = [animal.father, animal.mother].map((id) => zoo.animals.find((entry) => entry.id === id)).filter((entry): entry is Animal => entry !== undefined);
  return `<div class="zk-genes">${(Object.keys(GENE_RANGE) as (keyof typeof GENE_RANGE)[]).map((key) => {
    const [min, max] = GENE_RANGE[key];
    const at = (value: number) => `${(((value - min) / (max - min)) * 100).toFixed(1)}%`;
    return `<div><span>${GENE_LABEL[key]}</span><i>${parents.map((parent) => `<u style="left:${at(parent.genes[key])}" title="${esc(parent.name)}"></u>`).join("")}<b style="left:${at(animal.genes[key])}"></b></i><em>${geneWord(key, animal.genes[key])}</em></div>`;
  }).join("")}</div>${parents.length ? `<p class="zk-note">Die kleinen Punkte zeigen die Eltern.</p>` : ""}`;
}

function familyPage(city: CityState, zoo: ZooState, animal: Animal): string {
  const byId = (id?: number) => (id === undefined ? undefined : zoo.animals.find((entry) => entry.id === id));
  const father = byId(animal.father);
  const mother = byId(animal.mother);
  const names = (animal.family ?? "").split("-&-");
  const node = (entry: Animal | undefined, name: string | undefined, role: string) => entry
    ? `<button type="button" class="zk-kin" data-act="animal" data-id="${entry.id}">${photo(entry.species)}<small>${role}</small><b>${esc(entry.name)}</b></button>`
    : `<span class="zk-kin gone"><span class="zk-photo"></span><small>${role}</small><b>${esc(name || "unbekannt")}</b></span>`;
  const grand = [father, mother].flatMap((parent) => (parent && (parent.father !== undefined || parent.mother !== undefined)
    ? [node(byId(parent.father), parent.family?.split("-&-")[0], "Opa"), node(byId(parent.mother), parent.family?.split("-&-")[1], "Oma")]
    : []));
  const children = zoo.animals.filter((entry) => entry.mother === animal.id || entry.father === animal.id);
  const label = familyLabel(animal);
  const row = (title: string, list: string[]) => (list.length ? `<h4>${title}</h4><div class="zk-kins">${list.join("")}</div>` : "");
  return `${label ? `<p class="zk-story"><b>${esc(label)}</b></p>` : ""}
    <p class="zk-note">${youngText(city, zoo, animal)}</p>
    ${row("Großeltern", grand)}
    ${animal.family || father || mother ? row("Eltern", [node(father, names[0], "Vater"), node(mother, names[1], "Mutter")]) : ""}
    ${row("Kinder", children.map((child) => node(child, undefined, isAdult(child, city.tick) ? "Kind" : "Jungtier")))}`;
}

/** Can this animal have young, and if not, what is missing? */
function youngText(city: CityState, zoo: ZooState, animal: Animal): string {
  if (animal.pregnantUntil) return "Bald gibt es Nachwuchs!";
  if (!isAdult(animal, city.tick)) return "Noch zu jung für eigenen Nachwuchs.";
  const partners = animalsIn(zoo, animal.cell).filter((entry) => entry.species === animal.species && entry.sex !== animal.sex && isAdult(entry, city.tick));
  if (!partners.length) return `Für Nachwuchs fehlt ${animal.sex === "w" ? "ein Männchen" : "ein Weibchen"} im selben Gehege.`;
  const ready = partners.find((entry) => (animal.sex === "w" ? canBreed(city, zoo, animal, entry) : canBreed(city, zoo, entry, animal)));
  if (ready) return `${esc(ready.name)} passt gut dazu. Mit etwas Glück gibt es Nachwuchs.`;
  if (spaceUsed(zoo, animal.cell) + (speciesInfo(animal.species)?.space ?? 1) > HABITAT_SPACE) return "Für Nachwuchs fehlt Platz im Gehege.";
  return "Für Nachwuchs müssen beide gesund, glücklich und zutraulich sein.";
}

// ---------------------------------------------------------------- shop

export function shopMarkup(city: CityState, zoo: ZooState, habitat: Habitat, chosen: SpeciesInfo, origin: Exclude<OriginId, "born">): string {
  const free = HABITAT_SPACE - spaceUsed(zoo, habitat.cell);
  const clash = (entry: SpeciesInfo) => clashWith(zoo, habitat.cell, entry.id);
  const owned = new Set(zoo.animals.map((animal) => animal.species));
  const card = (entry: SpeciesInfo) => {
    const no = clash(entry) !== null || entry.space > free;
    return `<button type="button" class="zk-kind ${entry.id === chosen.id ? "on" : ""} ${no ? "no" : ""}" data-act="species" data-id="${entry.id}" aria-pressed="${entry.id === chosen.id}">${photo(entry.id)}${owned.has(entry.id) ? "" : `<i class="zk-tag young">neu</i>`}<b>${esc(entry.name)}</b><small>ab ${euro.format(priceOf(entry, "rescue"))} €</small></button>`;
  };
  const enemy = clash(chosen);
  const price = priceOf(chosen, origin);
  const stars = Math.max(1, Math.min(5, Math.round(chosen.appeal * 2.4)));
  const origins = BUY_ORIGINS.map((id) => {
    const info = ORIGIN_INFO[id];
    return `<button type="button" class="zk-origin ${id === origin ? "on" : ""}" data-act="origin" data-id="${id}" aria-pressed="${id === origin}">${uiIcon(ORIGIN_ICON[id], 28)}<span><b>${esc(info.name)}</b><small>${esc(info.blurb)}</small></span><strong>${euro.format(priceOf(chosen, id))} €</strong>${id === origin ? `<div>${meter("Gesundheit", info.health)}${meter("Vertrauen", info.trust)}</div>` : ""}</button>`;
  }).join("");
  const blocked = enemy
    ? `${esc(chosen.predator ? chosen.plural : enemy.plural)} sind Raubtiere und leben nur unter sich. Bau dafür ein eigenes Gehege.`
    : chosen.space > free
      ? `Braucht ${chosen.space} ${chosen.space === 1 ? "Platz" : "Plätze"}, frei ${free === 1 ? "ist" : "sind"} noch ${free}.`
      : city.funds < price ? "Dafür reicht das Geld nicht." : "";
  return `
    <div class="shop-card">
      <header class="zk-sign ${habitat.type}"><div class="zk-name"><h2>Tier aufnehmen</h2><p>${esc(HABITAT_INFO[habitat.type].name)} · ${free} von ${HABITAT_SPACE} Plätzen frei</p></div><button type="button" class="zk-key shop-x" data-act="shop-close" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
      <div class="zk-shop">
        <div class="zk-kinds">${SPECIES.filter((entry) => entry.habitat === habitat.type).map(card).join("")}</div>
        <div class="zk-detail">
          <div class="zk-id">${photo(chosen.id, "big")}<div><b class="zk-big">${esc(chosen.name)}</b><p class="zk-facts"><span>Platz <b>${chosen.space}</b></span><span title="So gern sehen Besucher dieses Tier">Beliebt <b class="zk-stars" aria-label="${stars} von 5">${"★".repeat(stars)}<i>${"★".repeat(5 - stars)}</i></b></span></p>${chosen.predator ? `<p class="zk-tags"><i class="zk-tag bad">Raubtier, lebt nur unter sich</i></p>` : ""}</div></div>
          <h3 class="zk-h">Woher soll das Tier kommen?</h3>
          <div class="zk-origins">${origins}</div>
        </div>
      </div>
      <div class="zk-foot">${blocked ? `<p>${blocked}</p>` : ""}<button type="button" class="zk-main" data-act="buy" id="shop-buy" ${blocked ? "disabled" : ""}>Aufnehmen · ${euro.format(price)} €</button></div>
    </div>`;
}

// ---------------------------------------------------------------- the whole zoo

export function zooHead(zoo: ZooState): string {
  const animals = zoo.animals.filter((animal) => animal.cell >= 0).length;
  return sign("zoo", null, "Mein Zoo", `${zoo.habitats.length} Gehege · ${animals} ${animals === 1 ? "Tier" : "Tiere"}`, null);
}

export function zooOverview(city: CityState, zoo: ZooState): string {
  const rows = zoo.habitats.map((habitat) => ({ habitat, animals: animalsIn(zoo, habitat.cell), needs: habitatNeeds(zoo, habitat) }));
  const rank = { bad: 0, warn: 1, tip: 2 };
  rows.sort((a, b) => (a.needs[0] ? rank[a.needs[0].tone] : 3) - (b.needs[0] ? rank[b.needs[0].tone] : 3) || b.animals.length - a.animals.length);
  const low = zoo.habitats.filter((habitat) => refillCost(habitat) > 0 && Math.min(fill(habitat, "food") ?? 100, fill(habitat, "water") ?? 100) < 50);
  const cost = low.reduce((sum, habitat) => sum + refillCost(habitat), 0);
  const alone = zoo.habitats.filter((habitat) => !habitat.keeper && animalsIn(zoo, habitat.cell).length > 0).length;
  const homeless = zoo.animals.filter((animal) => animal.cell < 0);
  const row = ({ habitat, animals, needs }: (typeof rows)[number]) => {
    const need = needs[0];
    const kinds = [...new Set(animals.map((animal) => animal.species))].slice(0, 3);
    return `<button type="button" class="zk-home" data-act="habitat" data-id="${habitat.cell}"><span class="zk-photo ${habitat.type}">${image(kinds[0] ? `tier_${kinds[0]}` : `pk_${habitat.type}`, "zk-pic")}</span><span><b>${esc(HABITAT_INFO[habitat.type].name)}</b><small>${animals.length ? kinds.map((id) => esc(speciesInfo(id)?.plural ?? id)).join(", ") : "leer"} · Platz ${spaceUsed(zoo, habitat.cell)}/${HABITAT_SPACE}</small><em class="${need?.tone ?? (animals.length ? "good" : "tip")}">${need ? esc(need.text) : animals.length ? "Allen geht es gut" : "Wartet auf Bewohner"}</em></span>${chevron("right")}</button>`;
  };
  const owned = new Map<string, number>();
  for (const animal of zoo.animals) if (animal.cell >= 0) owned.set(animal.species, (owned.get(animal.species) ?? 0) + 1);
  const album = SPECIES.map((entry) => {
    const count = owned.get(entry.id) ?? 0;
    const inner = `${photo(entry.id)}<small>${esc(entry.name)}</small>`;
    return count
      ? `<button type="button" class="zk-stamp" data-act="find" data-id="${entry.id}">${inner}<i>${count}</i></button>`
      : `<span class="zk-stamp none" title="Braucht: ${esc(HABITAT_INFO[entry.habitat].name)}">${inner}</span>`;
  }).join("");
  return `
    ${homeless.length ? `<ul class="zk-needs"><li class="warn"><span>${homeless.length === 1 ? `${esc(homeless[0]!.name)} wartet` : `${homeless.length} Tiere warten`} auf ein passendes Gehege.</span></li></ul>` : ""}
    ${cost || alone ? `<div class="zk-pair">${cost ? `<button type="button" class="zk-main" data-act="refill-all" ${city.funds < cost ? "disabled" : ""}>Näpfe füllen · ${euro.format(cost)} €</button>` : ""}${alone ? `<button type="button" class="zk-second" data-act="keeper-all">Pfleger für alle</button>` : ""}</div>` : ""}
    ${rows.length ? `<div class="zk-homes">${rows.map(row).join("")}</div>` : `<div class="zk-empty"><p>Noch kein Gehege. Du findest sie unten in der Bauleiste.</p></div>`}
    <h3 class="zk-h">Tieralbum · ${owned.size} von ${SPECIES.length} Arten</h3>
    <div class="zk-album">${album}</div>`;
}

