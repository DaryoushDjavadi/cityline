/**
 * City feedback board: what residents say, derived from the real city state
 * (power, water, food, traffic, services, mood). Deterministic — same CityState
 * gives the same board on every client (coop) and after a reload.
 */
import { SERVICES } from "./catalog.ts";
import { isLine, isRoad, isWater } from "./city.ts";
import { isRail } from "./monorail.ts";
import {
  type FbCategory,
  type FbComment,
  type FbDetail,
  type FbPick,
  type FbReport,
  type FbTarget,
  type FbTopic,
} from "./feedback.ts";
import { cellCoords, cellIndex, inBounds } from "./grid.ts";
import { cityMetrics } from "./progress.ts";
import { computeStats } from "./sim.ts";
import { ServiceKind, Zone, type CityState } from "./types.ts";
import type { PoliceIncidentStatus } from "./police.ts";

const FIRST = ["Mara", "Jonas", "Lea", "Emil", "Nora", "Theo", "Mila", "Anton", "Frieda", "Luis", "Ida", "Mats", "Greta", "Paul", "Hanna", "Oskar", "Clara", "Finn", "Lotte", "Max"];
const LAST = "ABCDEFGHJKLMNPRSTWZ";

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

function residentName(seed: string, taken: Set<string>): string {
  let h = hash(seed);
  for (let step = 0; step < 40; step += 1) {
    const name = `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}.`;
    if (!taken.has(name)) {
      taken.add(name);
      return name;
    }
    h = Math.imul(h, 1664525) + 1013904223;
  }
  return `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}.`;
}

interface Finding {
  topic: string;
  title: string;
  subject: string;
  category: FbCategory;
  icon: string;
  people: number;
  target: FbTarget | null;
  say: string[];
  facts?: string[];
}

function findService(city: CityState, kind: number): number | null {
  for (let index = 0; index < city.services.length; index += 1) {
    if (city.services[index] === kind) return index;
  }
  return null;
}

function countService(city: CityState, kind: number): number {
  let n = 0;
  for (let index = 0; index < city.services.length; index += 1) if (city.services[index] === kind) n += 1;
  return n;
}

function serviceTarget(city: CityState, kind: number): FbTarget | null {
  const cell = findService(city, kind);
  if (cell === null) return null;
  const name = SERVICES[kind as keyof typeof SERVICES]?.name ?? "Gebäude";
  return { kind: "spot", tile: cell, label: name };
}

function roadTarget(city: CityState): FbTarget | null {
  let best = -1;
  let bestScore = -1;
  for (let index = 0; index < city.roads.length; index += 1) {
    if (!isRoad(city, index)) continue;
    const { x, y } = cellCoords(city, index);
    const score = Math.abs(x - city.width / 2) + Math.abs(y - city.height / 2);
    // Prefer a central road.
    const prefer = 1000 - score;
    if (prefer > bestScore) {
      bestScore = prefer;
      best = index;
    }
  }
  return best >= 0 ? { kind: "spot", tile: best, label: "Hauptstraße" } : null;
}

function homeTarget(city: CityState): FbTarget | null {
  for (let index = 0; index < city.levels.length; index += 1) {
    if (city.zones[index] === Zone.Residential && city.levels[index] > 0) {
      return { kind: "spot", tile: index, label: "Wohnviertel" };
    }
  }
  return null;
}

/** Where the wooden notice board stands in the city, or null if nowhere fits yet. */
export function cityNoticeSpot(city: CityState): { cell: number; yaw: number } | null {
  const anchors = [ServiceKind.CityHall, ServiceKind.Park, ServiceKind.School, ServiceKind.Wheel];
  for (const kind of anchors) {
    const hall = findService(city, kind);
    if (hall === null) continue;
    const spot = neighborSpot(city, hall);
    if (spot) return spot;
  }
  // 0.139: no anchor building yet (new city): stand beside the road, facing it — never on it.
  const road = roadTarget(city);
  if (!road) return null;
  const { x: rx, y: ry } = cellCoords(city, road.tile);
  const roads: { cell: number; d: number }[] = [];
  for (let cell = 0; cell < city.width * city.height; cell += 1) {
    if (!isRoad(city, cell)) continue;
    const { x, y } = cellCoords(city, cell);
    roads.push({ cell, d: Math.abs(x - rx) + Math.abs(y - ry) });
  }
  roads.sort((a, b) => a.d - b.d || a.cell - b.cell);
  for (const entry of roads) {
    const spot = neighborSpot(city, entry.cell);
    if (spot) return spot;
  }
  return null;
}

