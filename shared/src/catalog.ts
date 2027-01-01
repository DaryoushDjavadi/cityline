import { COST } from "./grid.ts";
import { HABITAT_INFO } from "./zoo.ts";
import { ServiceKind, Zone, type ServiceId, type ZoneId } from "./types.ts";

export interface ServiceInfo {
  kind: ServiceId;
  name: string;
  cost: number;
  /** Bauholz-Bedarf (0 oder weggelassen = holzfrei). */
  woodCost?: number;
  upkeep: number;
  radius: number;
  blurb: string;
}

export const SERVICES: Record<number, ServiceInfo> = {
  [ServiceKind.Power]: {
    kind: ServiceKind.Power,
    name: "Gaskraftwerk",
    cost: COST.power,
    upkeep: 22,
    radius: 0,
    blurb: "Gaskraftwerk: liefert rund um die Uhr gleich viel Strom. Versorgt ist ein Gebäude, wenn Leitung, Kraftwerk oder ein schon versorgtes Gebäude direkt daneben liegt. Leitungen, die ein versorgtes Gebäude berühren, sind ans Netz angeschlossen.",
  },
  [ServiceKind.Water]: {
    kind: ServiceKind.Water,
    name: "Wasserwerk",
    cost: COST.water,
    upkeep: 16,
    radius: 0,
    blurb: "Speist Wasser. Versorgt ist ein Gebäude, wenn eine Leitung, das Wasserwerk oder ein schon versorgtes Gebäude direkt daneben liegt. Eine Leitung trägt Strom und Wasser.",
  },
  [ServiceKind.School]: {
    kind: ServiceKind.School,
    name: "Schule",
    cost: COST.school,
    woodCost: 8,
    upkeep: 10,
    radius: 12,
    blurb: "Gebildete Bewohner zahlen mehr Steuern und verdienen im Gewerbe deutlich mehr.",
  },
  [ServiceKind.Clinic]: {
    kind: ServiceKind.Clinic,
    name: "Klinik",
    cost: COST.clinic,
    woodCost: 8,
    upkeep: 12,
    radius: 10,
    blurb: "Wohnhäuser im Umkreis zahlen ein Viertel mehr Steuern.",
  },
  [ServiceKind.Police]: {
    kind: ServiceKind.Police,
    name: "Polizei",
    cost: COST.police,
    woodCost: 6,
    upkeep: 8,
    radius: 9,
    blurb: "Senkt den Unterhalt von Häusern und Betrieben im Umkreis.",
  },
  [ServiceKind.Fire]: {
    kind: ServiceKind.Fire,
    name: "Feuerwehr",
    cost: COST.fire,
    woodCost: 6,
    upkeep: 8,
    radius: 9,
    blurb: "Industrie im Umkreis hat weniger Unterhalt und liefert mehr.",
  },
  [ServiceKind.Park]: {
    kind: ServiceKind.Park,
    name: "Park",
    cost: COST.park,
    upkeep: 3,
    radius: 7,
    blurb: "Wohnhäuser im Umkreis zahlen etwas mehr Steuern.",
  },
  [ServiceKind.University]: {
    kind: ServiceKind.University,
    name: "Universität",
    cost: COST.university,
    woodCost: 14,
    upkeep: 16,
    radius: 16,
    blurb: "Macht aus Schulabsolventen Akademiker. Die verdienen im Gewerbe fast das Doppelte.",
  },
  [ServiceKind.Airport]: {
    kind: ServiceKind.Airport,
    name: "Flughafen",
    cost: COST.airport,
    woodCost: 18,
    upkeep: 48,
    radius: 0,
    blurb: "Großer Regionalflughafen auf 3×2 Feldern mit Start- und Landebahn, Vorfeld, Hangar & Tower. Schneller Handel und eigene Flüge!",
  },
  [ServiceKind.AirportPart]: {
    kind: ServiceKind.AirportPart,
    name: "Flughafen (Rollfeld)",
    cost: 0,
    upkeep: 0,
    radius: 0,
    blurb: "Gehört zum Flughafen.",
  },
  [ServiceKind.Lamp]: {
    kind: ServiceKind.Lamp,
    name: "Laterne",
    cost: COST.lamp,
    upkeep: 1,
    radius: 2,
    blurb: "Beleuchtet nachts die Umgebung. Geht auf Straßen und Stromleitungen; leitet Strom weiter.",
  },
  [ServiceKind.Harbor]: {
    kind: ServiceKind.Harbor,
    name: "Hafen",
    cost: COST.harbor,
    woodCost: 14,
    upkeep: 32,
    radius: 0,
    blurb: "Auf Sand oder Land direkt am Meer. Der Steg ragt ins Wasser. Straße danach anschließen. Fischerboote brauchen Arbeiter.",
  },
  [ServiceKind.Wheel]: {
    kind: ServiceKind.Wheel,
    name: "Riesenrad",
    cost: COST.wheel,
    woodCost: 15,
    upkeep: 18,
    radius: 9,
    blurb: "Wahrzeichen ab Kleinstadt. Wohnhäuser im Umkreis werden deutlich glücklicher, Ausflügler bringen +70 € / 2 s.",
  },
  [ServiceKind.CityHall]: {
    kind: ServiceKind.CityHall,
    name: "Rathaus",
    cost: COST.hall,
    woodCost: 20,
    upkeep: 14,
    radius: 11,
    blurb: "Wahrzeichen ab Stadt. +6 % auf alle Einnahmen, Ereignisse bringen mehr.",
  },
  [ServiceKind.Tower]: {
    kind: ServiceKind.Tower,
    name: "Fernsehturm",
    cost: COST.tower,
    woodCost: 25,
    upkeep: 40,
    radius: 14,
    blurb: "Wahrzeichen ab Großstadt. +160 € / 2 s und +3 % Einnahmen. Von überall zu sehen.",
  },
  [ServiceKind.ZooSavanna]: { kind: ServiceKind.ZooSavanna, name: "Savannen-Gehege", cost: COST.zooSavanna, upkeep: 3, radius: 10, blurb: HABITAT_INFO.savanne.blurb },
  [ServiceKind.ZooForest]: { kind: ServiceKind.ZooForest, name: "Waldgehege", cost: COST.zooForest, upkeep: 3, radius: 10, blurb: HABITAT_INFO.wald.blurb },
  [ServiceKind.ZooWater]: { kind: ServiceKind.ZooWater, name: "Wasser-Gehege", cost: COST.zooWater, upkeep: 4, radius: 10, blurb: HABITAT_INFO.wasser.blurb },
  [ServiceKind.ZooPolar]: { kind: ServiceKind.ZooPolar, name: "Polar-Gehege", cost: COST.zooPolar, upkeep: 5, radius: 10, blurb: HABITAT_INFO.polar.blurb },
  [ServiceKind.ZooMeadow]: { kind: ServiceKind.ZooMeadow, name: "Streichelzoo", cost: COST.zooMeadow, upkeep: 2, radius: 10, blurb: HABITAT_INFO.wiese.blurb },
  [ServiceKind.Tierpark]: {
    kind: ServiceKind.Tierpark,
    name: "Erlebnispark",
    cost: COST.tierpark,
    woodCost: 16,
    upkeep: 12,
    radius: 10,
    blurb: "Großer Freizeitpark auf 3×3 Feldern mit Eingangstor, Riesenrad, Achterbahn und Zelten, eigenes Park-Level: Gehege, Wege, Stände und Deko bauen. Bewohner kommen zu Besuch und zahlen Eintritt.",
  },
  [ServiceKind.TierparkPart]: {
    kind: ServiceKind.TierparkPart,
    name: "Erlebnispark (Gelände)",
    cost: 0,
    upkeep: 0,
    radius: 0,
    blurb: "Gehört zum Erlebnispark.",
  },
  [ServiceKind.Parking]: {
    kind: ServiceKind.Parking,
    name: "Parkplatz",
    cost: COST.parking,
    upkeep: 2,
    radius: 0,
    blurb: "Acht Stellplätze. Autos in der Nähe parken hier, statt mit Warnsymbol um den Block zu kreisen und zu hupen.",
  },
  [ServiceKind.Construction]: {
    kind: ServiceKind.Construction,
    name: "Baufirma",
    cost: COST.construction,
    woodCost: 10,
    upkeep: 14,
    radius: 0,
    blurb: "Stelle bis zu 4 Bauarbeiter ein. Ermöglicht sichtbare Haus-Upgrades wie Garten-Pool, Solaranlage, Pavillon, Carport und Gewächshaus.",
  },
  [ServiceKind.Logistics]: {
    kind: ServiceKind.Logistics,
    name: "Spedition",
    cost: COST.logistics,
    woodCost: 10,
    upkeep: 16,
    radius: 0,
    blurb: "Stelle bis zu 4 Fahrer ein. Jeder Fahrer schickt einen LKW über dein Straßennetz: Holz, Stahl, Lebensmittel und Waren rollen direkt zu Fabriken, Gewerbe, Park und Hafen (+18 % Lieferbonus & Erlös).",
  },
  [ServiceKind.Supermarket]: {
    kind: ServiceKind.Supermarket,
    name: "Supermarkt",
    cost: COST.supermarket,
    upkeep: 8,
    radius: 10,
    blurb: "Versorgt Haushalte im Umkreis mit Grundnahrungsmitteln. Im Gebäudefenster stellst du den Lebensmittelpreis ein (Günstig / Normal / Teuer).",
  },
  [ServiceKind.GasStation]: {
    kind: ServiceKind.GasStation,
    name: "Tankstelle",
    cost: COST.gasStation,
    upkeep: 7,
    radius: 11,
    blurb: "Versorgt Pendler & Straßenverkehr. Im Gebäudefenster stellst du den Spritpreis ein (Günstig / Normal / Teuer).",
  },
  [ServiceKind.SkiLift]: {
    kind: ServiceKind.SkiLift,
    name: "Sessellift",
    cost: COST.skiLift,
    upkeep: 14,
    radius: 14,
    blurb: "Verbindet Tal und Gipfel mit laufenden Sesseln & markierter Piste. Tippe ihn an, um Snowboard zu fahren!",
  },
  [ServiceKind.SkiLodge]: {
    kind: ServiceKind.SkiLodge,
    name: "Berghütte",
    cost: COST.skiLodge,
    upkeep: 10,
    radius: 10,
    blurb: "Gemütliche Alm- & Après-Ski-Hütte mit Terrasse. Steigert Wintertourismus und Einnahmen am Berg.",
  },
  [ServiceKind.SkiRental]: {
    kind: ServiceKind.SkiRental,
    name: "Equipment-Verleih",
    cost: COST.skiRental,
    upkeep: 7,
    radius: 9,
    blurb: "Snowboard- und Ski-Verleih an der Piste. Lockt Wintergäste an und rüstet Fahrer direkt aus.",
  },
  [ServiceKind.SnowCannon]: {
    kind: ServiceKind.SnowCannon,
    name: "Schneekanone",
    cost: COST.snowCannon,
    upkeep: 5,
    radius: 18,
    blurb: "Erzeugt aktiven Kunstschnee für die Piste (Auto bei Schneemangel / Ein / Aus).",
  },
  [ServiceKind.FunparkKicker]: {
    kind: ServiceKind.FunparkKicker,
    name: "Funpark-Kicker",
    cost: COST.fpKicker,
    upkeep: 2,
    radius: 4,
    blurb: "Schnee-Sprungschanze für hohe Airs, Spins, Grabs und Backflips auf der Piste.",
  },
  [ServiceKind.FunparkRail]: {
    kind: ServiceKind.FunparkRail,
    name: "Funpark-Rail",
    cost: COST.fpRail,
    upkeep: 2,
    radius: 4,
    blurb: "Stahl-Rail direkt auf der Piste für stylische 50-50- und Boardslide-Grinds mit Kombo-Punkten.",
  },
  [ServiceKind.FunparkBox]: {
    kind: ServiceKind.FunparkBox,
    name: "Funpark-Funbox",
    cost: COST.fpBox,
    upkeep: 2,
    radius: 4,
    blurb: "Breite Funbox für butterweiche Grinds, Absprünge und Trick-Kombos im Snowpark.",
  },
  [ServiceKind.FunparkPipe]: {
    kind: ServiceKind.FunparkPipe,
    name: "Funpark-Halfpipe",
    cost: COST.fpPipe,
    upkeep: 3,
    radius: 5,
    blurb: "Geschwungene Schnee-Quarter-/Halfpipe für gewaltige Airs und Backflips.",
  },
  [ServiceKind.Skatepark]: {
    kind: ServiceKind.Skatepark,
    name: "Skatepark",
    cost: COST.skatepark,
    upkeep: 16,
    radius: 7,
    blurb: "Betonplatte auf 4×4 Feldern mit Rampen, Rails und Curbs. Antippen zum Fahren und zum Umbauen. Macht die Nachbarschaft glücklich.",
  },
  [ServiceKind.SkateparkPart]: {
    kind: ServiceKind.SkateparkPart,
    name: "Skatepark",
    cost: 0,
    upkeep: 0,
    radius: 0,
    blurb: "Gehört zum Skatepark.",
  },
  [ServiceKind.Seaworld]: {
    kind: ServiceKind.Seaworld,
    name: "Meereswelt",
    cost: COST.seaworld,
    upkeep: 20,
    radius: 9,
    blurb: "Riesiges Aquarium auf 3×3 Feldern für die Fische, die du beim Tauchen fängst und behältst. Je mehr Arten darin schwimmen, desto mehr Eintritt kommt rein.",
  },
  [ServiceKind.SeaworldPart]: {
    kind: ServiceKind.SeaworldPart,
    name: "Meereswelt",
    cost: 0,
    upkeep: 0,
    radius: 0,
    blurb: "Gehört zur Meereswelt.",
  },
  [ServiceKind.OwnBungalow]: { kind: ServiceKind.OwnBungalow, name: "Bungalow", cost: 0, upkeep: 0, radius: 0, blurb: "Hier wohnt jemand aus der Stadt." },
  [ServiceKind.OwnBeach]: { kind: ServiceKind.OwnBeach, name: "Strandhaus", cost: 0, upkeep: 0, radius: 0, blurb: "Hier wohnt jemand aus der Stadt." },
  [ServiceKind.OwnChalet]: { kind: ServiceKind.OwnChalet, name: "Berghütte", cost: 0, upkeep: 0, radius: 0, blurb: "Hier wohnt jemand aus der Stadt." },
  [ServiceKind.OwnTown]: { kind: ServiceKind.OwnTown, name: "Stadthaus", cost: 0, upkeep: 0, radius: 0, blurb: "Hier wohnt jemand aus der Stadt." },
  [ServiceKind.OwnVilla]: { kind: ServiceKind.OwnVilla, name: "Villa", cost: 0, upkeep: 0, radius: 0, blurb: "Hier wohnt jemand aus der Stadt." },
  [ServiceKind.TackleShop]: {
    kind: ServiceKind.TackleShop,
    name: "Angelladen",
    cost: COST.tackleShop,
    upkeep: 5,
    radius: 10,
    blurb: "Fachgeschäft für Köder, Blinker & Angelzubehör. Kaufe bessere Köder für Taler und knacke neue Fischrekorde.",
  },
  [ServiceKind.HuntingStand]: {
    kind: ServiceKind.HuntingStand,
    name: "Hochsitz",
    cost: COST.huntingStand,
    upkeep: 0,
    radius: 0,
    blurb: "Besteigbarer Hochsitz im Wald (E): bessere Sicht & −55 % Witterung beim Jagen.",
  },
  [ServiceKind.Butcher]: {
    kind: ServiceKind.Butcher,
    name: "Metzgerei",
    cost: COST.butcher,
    upkeep: 10,
    radius: 10,
    blurb: "Verarbeitet Wildfleisch aus der Jagd direkt zu Stadt-Nahrung (+3 Nahrung/Zyklus + Jagd-Lieferung).",
  },
  [ServiceKind.Dike]: {
    kind: ServiceKind.Dike,
    name: "Deich",
    cost: COST.dike,
    upkeep: 2,
    radius: 4,
    blurb: "Schutzwall aus Stein und Gras an Küste und Flüssen. Hält Sturmfluten und Hochwasser im Umkreis fern.",
  },
  [ServiceKind.LightningRod]: {
    kind: ServiceKind.LightningRod,
    name: "Blitzableiter",
    cost: COST.lightningRod,
    upkeep: 1,
    radius: 6,
    blurb: "Kupfer-Blitzmast mit Erdung. Fängt Blitze im Umkreis sicher ab und schützt umliegende Gebäude vor Sturmschäden.",
  },
  [ServiceKind.WindTurbine]: {
    kind: ServiceKind.WindTurbine,
    name: "Windrad",
    cost: COST.windTurbine,
    upkeep: 4,
    radius: 0,
    blurb: "Sauberer Strom, solange der Wind weht. Auf Bergen und am Meer dreht es sich am schnellsten, zwischen Hochhäusern am langsamsten.",
  },
  [ServiceKind.SolarPark]: {
    kind: ServiceKind.SolarPark,
    name: "Solarpark",
    cost: COST.solarPark,
    upkeep: 3,
    radius: 0,
    blurb: "Liefert mittags am meisten, abends und nachts nichts. Mit einem Batteriespeicher reicht die Sonne auch für den Abend.",
  },
  [ServiceKind.WavePlant]: {
    kind: ServiceKind.WavePlant,
    name: "Wellenkraftwerk",
    cost: COST.wavePlant,
    upkeep: 9,
    radius: 0,
    blurb: "Schwimmt vor der Küste und macht aus der Dünung Strom. Bei großen Wellen liefert es besonders viel.",
  },
  [ServiceKind.HydroPlant]: {
    kind: ServiceKind.HydroPlant,
    name: "Wasserkraftwerk",
    cost: COST.hydroPlant,
    upkeep: 7,
    radius: 0,
    blurb: "Steht im Fluss oder See und liefert Tag und Nacht gleich viel.",
  },
  [ServiceKind.CoalPlant]: {
    kind: ServiceKind.CoalPlant,
    name: "Kohlekraftwerk",
    cost: COST.coalPlant,
    upkeep: 46,
    radius: 0,
    blurb: "Sehr viel Strom, aber Ruß für die Nachbarn. Volle Leistung nur mit einem Bergwerk, in dem jemand Kohle abbaut.",
  },
  [ServiceKind.Battery]: {
    kind: ServiceKind.Battery,
    name: "Batteriespeicher",
    cost: COST.battery,
    upkeep: 3,
    radius: 0,
    blurb: "Lädt sich mit übrigem Strom und gibt ihn abends wieder ab. Muss mit dem Stromnetz verbunden sein.",
  },
  [ServiceKind.DecoAllotment]: {
    kind: ServiceKind.DecoAllotment,
    name: "Schrebergarten",
    cost: COST.decoAllotment,
    upkeep: 0,
    radius: 0,
    blurb: "Vier Beete, Laube, Obstbaum und Zaun. Hier wird gegossen und gejätet.",
  },
  [ServiceKind.DecoPicnic]: {
    kind: ServiceKind.DecoPicnic,
    name: "Picknickwiese",
    cost: COST.decoPicnic,
    upkeep: 0,
    radius: 0,
    blurb: "Decken, Körbe, Bank und Schattenbäume.",
  },
  [ServiceKind.DecoPlayground]: {
    kind: ServiceKind.DecoPlayground,
    name: "Spielplatz",
    cost: COST.decoPlayground,
    upkeep: 0,
    radius: 0,
    blurb: "Rutsche, Schaukel und Sandkasten für die Kinder der Nachbarschaft.",
  },
  [ServiceKind.DecoOrchard]: {
    kind: ServiceKind.DecoOrchard,
    name: "Obstwiese",
    cost: COST.decoOrchard,
    upkeep: 0,
    radius: 0,
    blurb: "Apfelbäume und eine Wäscheleine.",
  },
  [ServiceKind.DecoPitch]: {
    kind: ServiceKind.DecoPitch,
    name: "Bolzplatz",
    cost: COST.decoPitch,
    upkeep: 0,
    radius: 0,
    blurb: "Zwei Tore, Linien und eine Bank. Gekickt wird eigentlich immer.",
  },
  [ServiceKind.DecoPingPong]: {
    kind: ServiceKind.DecoPingPong,
    name: "Tischtennis",
    cost: COST.decoPingpong,
    upkeep: 0,
    radius: 0,
    blurb: "Tischtennisplatte auf Kies, Blumenkübel und eine Rundbank um den Baum.",
  },
  [ServiceKind.Tourism]: {
    kind: ServiceKind.Tourism,
    name: "Tourismuszentrum",
    cost: COST.tourism,
    woodCost: 10,
    upkeep: 14,
    radius: 0,
    blurb: "Bewohner hier anstellen, dann eine Ausbildung wählen (Hausmeister, Straßenkünstler, Maskottchen oder Ranger). Nach drei Tagen stehen sie in der Personal-Reserve des Erlebnisparks bereit. Ohne Reserve schreibt man im Park eine Stellenausschreibung (ebenfalls drei Tage). Ranger kann man ausbilden und in der Reserve halten; der Einsatz im Park folgt später. Die Schulung eingestellter Leute im Park ist etwas anderes.",
  },
};