/** A cell the board may stand on: dry, empty and not part of any road, line or rail. */
function boardFree(city: CityState, cell: number): boolean {
  if (isWater(city, cell) || isRoad(city, cell) || isLine(city, cell) || isRail(city, cell)) return false;
  if (city.services[cell] !== ServiceKind.None) return false;
  if (city.levels[cell] > 0) return false;
  return city.zones[cell] === Zone.None || city.zones[cell] === Zone.Farm;
}

function neighborSpot(city: CityState, around: number): { cell: number; yaw: number } | null {
  const { x, y } = cellCoords(city, around);
  const dirs: [number, number, number][] = [
    [0, 1, Math.PI],
    [1, 0, Math.PI / 2],
    [0, -1, 0],
    [-1, 0, -Math.PI / 2],
  ];
  for (const [dx, dy, yaw] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (!inBounds(city, nx, ny)) continue;
    const cell = cellIndex(city, nx, ny);
    if (!boardFree(city, cell)) continue;
    return { cell, yaw };
  }
  return null;
}

/** Resident feedback for a city. Empty when nobody lives there yet. */
export function cityFeedback(city: CityState, policeStatus?: PoliceIncidentStatus): FbReport {
  const metrics = cityMetrics(city);
  const stats = computeStats(city);
  const population = stats.population;
  const empty: FbReport = { visitors: population, comments: [], topics: [], counts: { lob: 0, beschwerde: 0, wunsch: 0 } };
  if (population <= 0) return empty;

  const found: Finding[] = [];
  const people = (share: number) => Math.max(1, Math.min(population, Math.round(population * share)));
  const add = (f: Finding) => found.push(f);
  const traffic = stats.traffic;
  const jobs = stats.jobs;
  const mood = metrics.mood;
  const gate = roadTarget(city) ?? homeTarget(city);

  if (policeStatus?.noStation) {
    add({
      topic: "police_shortage",
      title: "Polizei",
      subject: "missing",
      category: "beschwerde",
      icon: "sad",
      people: people(0.18),
      target: gate,
      say: [
        "Keine Polizeiwache in der Stadt: Vorfall wartet auf Hilfe – Polizeiwache bauen!",
        "Unfall und Streit ohne Streife – wir brauchen dringend eine Polizeiwache.",
      ],
    });
  } else if (policeStatus?.overloaded) {
    add({
      topic: "police_shortage",
      title: "Polizei",
      subject: "overloaded",
      category: "beschwerde",
      icon: "sad",
      people: people(0.16),
      target: serviceTarget(city, ServiceKind.Police) ?? gate,
      say: [
        "Zu wenig Polizei: Einsatz wartet auf freie Streife – weitere Polizeiwache bauen.",
        "Alle Polizeistreifen sind gebunden – eine weitere Wache würde die Stadt entlasten.",
      ],
    });
  }

    if (stats.powerCapacity === 0) {
    add({
      topic: "power",
      title: "Strom",
      subject: "",
      category: "beschwerde",
      icon: "sad",
      people: people(0.28),
      target: gate,
      say: ["Wir lesen abends bei Kerzenlicht. Bitte ein Kraftwerk!", "Ohne Strom bleibt der Kühlschrank tot.", "Die Stadt braucht endlich Strom."],
    });
  } else if (stats.powerUsed > stats.powerCapacity) {
    add({
      topic: "power",
      title: "Strom",
      subject: "short",
      category: "beschwerde",
      icon: "sad",
      people: people(0.22),
      target: serviceTarget(city, ServiceKind.Power) ?? gate,
      say: ["Schon wieder Stromausfall – und ich wollte gerade kochen.", "Das Netz knackt. Mehr Kraftwerke bitte!", "Mein Viertel liegt im Dunkeln."],
    });
  } else {
    add({
      topic: "power",
      title: "Strom",
      subject: "ok",
      category: "lob",
      icon: "happy",
      people: people(0.08),
      target: serviceTarget(city, ServiceKind.Power),
      say: ["Das Licht bleibt an – danke!", "Zuverlässiger Strom, endlich."],
    });
  }

  if (stats.waterCapacity === 0 && population > 15) {
    add({
      topic: "water",
      title: "Wasser",
      subject: "",
      category: "beschwerde",
      icon: "drink",
      people: people(0.24),
      target: gate,
      say: ["Kein Wasserwerk – die Hähne bleiben trocken.", "Bitte Wasseranschluss für die Häuser!"],
    });
  } else if (stats.waterCapacity > 0 && stats.waterUsed > stats.waterCapacity) {
    add({
      topic: "water",
      title: "Wasser",
      subject: "short",
      category: "beschwerde",
      icon: "drink",
      people: people(0.2),
      target: serviceTarget(city, ServiceKind.Water) ?? gate,
      say: ["Duschen nur noch tröpfchenweise.", "Der Wasserdruck ist im Keller. Mehr Kapazität bitte!"],
    });
  } else if (stats.waterCapacity > 0) {
    add({
      topic: "water",
      title: "Wasser",
      subject: "ok",
      category: "lob",
      icon: "drink",
      people: people(0.06),
      target: serviceTarget(city, ServiceKind.Water),
      say: ["Frisches Wasser aus dem Hahn – top.", "Der Druck stimmt wieder."],
    });
  }

  if (stats.foodUsed > stats.foodCapacity + stats.foodStock) {
    add({
      topic: "food",
      title: "Nahrung",
      subject: "",
      category: "beschwerde",
      icon: "food",
      people: people(0.25),
      target: findService(city, ServiceKind.Harbor) !== null ? serviceTarget(city, ServiceKind.Harbor) : gate,
      say: ["Im Laden ist das Brot schon wieder aus.", "Wir brauchen Bauernhöfe oder Lieferungen!", "Mein Magen knurrt lauter als der Verkehr."],
    });
  } else if (metrics.farm || stats.foodStock > 0 || stats.foodCapacity > 0) {
    add({
      topic: "food",
      title: "Nahrung",
      subject: "ok",
      category: "lob",
      icon: "food",
      people: people(0.07),
      target: gate,
      say: ["Die Regale sind voll – danke an die Bauern!", "Frisches Obst aus der Region, herrlich."],
    });
  }

  if (traffic > 55) {
    add({
      topic: "traffic",
      title: "Verkehr",
      subject: "",
      category: "beschwerde",
      icon: "people",
      people: people(0.18),
      target: gate,
      say: ["Stau auf der Hauptstraße. Ich komm zu spät!", "Zu Fuß bin ich schneller als mit dem Auto.", "Mehr Straßen oder weniger Engpässe bitte."],
    });
  } else if (traffic > 0 && traffic <= 30 && population > 40) {
    add({
      topic: "traffic",
      title: "Verkehr",
      subject: "ok",
      category: "lob",
      icon: "path",
      people: people(0.06),
      target: gate,
      say: ["Der Verkehr fließt heute richtig gut.", "Kurze Wege, kaum Stau – so mag ich die Stadt."],
    });
  }

  if (!metrics.park && population > 40) {
    add({
      topic: "park",
      title: "Grünflächen",
      subject: "",
      category: "wunsch",
      icon: "tree",
      people: people(0.16),
      target: gate,
      say: ["Ganz ehrlich: Hier fehlt ein Park.", "Ein Park zum Spazieren wäre wunderbar.", "Mehr Grün für die Kinder bitte!"],
    });
  } else if (metrics.parks > 0) {
    add({
      topic: "park",
      title: "Grünflächen",
      subject: "ok",
      category: "lob",
      icon: "flowers",
      people: people(0.1),
      target: serviceTarget(city, ServiceKind.Park),
      say: ["Picknick im Park – die Enten bekommen die Hälfte.", "Schön, dass es Grünflächen gibt."],
      facts: [`${metrics.parks} Park${metrics.parks === 1 ? "" : "s"}`],
    });
  }

  // 0.137: Parkplätze – cars search and honk when the city has too few bays (8 per lot).
  const lots = countService(city, ServiceKind.Parking);
  const wantedBays = Math.floor(population / 25);
  if (population > 120 && lots * 8 < wantedBays) {
    add({
      topic: "parking",
      title: "Parkplätze",
      subject: lots === 0 ? "" : "knapp",
      category: "beschwerde",
      icon: "parking",
      people: people(lots === 0 ? 0.18 : 0.1),
      target: lots > 0 ? serviceTarget(city, ServiceKind.Parking) : gate,
      say: ["Ich kreise ewig um den Block – nirgends ein Parkplatz.", "Dieses Gehupe! Es fehlen Parkplätze.", "Ein Parkplatz in der Nähe wäre ein Traum."],
      facts: [`${lots * 8} Stellplätze, gebraucht etwa ${wantedBays}`],
    });
  } else if (lots > 0) {
    add({
      topic: "parking",
      title: "Parkplätze",
      subject: "ok",
      category: "lob",
      icon: "parking",
      people: people(0.06),
      target: serviceTarget(city, ServiceKind.Parking),
      say: ["Endlich findet man einen Parkplatz.", "Kein Gehupe mehr vor der Tür – danke für den Parkplatz."],
      facts: [`${lots} Parkplatz${lots === 1 ? "" : "e"}`],
    });
  }

  if (countService(city, ServiceKind.School) === 0 && population > 70) {
    add({
      topic: "school",
      title: "Schule",
      subject: "",
      category: "wunsch",
      icon: "people",
      people: people(0.14),
      target: gate,
      say: ["Meine Kinder brauchen eine Schule. Bitte!", "Eine Schule in der Nähe würde uns viel Weg sparen."],
    });
  } else if (countService(city, ServiceKind.School) > 0) {
    add({
      topic: "school",
      title: "Schule",
      subject: "ok",
      category: "lob",
      icon: "happy",
      people: people(0.06),
      target: serviceTarget(city, ServiceKind.School),
      say: ["Die Schule um die Ecke ist ein Segen.", "Kurzer Schulweg – die Kinder sind begeistert."],
    });
  }

  if (countService(city, ServiceKind.Clinic) === 0 && population > 90) {
    add({
      topic: "clinic",
      title: "Klinik",
      subject: "",
      category: "wunsch",
      icon: "sick",
      people: people(0.12),
      target: gate,
      say: ["Eine Klinik in der Stadt wäre beruhigend.", "Zum Arzt muss man viel zu weit fahren."],
    });
  }

  if (jobs + 8 < Math.floor(population / 12) && population > 50) {
    add({
      topic: "jobs",
      title: "Arbeit",
      subject: "",
      category: "beschwerde",
      icon: "sad",
      people: people(0.15),
      target: gate,
      say: ["Zu wenige Jobs – viele sitzen zu Hause.", "Mehr Gewerbe oder Industrie wäre gut.", "Ich finde keine Arbeit in der Nähe."],
      facts: [`${jobs} Arbeitsplätze`, `${population} Einwohner`],
    });
  } else if (jobs >= Math.floor(population / 10) && population > 40) {
    add({
      topic: "jobs",
      title: "Arbeit",
      subject: "ok",
      category: "lob",
      icon: "coin",
      people: people(0.07),
      target: gate,
      say: ["Arbeit gibt’s genug – die Stadt brummt.", "Mein neuer Job ist um die Ecke. Praktisch!"],
      facts: [`${jobs} Arbeitsplätze`],
    });
  }

  if (findService(city, ServiceKind.Harbor) !== null) {
    add({
      topic: "harbor",
      title: "Hafen",
      subject: "",
      category: "lob",
      icon: "ticket",
      people: people(0.1),
      target: serviceTarget(city, ServiceKind.Harbor),
      say: ["Frischer Fisch direkt vom Hafen!", "Die Kräne am Hafen sind so beruhigend."],
    });
  }
  if (findService(city, ServiceKind.Airport) !== null) {
    add({
      topic: "airport",
      title: "Flughafen",
      subject: "",
      category: "lob",
      icon: "people",
      people: people(0.08),
      target: serviceTarget(city, ServiceKind.Airport),
      say: ["Der Flughafen bringt Leben in die Stadt.", "Gerade gelandet – tolle Aussicht auf die Küste!"],
    });
  }
  if (findService(city, ServiceKind.Wheel) !== null) {
    add({
      topic: "wheel",
      title: "Riesenrad",
      subject: "",
      category: "lob",
      icon: "thrilled",
      people: people(0.12),
      target: serviceTarget(city, ServiceKind.Wheel),
      say: ["Vom Riesenrad sieht man die ganze Bucht!", "Erstes Date im Riesenrad – hat gefunkt."],
    });
  } else if (population > 120) {
    add({
      topic: "wheel",
      title: "Riesenrad",
      subject: "wish",
      category: "wunsch",
      icon: "star",
      people: people(0.1),
      target: gate,
      say: ["Ein Riesenrad als Wahrzeichen wäre der Hammer.", "Etwas zum Anschauen für Touristen fehlt noch."],
    });
  }
  if (findService(city, ServiceKind.CityHall) !== null) {
    add({
      topic: "hall",
      title: "Rathaus",
      subject: "",
      category: "lob",
      icon: "happy",
      people: people(0.08),
      target: serviceTarget(city, ServiceKind.CityHall),
      say: ["Das Rathaus steht prachtvoll – die Uhr geht sogar richtig.", "Endlich ein richtiges Zentrum der Stadt."],
    });
  } else if (population > 150) {
    add({
      topic: "hall",
      title: "Rathaus",
      subject: "wish",
      category: "wunsch",
      icon: "star",
      people: people(0.1),
      target: gate,
      say: ["Ein Rathaus würde der Stadt Gesicht geben.", "Wir brauchen ein richtiges Zentrum."],
    });
  }

  if (mood >= 78 && metrics.homes >= 5) {
    add({
      topic: "overall",
      title: "Zufriedenheit",
      subject: "high",
      category: "lob",
      icon: "happy",
      people: people(0.22),
      target: null,
      say: ["Ich zieh hier nie wieder weg.", "Bestes Städtchen am Meer. Punkt.", "Hier fühlt man sich richtig zu Hause."],
      facts: [`Ø Zufriedenheit ${Math.round(mood)} %`],
    });
  } else if (mood > 0 && mood < 48 && metrics.homes >= 5) {
    add({
      topic: "overall",
      title: "Zufriedenheit",
      subject: "low",
      category: "beschwerde",
      icon: "sad",
      people: people(0.2),
      target: null,
      say: ["Ich überlege, wegzuziehen. Hier ist zu wenig los.", "Die Stadt wirkt müde – es fehlt an allem.", "Ehrlich: Es läuft einiges schief."],
      facts: [`Ø Zufriedenheit ${Math.round(mood)} %`],
    });
  } else if (mood >= 55) {
    add({
      topic: "overall",
      title: "Zufriedenheit",
      subject: "mid",
      category: "wunsch",
      icon: "star",
      people: people(0.1),
      target: null,
      say: ["Ganz nett hier – mit ein paar Extras wäre es top.", "Noch etwas mehr Leben in den Straßen bitte."],
      facts: [`Ø Zufriedenheit ${Math.round(mood)} %`],
    });
  }

  if (city.funds < 2_000 && population > 30) {
    add({
      topic: "funds",
      title: "Stadtkasse",
      subject: "",
      category: "beschwerde",
      icon: "pricey",
      people: people(0.1),
      target: serviceTarget(city, ServiceKind.CityHall) ?? gate,
      say: ["Im Rathaus munkelt man, die Kasse sei leer.", "Hoffentlich kommt bald wieder Geld rein."],
      facts: [`Kasse ${Math.round(city.funds)} €`],
    });
  }

  const taken = new Set<string>();
  const comments: FbComment[] = [];
  const order = [...found].sort((a, b) => b.people - a.people || (a.topic + a.subject < b.topic + b.subject ? -1 : 1));
  for (const finding of order) {
    const slots = Math.min(finding.say.length, finding.people >= 8 ? 3 : finding.people >= 4 ? 2 : 1);
    const start = hash(finding.topic + finding.subject) % finding.say.length;
    for (let k = 0; k < slots; k += 1) {
      const id = `${finding.topic}:${finding.subject}:${k}`;
      comments.push({
        id,
        category: finding.category,
        topic: finding.topic,
        name: residentName(id, taken),
        icon: finding.icon,
        text: finding.say[(start + k) % finding.say.length],
        target: finding.target,
      });
    }
  }

  const grouped = new Map<string, { sum: number; best: Finding }>();
  for (const finding of found) {
    const key = `${finding.topic}:${finding.category}`;
    const entry = grouped.get(key);
    if (!entry) grouped.set(key, { sum: finding.people, best: finding });
    else {
      entry.sum += finding.people;
      if (finding.people > entry.best.people) entry.best = finding;
    }
  }
  const topics: FbTopic[] = [...grouped.values()]
    .map(({ sum, best }) => ({ topic: best.topic, title: best.title, category: best.category, icon: best.icon, count: sum, target: best.target }))
    .sort((a, b) => b.count - a.count || (a.topic < b.topic ? -1 : 1));

  const counts: Record<FbCategory, number> = { lob: 0, beschwerde: 0, wunsch: 0 };
  for (const finding of found) counts[finding.category] += finding.people;
  return { visitors: population, comments: comments.slice(0, 48), topics, counts };
}

/** Detail for a selected city comment or topic. */
export function cityFeedbackDetail(city: CityState, pick: FbPick): FbDetail | null {
  const report = cityFeedback(city);
  // Rebuild lightweight facts from a fresh pass of findings via topics/comments only.
  if (pick.open === "comment") {
    const comment = report.comments.find((entry) => entry.id === pick.id);
    if (!comment) return null;
    const topic = report.topics.find((entry) => entry.topic === comment.topic && entry.category === comment.category);
    return {
      pick,
      category: comment.category,
      title: topic?.title ?? comment.topic,
      name: comment.name,
      text: comment.text,
      count: topic?.count ?? null,
      target: comment.target,
      place: comment.target?.label ?? null,
      facts: cityDetailFacts(city, comment.topic),
    };
  }
  const topic = report.topics.find((entry) => entry.topic === pick.topic && entry.category === pick.category);
  if (!topic) return null;
  const voices = report.comments.filter((entry) => entry.topic === topic.topic && entry.category === topic.category);
  return {
    pick,
    category: topic.category,
    title: topic.title,
    name: null,
    text: voices[0]?.text ?? topic.title,
    count: topic.count,
    target: topic.target,
    place: topic.target?.label ?? null,
    facts: cityDetailFacts(city, topic.topic),
  };
}