export function serviceInfo(kind: number): ServiceInfo | null {
  return SERVICES[kind] ?? null;
}

export function readBudget(value: number): number {
  return value >= 50 && value <= 150 ? value : 100;
}

export type BuildingId = "cottage" | "apartments" | "tower" | "shop" | "office" | "mall" | "workshop" | "factory" | "plant" | "farm" | "mine" | "lumber";

export interface BuildingInfo {
  id: BuildingId;
  name: string;
  zone: ZoneId;
  level: number;
  cost: number;
  woodCost: number;
}

export const BUILDINGS: Record<BuildingId, BuildingInfo> = {
  cottage: { id: "cottage", name: "Kleines Haus", zone: Zone.Residential, level: 1, cost: 450, woodCost: 4 },
  apartments: { id: "apartments", name: "Mehrfamilienhaus", zone: Zone.Residential, level: 3, cost: 1600, woodCost: 10 },
  tower: { id: "tower", name: "Hochhaus", zone: Zone.Residential, level: 5, cost: 4200, woodCost: 18 },
  shop: { id: "shop", name: "Laden", zone: Zone.Commercial, level: 1, cost: 700, woodCost: 5 },
  office: { id: "office", name: "Bürohaus", zone: Zone.Commercial, level: 3, cost: 2400, woodCost: 12 },
  mall: { id: "mall", name: "Kaufhaus", zone: Zone.Commercial, level: 5, cost: 5200, woodCost: 20 },
  workshop: { id: "workshop", name: "Werkstatt", zone: Zone.Industrial, level: 1, cost: 900, woodCost: 6 },
  factory: { id: "factory", name: "Fabrik", zone: Zone.Industrial, level: 3, cost: 2800, woodCost: 14 },
  plant: { id: "plant", name: "Industrieanlage", zone: Zone.Industrial, level: 5, cost: 6400, woodCost: 22 },
  farm: { id: "farm", name: "Bauernhof", zone: Zone.Farm, level: 1, cost: 2400, woodCost: 8 },
  mine: { id: "mine", name: "Bergwerk", zone: Zone.Mine, level: 1, cost: 5200, woodCost: 10 },
  lumber: { id: "lumber", name: "Holzfällerhütte", zone: Zone.Lumber, level: 1, cost: 1200, woodCost: 0 },
};

export type TradeDealId = "grain" | "food_in" | "food_out" | "wares" | "parts";

export interface TradeDeal {
  id: TradeDealId;
  name: string;
  side: "import" | "export";
  blurb: string;
  price: number;
  food?: number;
  requires?: "food" | "commercial" | "industrial";
}

export const TRADE: TradeDeal[] = [
  { id: "grain", name: "Getreide", side: "import", blurb: "Günstig im Einkauf. +2 Nahrung.", price: 28, food: 2 },
  { id: "food_in", name: "Nahrung", side: "import", blurb: "+4 Nahrung. Teurer als Getreide.", price: 90, food: 4 },
  { id: "food_out", name: "Nahrung", side: "export", blurb: "4 Nahrung verkaufen.", price: 55, food: -4, requires: "food" },
  { id: "wares", name: "Waren", side: "export", blurb: "Stadtprodukte. Braucht Gewerbe. Verkauf bringt mehr als der Einkauf.", price: 62, requires: "commercial" },
  { id: "parts", name: "Maschinen", side: "export", blurb: "Braucht Industrie. Verkauf unter dem Listenpreis.", price: 78, requires: "industrial" },
];

export function tradeDeal(id: string): TradeDeal | null {
  return TRADE.find((entry) => entry.id === id) ?? null;
}