function cityDetailFacts(city: CityState, topic: string): string[] {
  const metrics = cityMetrics(city);
  const stats = computeStats(city);
  if (topic === "power") return [`Kapazität ${stats.powerCapacity}`, `Verbrauch ${stats.powerUsed}`, `${stats.population} Einwohner`];
  if (topic === "water") return [`Kapazität ${stats.waterCapacity}`, `Verbrauch ${stats.waterUsed}`];
  if (topic === "food") return [`Bedarf ${stats.foodUsed}`, `Erzeugung ${stats.foodCapacity}`, `Vorrat ${stats.foodStock}`];
  if (topic === "traffic") return [`Verkehrswert ${stats.traffic}`];
  if (topic === "park") return [`${metrics.parks} Park${metrics.parks === 1 ? "" : "s"}`];
  if (topic === "jobs") return [`${stats.jobs} Arbeitsplätze`, `${stats.population} Einwohner`];
  if (topic === "overall") return [`Ø Zufriedenheit ${Math.round(metrics.mood)} %`, `${metrics.happy} sehr glückliche Haushalte`];
  if (topic === "funds") return [`Kasse ${Math.round(city.funds).toLocaleString("de-DE")} €`];
  if (topic === "school") return [`${countService(city, ServiceKind.School)} Schule${countService(city, ServiceKind.School) === 1 ? "" : "n"}`];
  if (topic === "clinic") return [`${countService(city, ServiceKind.Clinic)} Klinik${countService(city, ServiceKind.Clinic) === 1 ? "" : "en"}`];
  return [`${stats.population} Einwohner`];
}

export function cityFbGoLabel(_target: FbTarget): string {
  return "Zum Ort";
}