export function buildingInfo(kind: string): BuildingInfo | null {
  return Object.prototype.hasOwnProperty.call(BUILDINGS, kind) ? BUILDINGS[kind as BuildingId] : null;
}

export function refundForLevel(zone: number, level: number): number {
  const match = Object.values(BUILDINGS).find((entry) => entry.zone === zone && entry.level === level);
  return match ? Math.floor(match.cost / 4) : 20 * level;
}

export function woodRefundForLevel(zone: number, level: number): number {
  const match = Object.values(BUILDINGS).find((entry) => entry.zone === zone && entry.level === level);
  return match && match.woodCost > 0 ? Math.floor(match.woodCost / 2) : 0;
}

export function woodRefundForService(kind: number): number {
  const wood = serviceInfo(kind)?.woodCost ?? 0;
  return wood > 0 ? Math.floor(wood / 2) : 0;
}

export const FOOD_PER_WORKER = 4;
export const FOOD_STOCK_MAX = 120;
export const AIRPORT_INCOME = 240;
export const HARBOR_INCOME = 155;
/** Four cottages (12 residents each) eat nothing. */
export const FOOD_FREE_POPULATION = 48;
/** About three extra cottages per additional food unit after the free tier. */
export const FOOD_POP_PER_NEED = 36;

/**
 * Early cities eat almost nothing so a new town is not hungry.
 * One modest staffed farm (a single worker, even without full utilities)
 * covers the first stretch of growth; demand then ramps with population.
 */
export function foodNeed(population: number): number {
  if (population <= FOOD_FREE_POPULATION) return 0;
  return Math.ceil((population - FOOD_FREE_POPULATION) / FOOD_POP_PER_NEED);
}
