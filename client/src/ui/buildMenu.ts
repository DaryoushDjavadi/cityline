import { BASE_URL } from "../base.ts";
import { FENCE_GATE_COST, FENCE_KINDS, BUILDINGS, COST, DIRT_KINDS, HOME_KINDS, REEF_COST, RANKS, SERVICES as SERVICE_INFO, ServiceKind, SKATE_SHAPES, STREET_KINDS, TRAIN_MODELS, TRAIN_STOP_COST, WAKE_STREET_KINDS } from "../../../shared/src/index.ts";
import { wallet } from "../game/wallet.ts";
import type { ToolId } from "./hud.ts";

export type BuildCategoryId = "city" | "economy" | "supply" | "transport" | "leisure" | "terrain" | "ski" | "skate" | "bike" | "wake" | "surf";

export interface BuildItem {
  tool: ToolId;
  /** Picture in karten/ when it is not named like the tool. */
  picture?: string;
  /** Short tile label. */
  label: string;
  name: string;
  cost: number;
  /** Bauholz-Kosten (0 oder leer = holzfrei). */
  woodCost?: number;
  /** Paid with the player's own money: the thing in the shop (wallet.ts). */
  own?: string;
  /** "pro Feld" for drag tools. */
  per?: string;
  group?: string;
  blurb: string;
  /** Short requirement chips shown in the tooltip, e.g. "Straße daneben". */
  needs: string[];
  /**
   * Free-city rank (see RANKS) before this tile appears. 0 = always.
   * Level mode shows every item regardless. Hidden items are not greyed — they stay out of the palette.
   */
  fromRank?: number;
}

export interface BuildCategory {
  id: BuildCategoryId;
  label: string;
  icon: string;
  blurb: string;
  items: BuildItem[];
}

/** These share one tab, "Sport", and are chosen inside it. */
const SPORTS: readonly BuildCategoryId[] = ["skate", "bike", "wake", "surf", "ski"];
const isSport = (id: BuildCategoryId): boolean => SPORTS.includes(id);
/** The tab that leads there: a category of its own or the common one. */
type TabId = BuildCategoryId | "sport";
const tabOf = (id: BuildCategoryId): TabId => (isSport(id) ? "sport" : id);

const ICONS: Record<string, string> = {
  cottage: `<path d="M4 12 12 5l8 7"/><path d="M6.5 10.5V19h11v-8.5"/><path d="M10.5 19v-4h3v4"/>`,
  apartments: `<rect x="6" y="4" width="12" height="16" rx="1"/><path d="M9 8h1.5M13.5 8H15M9 12h1.5M13.5 12H15M10.5 20v-3h3v3"/>`,
  tower: `<rect x="8" y="2.5" width="8" height="18" rx="1"/><path d="M10.5 6h3M10.5 9.5h3M10.5 13h3M10.5 16.5h3M5 21h14"/>`,
  shop: `<path d="M4 9 5.5 4h13L20 9"/><path d="M4 9c0 1.4 1.1 2.5 2.7 2.5S9.3 10.4 9.3 9c0 1.4 1.2 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1.1 2.5 2.6 2.5S20 10.4 20 9"/><path d="M5.5 11.5V20h13v-8.5"/><path d="M10 20v-5h4v5"/>`,
  office: `<rect x="4" y="7" width="9" height="13"/><path d="M13 20V3h7v17"/><path d="M6.5 10.5h4M6.5 14h4M15.5 7h2M15.5 10.5h2M15.5 14h2"/>`,
  mall: `<path d="M3 10h18"/><path d="M5 10v10h14V10"/><path d="M4 10 7 5h10l3 5"/><path d="M9 20v-5h6v5"/>`,
  workshop: `<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.3-.7-.7-2.3Z"/>`,
  factory: `<path d="M3 20v-9l5 3v-3l5 3v-3l5 3V5h3v15Z"/><path d="M7 17h2M12 17h2"/>`,
  plant: `<path d="M3 20h18"/><path d="M5 20V9h3v11"/><path d="M10 20v-7l5-3v3l5-3v10"/><path d="M6.5 6c0-1 .8-1.6 1.6-1.6s1.4-.8 2.4-.8"/>`,
  lumber: `<path d="M8 20v-4M8 4 4 12h2.5L3.5 16h9L9.5 12H12Z"/><path d="M14 20l6-12"/><path d="M15.5 7.5 19.5 5l1.5 3-3.5 2.5Z"/>`,
  mine: `<path d="M4 19 10 6l4 5 2-3 4 11Z"/><path d="M9.5 19v-4.5a2.5 2.5 0 0 1 5 0V19"/>`,
  logistics: `<rect x="2.5" y="7" width="11.5" height="9" rx="1.4"/><path d="M14 9.5h4.2l2.3 3.2V16H14Z"/><circle cx="7" cy="17.2" r="2"/><circle cx="17.2" cy="17.2" r="2"/>`,
  farm: `<path d="M12 21V9"/><path d="M12 9c-2.4 0-3.5-1.8-3.5-4 2.2 0 3.5 1.6 3.5 4Zm0 0c2.4 0 3.5-1.8 3.5-4-2.2 0-3.5 1.6-3.5 4Z"/><path d="M12 14c-2.4 0-3.5-1.8-3.5-4 2.2 0 3.5 1.6 3.5 4Zm0 0c2.4 0 3.5-1.8 3.5-4-2.2 0-3.5 1.6-3.5 4Z"/><path d="M12 19c-2.4 0-3.5-1.8-3.5-4 2.2 0 3.5 1.6 3.5 4Zm0 0c2.4 0 3.5-1.8 3.5-4-2.2 0-3.5 1.6-3.5 4Z"/>`,
  road: `<path d="M8 3 5 21M16 3l3 18"/><path d="M12 4v3M12 10.5v3M12 17v3"/>`,
  wake: `<path d="M4 15.5c4 1 11.500 0 16-3.500"/><path d="M8 14.500 9.500 10l3-2.500 3 1.500M9.500 10l3.500 1.500-.500 2.500"/><circle cx="13" cy="4.500" r="1.600"/><path d="M3 20c1.500-1 3-1 4.500 0s3 1 4.500 0 3-1 4.500 0 3 1 4.500 0"/>`,
  train: `<path d="M4 6h16l-1.5 3h-13Z"/><path d="M3 12h18"/><path d="M6 12v8M18 12v8M3 20h18"/><path d="M10.5 20v-5h3v5"/>`,
  bridge: `<path d="M2 12h20"/><path d="M4 12c2-4 5-6 8-6s6 2 8 6"/><path d="M7 12V8.3M12 12V6M17 12V8.3"/><path d="M2 17c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0"/>`,
  lamp: `<path d="M12 3v2"/><path d="M9.5 8.5a2.5 2.5 0 0 1 5 0c0 1.4-.8 2.2-1.5 3.2-.5.7-.8 1.3-.9 2.3h-1.2c-.1-1-.4-1.6-.9-2.3-.7-1-1.5-1.8-1.5-3.2Z"/><path d="M11 14h2v7h-2z"/><path d="M9 21h6"/>`,
  airport: `<path d="M10.5 3.5a1.5 1.5 0 0 1 3 0V9l7 4v2l-7-2v4.5l2.5 2V21L12 20l-4 1v-1.5l2.5-2V13l-7 2v-2l7-4Z"/>`,
  harbor: `<path d="M4 14h16l-2 5H6Z"/><path d="M7 14V8h3.5v6"/><path d="M12.5 14V6H18v8"/><path d="M3 19h18"/>`,
  tackle_shop: `<path d="M4 13c3-4 8-5 13-2 1.5.9 2.5 1.8 3 2-0.5.2-1.5 1.1-3 2-5 3-10 2-13-2Z"/><path d="M4 13 2 10v6l2-3Z"/><circle cx="15.5" cy="12.5" r="1"/><path d="M12 4v4a2 2 0 0 1-4 0"/>`,
  dike: `<path d="M2 18h20"/><path d="M3 18l4-8h10l4 8"/><path d="M7 10h10"/><path d="M2 15c2-1 3 1 5 0"/>`,
  lightning_rod: `<path d="M12 2v17"/><path d="M8 19h8"/><path d="M9 6l3-3 3 3"/><path d="M16 5l-3 5h3l-4 6"/>`,
  pier: `<path d="M2 13h16"/><path d="M5 13v6M10 13v6M15 13v6"/><circle cx="17.5" cy="8.5" r="3.5"/><path d="M17.5 5v7M14 8.5h7"/><path d="M2 19c2-1 4 1 6 0s4 1 6 0 4 1 6 0"/>`,
  // 0.143: a building (hall + chimney) with a small bolt, no longer just a bolt that reads like a cable.
  power: `<path d="M3 21V11l5 3v-3l5 3V5h3v16Z"/><path d="M3 21h18"/><path d="M18 8.5 16.6 12h2.2l-1.4 3.5"/>`,
  water: `<path d="M12 3s6 6.5 6 10.5a6 6 0 0 1-12 0C6 9.5 12 3 12 3Z"/><path d="M9.5 14a2.5 2.5 0 0 0 2.5 2.5"/>`,
  // 0.143: a cable with connection nodes, clearly a line and not a building.
  line: `<path d="M5 17c3-7 5-9 7-5s4 2 7-5"/><circle cx="4.5" cy="18" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19.5" cy="6" r="2"/>`,
  pipe: `<path d="M3 8h8a5 5 0 0 1 5 5v8"/><path d="M3 13h6a2 2 0 0 1 2 2v6"/>`,
  school: `<path d="M4 20V10l8-5 8 5v10"/><path d="M10 20v-5h4v5"/><circle cx="12" cy="10.5" r="1.5"/>`,
  university: `<path d="M3 9.5 12 5l9 4.5-9 4.5Z"/><path d="M7 11.5V16c1.5 1.5 3 2 5 2s3.5-.5 5-2v-4.5"/><path d="M21 9.5V15"/>`,
  tourism: `<path d="M4 20V10l8-6 8 6v10"/><path d="M9 20v-6h6v6"/><path d="M12 4v3"/><circle cx="12" cy="8.5" r="1.2"/>`,
  supermarket: `<path d="M3 9h18l-1.5-4.5h-15Z"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/><path d="M7 12h2M15 12h2"/>`,
  gasstation: `<path d="M4 20V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v14"/><path d="M3 20h13"/><rect x="6.5" y="7" width="6" height="4"/><path d="M15 10h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0v-6l-2-2"/>`,
  parking: `<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M10 17V7h3a3 3 0 0 1 0 6h-3"/>`,
  clinic: `<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>`,
  police: `<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6Z"/><path d="m9.5 12 1.8 1.8L15 10"/>`,
  fire: `<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-1.5 2-2 3.5-2 5-1-1-1.8-2-2-3.5C8 8.5 6 11.5 6 15a6 6 0 0 0 6 6Z"/>`,
  park: `<path d="M12 21v-5"/><path d="M12 16c-3.5 0-6-2.2-6-5.2C6 7 8.8 3.5 12 3.5S18 7 18 10.8c0 3-2.5 5.2-6 5.2Z"/><path d="M9 21h6"/>`,
  fill: `<path d="M3 19h18L14.5 8.5 12 12 8.5 7Z"/><path d="M5 19v2M19 19v2"/>`,
  flatten: `<path d="M3 14h18"/><path d="M5 14 8 8h3l2 4h3l3-6"/><path d="M4 17h16"/>`,
  raise: `<path d="M4 18h16"/><path d="M7 18V11h10v7"/><path d="M12 11V5M9.5 7.5 12 5l2.5 2.5"/>`,
  terrain: `<path d="M3 19h18"/><path d="M4 19 9.5 10l4 5 2.8-3.5L20 19"/><path d="M14.5 5v4.5M12.5 7 14.5 5l2 2"/>`,
  tf_raise: `<path d="M3 19h18"/><path d="M5 19c2-7 4-9 7-9s5 2 7 9"/><path d="M12 10V4M9.5 6.5 12 4l2.5 2.5"/>`,
  tf_lower: `<path d="M3 11h18"/><path d="M5 11c2 6 4 8 7 8s5-2 7-8"/><path d="M12 4v6M9.5 7.5 12 10l2.5-2.5"/>`,
  tf_flatten: `<path d="M3 14h18"/><path d="M4 10h16"/><path d="M8 6v4M16 6v4M6 18h12"/>`,
  tf_waterpit: `<path d="M3 10h4l2 8h6l2-8h4"/><path d="M7.5 14c1.5.9 3 .9 4.5 0s3-.9 4.5 0"/>`,
  tf_paint: `<path d="M15 4 20 9 10 19H5v-5Z"/><path d="M13 6l5 5"/><path d="M4 21h16"/>`,
  tf_peak: `<path d="M2 20 12 4l10 16Z"/><path d="m8.5 9.6 2.2 1.6L12 9.6l1.3 1.6 2.2-1.6"/>`,
  tf_ridge: `<path d="M2 19 7 8l4 4 4-6 7 13Z"/><path d="M7 8l2 11M15 6l1 13"/>`,
  tf_terrace: `<path d="M3 20h18"/><path d="M3 20v-4h5v-4h5V8h8"/>`,
  tf_smooth: `<path d="M3 17c4 0 5-8 9-8s5 8 9 8"/><path d="M5 5c2-1.4 4-1.4 6 0s4 1.4 6 0"/>`,
  bulldoze: `<path d="M3 13v-3h3l2-3h7v6"/><rect x="8" y="13" width="11" height="4" rx="1"/><path d="M3 10v5h5"/><circle cx="10" cy="19" r="2"/><circle cx="17" cy="19" r="2"/>`,
  wheel: `<circle cx="12" cy="10" r="6.5"/><circle cx="12" cy="10" r="1.2"/><path d="M12 3.5v13M5.5 10h13M7.4 5.4l9.2 9.2M16.6 5.4l-9.2 9.2"/><path d="M8.5 21 12 11l3.5 10M6.5 21h11"/>`,
  cityhall: `<path d="M3 20h18"/><path d="M5 20v-8h14v8"/><path d="M4 12l8-4 8 4"/><path d="M10 8V4.5h4V8"/><path d="M12 4.5V2.5M12 2.5h2.5"/><path d="M8 20v-5M12 20v-5M16 20v-5"/>`,
  tvtower: `<path d="M12 2v4"/><path d="M11 6h2v4h-2z"/><ellipse cx="12" cy="12" rx="4" ry="2.4"/><path d="M11 14.4 10 20h4l-1-5.6"/><path d="M7 21h10"/>`,
  civic: `<path d="M3 9 12 4l9 5"/><path d="M5 9v9M9.5 9v9M14.5 9v9M19 9v9"/><path d="M3 20h18"/>`,
  homes: `<path d="M3 12 9 6.5l6 5.5"/><path d="M5 10.5V19h8v-8.5"/><path d="M13 9.5 16.5 6 21 10v9h-8"/><path d="M8 19v-3.5h2V19"/>`,
  industry: `<path d="M3 20V12l5 3v-3l5 3V9h3V4h3v16Z"/><path d="M6.5 17.5h2M11 17.5h2"/><path d="M17.5 4c0-1 .8-1.6 1.7-1.6"/>`,
  trade: `<path d="M3 15h18l-2.5 4.5h-13Z"/><path d="M6 15v-4h5v4"/><path d="M12.5 15V8h5v7"/><path d="M14 8V5.5"/><path d="M2.5 21.5c1.5.8 3 .8 4.5 0s3-.8 4.5 0 3 .8 4.5 0 3-.8 4.5 0"/>`,
  landmark: `<path d="M12 2.5 14.6 8l6 .6-4.5 4 1.3 5.9L12 15.5l-5.4 3 1.3-5.9-4.5-4 6-.6Z"/>`,
  tools: `<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.3-.7-.7-2.3Z"/>`,
  zoo: `<ellipse cx="12" cy="16" rx="4.2" ry="3.6"/><ellipse cx="6.2" cy="10.6" rx="1.8" ry="2.3"/><ellipse cx="17.8" cy="10.6" rx="1.8" ry="2.3"/><ellipse cx="9.4" cy="6.4" rx="1.7" ry="2.3"/><ellipse cx="14.6" cy="6.4" rx="1.7" ry="2.3"/>`,
  tierpark: `<path d="M3 21V9.5L12 4l9 5.5V21"/><path d="M7 21v-7a5 5 0 0 1 10 0v7"/><path d="M3 21h18"/><circle cx="12" cy="9" r="1.2"/>`,
  zooSavanna: `<path d="M3 20h18"/><path d="M12 20v-8"/><path d="M5 11c2-2 12-2 14 0-3 1.4-11 1.4-14 0Z"/><path d="M12 12 9 9.5M12 12l3-2.5"/>`,
  zooForest: `<path d="M8 20v-3M16 20v-3"/><path d="M8 3 4 11h2.5L3.5 17h9L9.5 11H12Z"/><path d="M16 6l-3 6h2l-2.5 5h7L17 12h2Z"/>`,
  zooWater: `<path d="M3 15c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0"/><path d="M3 19c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0"/><path d="M7 12c1-3 4-5 7-4 1.6.5 2.6 1.6 3 3"/><circle cx="15.5" cy="8.6" r=".6"/>`,
  zooPolar: `<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>`,
  zooMeadow: `<path d="M3 20h18"/><path d="M4 20v-6M8 20v-6M12 20v-6M16 20v-6M20 20v-6"/><path d="M3 16h18"/><path d="M7 9c0-2.2 2.2-4 5-4s5 1.8 5 4-2.2 3-5 3-5-.8-5-3Z"/><path d="M15.5 7.2 17.5 5"/>`,
  utility: `<path d="M9 2 4 11h4l-1 7 6-9H9Z"/><path d="M17 9s3.5 3.8 3.5 6.2a3.5 3.5 0 0 1-7 0C13.5 12.8 17 9 17 9Z"/>`,
  ski: `<path d="M2 19 9 7l5 7 3-4 5 9Z"/><path d="M6 12.5 9 11l2.5 1.5"/>`,
  ski_lift: `<path d="M3 10 21 5"/><path d="M12 7.5v5"/><path d="M8.5 12.5h7v4h-7Z"/><path d="M7 18.5h10"/>`,
  ski_lodge: `<path d="M3 12 12 4l9 8"/><path d="M5 10.5V20h14v-9.5"/><path d="M10 20v-5h4v5"/>`,
  ski_rental: `<path d="M4 10 12 5l8 5v10H4Z"/><path d="M9 12v6M15 12v6"/>`,
  snow_cannon: `<path d="M5 19h14"/><path d="M9 19v-5"/><path d="M6 12l9-4 2 4-9 4Z"/><path d="M18 7h3M19 10h2"/>`,
  fp_kicker: `<path d="M3 19h18"/><path d="M4 19c5 0 9-4 13-11v11"/>`,
  fp_rail: `<path d="M3 19h18"/><path d="M5 11h14"/><path d="M7 11v8M17 11v8"/>`,
  fp_box: `<path d="M3 19h18"/><path d="M5 12h14v7H5Z"/><path d="M5 15h14"/>`,
  seaworld: `<path d="M3 13c3-5 9-6 13-1.500 1.500-1.500 3-2.500 5-3-.6 2-.6 5 0 7-2-.5-3.500-1.500-5-3-4 4.500-10 4-13 .5z"/><circle cx="8" cy="12" r=".9"/><path d="M3 20.500c2-1.300 4-1.300 6 0s4 1.300 6 0 4-1.300 6 0"/>`,
  skatepark: `<path d="M3 9.5c1 1.6 2 2 3.4 2h11.2c1.400 0 2.4-.4 3.4-2"/><circle cx="7.5" cy="15" r="2"/><circle cx="16.5" cy="15" r="2"/><path d="M7.5 11.5V13M16.5 11.5V13"/>`,
  bike: `<circle cx="5.500" cy="16.500" r="3.500"/><circle cx="18.500" cy="16.500" r="3.500"/><path d="M5.500 16.500 9 10h6l3.500 6.500M9 10l3 6h4M15 10l-1.500-4H17M6 9.500h4"/>`,
  sport: `<path d="M3 15.500c5 2.500 13 2.500 18-1"/><circle cx="8" cy="19" r="1.600"/><circle cx="16" cy="18.500" r="1.600"/><path d="m8 15 2.500-4 3.500 1 1.500 3M10.500 11 9 7.500l5-1 3 2"/><circle cx="12" cy="3.600" r="1.700"/>`,
  surf: `<path d="M3 18c2-9 7-13 12-13 3.500 0 6 2 6 5-2-2-5-2-6.500 0-1.500 2-.5 5 2.500 6"/><path d="M3 21c2-1.300 4-1.300 6 0s4 1.300 6 0 4-1.300 6 0"/>`,
  fp_pipe: `<path d="M3 8c0 8 4 11 9 11s9-3 9-11"/><path d="M3 8v11M21 8v11"/>`,
};

export function toolSvg(key: string, className = "tool-icon"): string {
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[key] ?? (key.startsWith("deco_") ? ICONS.park : ICONS.cottage)}</svg>`;
}

const ZONE_NEEDS = ["Straße daneben", "Strom", "Wasser"];
const CIVIC_NEEDS = ["Straße direkt daneben", "Strom & Wasser für volle Wirkung"];

const building = (tool: keyof typeof BUILDINGS, label: string, group: string, blurb: string, needs = ZONE_NEEDS): BuildItem => ({
  tool,
  label,
  name: BUILDINGS[tool].name,
  cost: BUILDINGS[tool].cost,
  woodCost: BUILDINGS[tool].woodCost,
  group,
  blurb,
  needs,
});

const service = (tool: ToolId, kind: number, label: string, needs: string[], blurb?: string, group?: string): BuildItem => {
  const info = SERVICE_INFO[kind];
  return { tool, label, name: info.name, cost: info.cost, woodCost: info.woodCost, blurb: blurb ?? info.blurb, needs, group };
};

/**
 * 0.198: Aufgeräumtes 5-Tab-Stadt-Baumenü (Hotkeys 1–5) — klar, flach, ohne Suchen auf iPhone 11 & Desktop:
 * 1. Stadt (Wohnen, Bildung, Gesundheit, Sicherheit, Baufirma, Rathaus)
 * 2. Wirtschaft (Gewerbe, Industrie, Rohstoffe)
 * 3. Versorgung (Kraftwerk, Wasserwerk, Leitung, Laterne)
 * 4. Verkehr (Straße, Parkplatz, Spedition, Hafen, Flughafen, Pier, Zäune & Mauern)
 * 5. Freizeit (Park, Erlebnispark, Tourismus, Wahrzeichen, Gelände & Abriss)
 */
const CUSTOM_RAIL_ITEM: BuildItem = {
  tool: "wake_custom_rail",
  label: "Custom Rail",
  name: "Custom Rail",
  cost: 0,
  group: "Frei platzieren",
  blurb: "Eigenes Traum-Rail mit Ankerpunkten, Höhen und Profilwahl (Vierkant, Rund, Schmal, Handrail, Dicke Tube, Riffeltube, Box). Auf Wasser mit Schwimmkörpern, an Land ohne.",
  needs: ["Wasser oder freies Land"],
};

const SHARED_BOARD_OBSTACLES: readonly BuildItem[] = [
  CUSTOM_RAIL_ITEM,
  ...WAKE_STREET_KINDS.map((kind): BuildItem => ({
    tool: kind as ToolId,
    label: SKATE_SHAPES[kind].name,
    name: SKATE_SHAPES[kind].name,
    cost: SKATE_SHAPES[kind].cost,
    group: "Frei platzieren",
    blurb: SKATE_SHAPES[kind].blurb + " Frei auf Wasser und Land.",
    needs: ["Wasser oder freies Land"],
  })),
  ...STREET_KINDS.map((kind): BuildItem => ({
    tool: `skate_${kind}`,
    label: SKATE_SHAPES[kind].name,
    name: SKATE_SHAPES[kind].name,
    cost: SKATE_SHAPES[kind].cost,
    group: "In der Stadt",
    blurb: SKATE_SHAPES[kind].blurb + " Auf Wasser schwimmend, an Land fest.",
    needs: ["Wasser oder freies Land"],
  })),
];

export const BUILD_MENU: BuildCategory[] = [
  {
    id: "city",
    label: "Stadt",
    icon: "homes",
    blurb: "Wohnhäuser, Bildung, Sicherheit, Gesundheit, Baufirma und Rathaus.",
    items: [
      building("cottage", "Haus", "Wohnen", "Platz für eine Familie. Günstiger Start für jede Siedlung."),
      { ...building("apartments", "Mehrfam.", "Wohnen", "Mehrere Familien auf einem Feld."), fromRank: 2 },
      { ...building("tower", "Hochhaus", "Wohnen", "Viele Einwohner auf kleiner Fläche."), fromRank: 4 },
      service("school", ServiceKind.School, "Schule", CIVIC_NEEDS, undefined, "Bildung"),
      { ...service("university", ServiceKind.University, "Uni", CIVIC_NEEDS, undefined, "Bildung"), fromRank: 3 },
      service("clinic", ServiceKind.Clinic, "Klinik", CIVIC_NEEDS, undefined, "Gesundheit"),
      service("police", ServiceKind.Police, "Polizei", CIVIC_NEEDS, undefined, "Sicherheit"),
      { ...service("fire", ServiceKind.Fire, "Feuerwehr", CIVIC_NEEDS, undefined, "Sicherheit"), fromRank: 2 },
      service("construction", ServiceKind.Construction, "Baufirma", ["Straße direkt daneben", "Bauarbeiter einstellen für Haus-Upgrades"], undefined, "Stadtbau"),
      { ...service("cityhall", ServiceKind.CityHall, "Rathaus", ["Rang Stadt", "Straße direkt daneben"], undefined, "Wahrzeichen"), fromRank: 4 },
      ...HOME_KINDS.map((kind): BuildItem => ({
        tool: `own_${kind.id}` as ToolId, own: `b_${kind.id}`, label: kind.name, name: kind.name, cost: kind.price, group: "Dein Zuhause",
        blurb: `${kind.blurb} Nur für dich: hineingehen, einrichten, Freunde einladen.`, needs: ["Freies Feld", "Keine Straße nötig", "Deine Taler"],
      })),
    ],
  },
  {
    id: "economy",
    label: "Wirtschaft",
    icon: "industry",
    blurb: "Gewerbe, Industrie und Rohstoffbetriebe für Jobs, Waren und Bauholz.",
    items: [
      building("shop", "Laden", "Gewerbe", "Kleines Gewerbe mit ersten Jobs. Profitiert von Farm- & Waren-Lieferungen."),
      { ...building("office", "Büro", "Gewerbe", "Mehr Jobs, gut für gebildete Bewohner."), fromRank: 2 },
      { ...building("mall", "Kaufhaus", "Gewerbe", "Großes Gewerbe mit vielen Stellen."), fromRank: 4 },
      service("supermarket", ServiceKind.Supermarket, "Supermarkt", CIVIC_NEEDS, "Versorgt Haushalte im Umkreis mit Grundnahrungsmitteln. Preis im Gebäudefenster einstellbar.", "Nahversorgung"),
      building("workshop", "Werkstatt", "Industrie", "Kleine Industrie, schafft einfache Jobs und Waren."),
      { ...building("factory", "Fabrik", "Industrie", "Mehr Industrie-Jobs und Waren. Holz & Stahl aus Speditionen geben +18 % Bonus."), fromRank: 2 },
      { ...building("plant", "Anlage", "Industrie", "Große Industrieanlage mit vielen Stellen."), fromRank: 4 },
      building("lumber", "Holzfäller", "Rohstoffe", "Liefert Holz für Gebäude & Fabriken. Mit Sägewerk +15 % für nahe Fabriken.", ["Straße daneben", "Bäume in der Nähe = mehr Ertrag", "Kein Holz nötig"]),
      building("farm", "Bauernhof", "Rohstoffe", "Liefert Lebensmittel für die Stadt & Gewerbe (+18 % per LKW).", ["Straße daneben", "Arbeiter", "Strom & Wasser = mehr Ertrag"]),
      building("mine", "Bergwerk", "Rohstoffe", "Fördert Erz & schmilzt Stahl für Fabriken, Achterbahnen & Export.", ["Straße daneben", "Arbeiter", "Ofen zum Einschmelzen"]),
      service("butcher", ServiceKind.Butcher, "Metzgerei", ["Am besten an einer Straße", "Liefert Stadt-Nahrung"], "Verarbeitet Wildfleisch aus der Jagd direkt zu Nahrung für deine Stadt.", "Wirtschaft"),
    ],
  },
  {
    id: "supply",
    label: "Versorgung",
    icon: "utility",
    blurb: "Strom, Wasser, Versorgungsleitungen und Straßenlaternen.",
    items: [
      service("power", ServiceKind.Power, "Gaskraftwerk", ["Freies Land", "danach Leitung ziehen"], undefined, "Strom"),
      service("windmill", ServiceKind.WindTurbine, "Windrad", ["Freies Land, am besten hoch oder am Meer", "danach Leitung ziehen"], undefined, "Strom"),
      service("solarpark", ServiceKind.SolarPark, "Solarpark", ["Freies Land", "danach Leitung ziehen"], undefined, "Strom"),
      service("waveplant", ServiceKind.WavePlant, "Wellenkraftwerk", ["Im Meer, bis 3 Felder vor der Küste", "Kabel zur nächsten Leitung (4 Felder) liegt von selbst"], undefined, "Strom"),
      service("hydroplant", ServiceKind.HydroPlant, "Wasserkraftwerk", ["In Fluss oder See, direkt am Ufer", "Kabel zur nächsten Leitung (4 Felder) liegt von selbst"], undefined, "Strom"),
      service("coalplant", ServiceKind.CoalPlant, "Kohlekraftwerk", ["Straße direkt daneben", "Bergwerk mit Kohle für volle Leistung", "Abstand zu Häusern"], undefined, "Strom"),
      service("battery", ServiceKind.Battery, "Batteriespeicher", ["Freies Land", "an Leitung oder versorgtes Haus"], undefined, "Strom"),
      service("water", ServiceKind.Water, "Wasserwerk", ["Freies Land", "danach Leitung ziehen"], undefined, "Wasser"),
      { tool: "line", label: "Leitung", name: "Versorgungsleitung", cost: COST.line, per: "pro Feld", group: "Netze", blurb: "Eine Leitung für Strom und Wasser — darf später direkt mit Häusern überbaut werden.", needs: ["Beginnt am Werk oder an einer Leitung"] },
      service("lamp", ServiceKind.Lamp, "Laterne", ["Auf Straße oder Leitung", "Leitet Strom weiter"], "Leuchtet nachts warm und hellt die Straße drumherum auf.", "Licht"),
    ],
  },
  {
    id: "transport",
    label: "Verkehr",
    icon: "road",
    blurb: "Straßen, Parkplätze, Spedition, Hafen, Flughafen und Pier, darunter Zäune und Mauern.",
    items: [
      { tool: "road", label: "Straße", name: "Straße", cost: COST.road, per: "pro Feld", group: "Straße", blurb: "Gerade oder mit einer rechtwinkligen Ecke ziehen. Über Wasser wird die Straße zur Brücke.", needs: ["Freies Land oder Wasser"] },
      { tool: "dirt", label: "Trampelpfad", name: "Trampelpfad", cost: COST.dirt, per: "pro Feld", group: "Straße", blurb: "Schmaler Erdweg für Felder, Waldrand und Dorf. Nur zu Fuß, keine Autos. Später zur Straße ausbauen, du zahlst nur den Unterschied.", needs: ["Freies Land"] },
      { tool: "avenue", label: "Allee", name: "Allee", cost: COST.avenue, per: "pro Feld", group: "Straße", blurb: "Die schönere Straße: Bäume, Blumenbeete, Laternen. Strom und Wasser laufen darunter mit, ganz ohne Masten. Auch über eine alte Straße ziehen, dann zahlst du nur den Unterschied.", needs: ["Freies Land, Wasser oder eine alte Straße"] },
      { tool: "train", label: "Einschienen­bahn", name: "Einschienenbahn", cost: TRAIN_STOP_COST * 2 + TRAIN_MODELS[0]!.price, per: "inkl. 2 Halte", group: "Bahn", blurb: "Linie frei auf die Karte setzen: Punkte tippen und ziehen, der Zug fährt über Häuser, Straßen und Wasser. Mitfahren oder selbst steuern.", needs: ["Zwei Haltestellen auf freiem Boden"] },
      service("parking", ServiceKind.Parking, "Parkplatz", ["Straße direkt daneben"], "Acht Stellplätze. Autos parken hier statt zu kreisen und zu hupen.", "Straße"),
      service("gasstation", ServiceKind.GasStation, "Tankstelle", CIVIC_NEEDS, "Versorgt Pendler & Straßenverkehr. Spritpreis im Gebäudefenster einstellbar.", "Kraftstoff"),
      service("logistics", ServiceKind.Logistics, "Spedition", ["Straße direkt daneben", "Fahrer im Infofenster einstellen"], undefined, "Logistik"),
      { ...service("harbor", ServiceKind.Harbor, "Hafen", ["Meeresküste", "Straße, Strom, Wasser"], "Direkt an die Meeresküste. Export-Ziel für Speditionen & Handel.", "Handel"), fromRank: 2 },
      { ...service("airport", ServiceKind.Airport, "Flughafen", ["Viel freie Fläche", "Straße, Strom, Wasser"], "Schneller Handel & Export-Ziel für Speditionen.", "Handel"), fromRank: 3 },
      { tool: "pier", label: "Pier", name: "Pier am Wellenstrand", cost: 1960, per: "je Länge", group: "Wege", blurb: "Holzsteg am Wellenstrand: Länge frei ziehen, mit Anglern, Bänken, Ständen & Riesenrad. Wellen laufen durch.", needs: ["Wellenstrand", "Länge ziehen"] },
      ...FENCE_KINDS.map((kind): BuildItem => ({ tool: `fence_${kind.id}`, label: kind.name, name: kind.name, cost: kind.cost, per: "pro Stück", group: kind.wall ? "Mauern" : "Zäune", blurb: `${kind.blurb} Ziehen wie eine Straße, auch am Gehweg entlang und um Häuser herum.`, needs: ["Land", "nicht auf der Straße"] })),
      { tool: "fence_tor", label: "Tor", name: "Tor", cost: FENCE_GATE_COST, group: "Zäune", blurb: "Einen fertigen Zaun oder eine Mauer antippen: Dort kommt ein offenes Tor hinein. Noch einmal antippen macht es wieder zu.", needs: ["Zaun oder Mauer"] },
    ],
  },
  {
    id: "leisure",
    label: "Freizeit",
    icon: "park",
    blurb: "Parks, Deko, Erlebnispark, Tourismus und Wahrzeichen.",
    items: [
      service("park", ServiceKind.Park, "Park", ["Straße direkt daneben"], undefined, "Freizeit"),
      { ...service("tierpark", ServiceKind.Tierpark, "Erlebnispark", ["3×3 Felder", "Straße an einer Seite", "Einmal pro Stadt"], undefined, "Freizeit"), fromRank: 2 },
      service("seaworld", ServiceKind.Seaworld, "Meereswelt", ["4 Fischarten gefangen", "3×3 Felder", "Straße an einer Seite"], undefined, "Freizeit"),
      service("tackle_shop", ServiceKind.TackleShop, "Angelladen", ["Freies Land oder Strand", "Keine Straße nötig"], "Fachgeschäft für bessere Angelköder (Taler) & Fangliste.", "Freizeit"),
    service("hunting_stand", ServiceKind.HuntingStand, "Hochsitz", ["Freies Land / Waldrand", "Keine Straße nötig"], "Zu Fuß besteigbar (E): bessere Übersicht & −55 % Witterung beim Jagen.", "Freizeit"),
      service("dike", ServiceKind.Dike, "Deich", ["Küste, Flussufer oder freies Land", "Keine Straße nötig"], "Schutzwall gegen Sturmflut und Hochwasser (4 Felder Schutzradius).", "Schutz"),
      service("lightning_rod", ServiceKind.LightningRod, "Blitzableiter", ["Freies Land", "Keine Straße nötig"], "Fängt Blitze im Umkreis von 6 Feldern ab und schützt Gebäude.", "Schutz"),
      { ...service("tourism", ServiceKind.Tourism, "Tourismus", CIVIC_NEEDS, "Bewohner hier ausbilden. Danach stehen sie als Reserve im Erlebnispark bereit.", "Freizeit"), fromRank: 3 },
      { ...service("wheel", ServiceKind.Wheel, "Riesenrad", ["Rang Kleinstadt", "Straße direkt daneben"], undefined, "Wahrzeichen"), fromRank: 3 },
      { ...service("tvtower", ServiceKind.Tower, "Fernsehturm", ["Rang Großstadt", "Straße direkt daneben"], undefined, "Wahrzeichen"), fromRank: 5 },
      service("deco_allotment", ServiceKind.DecoAllotment, "Schrebergarten", ["Freies Feld", "Keine Straße nötig"], undefined, "Deko"),
      service("deco_picnic", ServiceKind.DecoPicnic, "Picknickwiese", ["Freies Feld", "Keine Straße nötig"], undefined, "Deko"),
      service("deco_playground", ServiceKind.DecoPlayground, "Spielplatz", ["Freies Feld", "Keine Straße nötig"], undefined, "Deko"),
      service("deco_orchard", ServiceKind.DecoOrchard, "Obstwiese", ["Freies Feld", "Keine Straße nötig"], undefined, "Deko"),
      service("deco_pitch", ServiceKind.DecoPitch, "Bolzplatz", ["Freies Feld", "Keine Straße nötig"], undefined, "Deko"),
      service("deco_pingpong", ServiceKind.DecoPingPong, "Tischtennis", ["Freies Feld", "Keine Straße nötig"], undefined, "Deko"),
    ],
  },
  {
    id: "terrain",
    label: "Gelände",
    icon: "terrain",
    blurb: "Berge, Täler und Seen formen, Bäume roden und Boden malen.",
    items: [
      { tool: "tf_raise", picture: "tf_land", label: "Landschaft", name: "Landschaft formen", cost: 0, group: "Gelände", blurb: "Alles in einem Werkzeug: heben, graben, glätten, roden und Boden malen. Zum Wechseln Rechtsklick oder den Knopf neben den Pinselgrößen nehmen.", needs: ["Land oder Wasser"] },
    ],
  },
  {
    id: "ski",
    label: "Skigebiet",
    icon: "ski",
    blurb: "Liftanlage, Berghütte, Verleih, Schneekanonen & Funpark direkt am verschneiten Hang — inklusive Snowboard-Abfahrt!",
    items: [
      service("ski_lift", ServiceKind.SkiLift, "Liftanlage", ["Echter Berg & Hang", "Keine Straße nötig"], "Setz die erste Station, dann die zweite. Sessel, Gondel und mehr wählst du vor dem Bauen. Fertigen Lift antippen zum Snowboarden!", "Skigebiet"),
      service("ski_lodge", ServiceKind.SkiLodge, "Berghütte", ["Freies Land am Hang", "Keine Straße nötig"], "Alpines Chalet mit Après-Ski-Terrasse. Steigert Wintertourismus & Einnahmen.", "Skigebiet"),
      service("ski_rental", ServiceKind.SkiRental, "Verleih", ["Freies Land am Hang", "Keine Straße nötig"], "Snowboard- & Ski-Verleih mit Board-Racks an der Piste.", "Skigebiet"),
      service("snow_cannon", ServiceKind.SnowCannon, "Schneekanone", ["Freies Land am Hang", "Strom & Wasser für volle Leistung"], "Bläst Kunstschnee auf die Piste und hält die Schneehöhe hoch (Auto / Ein / Aus).", "Schneeanlage"),
      service("fp_kicker", ServiceKind.FunparkKicker, "Kicker", ["Auf der Piste drehbar (R)"], "Schnee-Sprungschanze für große Airs, 360°-Spins, Grabs und Backflips.", "Funpark"),
      service("fp_rail", ServiceKind.FunparkRail, "Rail", ["Auf der Piste drehbar (R)"], "Stahl-Rail für 50-50- und Boardslide-Grinds mit Kombo-Punkten.", "Funpark"),
      service("fp_box", ServiceKind.FunparkBox, "Funbox", ["Auf der Piste drehbar (R)"], "Breite Snowpark-Box für geschmeidige Grinds und Trick-Kombos.", "Funpark"),
      service("fp_pipe", ServiceKind.FunparkPipe, "Halfpipe", ["Auf der Piste drehbar (R)"], "Geschwungene Schnee-Pipe für gewaltige Airs und Backflips.", "Funpark"),
      CUSTOM_RAIL_ITEM,
    ],
  },
  {
    id: "skate",
    label: "Skaten",
    icon: "skatepark",
    blurb: "Ein ganzer Skatepark oder einzelne Rampen, Rails und Kanten überall in der Stadt.",
    items: [
      service("skatepark", ServiceKind.Skatepark, "Skatepark", ["4×4 freie Felder", "Nicht zu steil"], "Selbst mit dem Skateboard fahren und den Park Teil für Teil umbauen: Rampen, Bowl, Rails, Curbs, Treppe.", "Skatepark"),
      ...SHARED_BOARD_OBSTACLES,
    ],
  },
  {
    id: "bike",
    label: "Pitbike",
    icon: "bike",
    blurb: "Eigene Crossstrecke aus Erde: Absprünge, Tables, Steilkurven und Whoops. Auch mit dem BMX fahrbar.",
    items: [
      CUSTOM_RAIL_ITEM,
      ...DIRT_KINDS.map((kind): BuildItem => ({
        tool: `skate_${kind}`,
        label: SKATE_SHAPES[kind].name,
        name: SKATE_SHAPES[kind].name,
        cost: SKATE_SHAPES[kind].cost,
        group: "Crossstrecke",
        blurb: SKATE_SHAPES[kind].blurb,
        needs: ["Wiese, Parkplatz oder Straße"],
      })),
    ],
  },
  {
    id: "wake",
    label: "Wakeboard",
    icon: "wake",
    blurb: "Eigene Runden für das Boot. Kicker, Slider und Rails stehen frei auf dem Wasser und an Land.",
    items: [
      { tool: "wake_route", label: "Bootsstrecke", name: "Bootsstrecke", cost: 0, group: "Strecke", blurb: "Punkte aufs Wasser setzen und ziehen, das Boot fährt genau diese Runde. Mit Namen, für alle in der Stadt.", needs: ["Offenes Wasser"] },
      { tool: "wake_cable", label: "Wakeboard-Anlage", name: "Wakeboard-Anlage", cost: 5000, group: "Strecke", blurb: "Masten aufs Wasser setzen, das Seil zieht dich im Kreis. Besucher zahlen Eintritt. Der Preis hängt von Masten und Seillänge ab.", needs: ["Offenes Wasser"] },
      ...SHARED_BOARD_OBSTACLES,
    ],
  },
  {
    id: "surf",
    label: "Surfen",
    icon: "surf",
    blurb: "Riffe umbauen: an jedem Strand die Welle aussuchen, für alle in der Stadt.",
    items: ([
      ["Korallenriff", "Von allem etwas, dazu eine kurze Tube."],
      ["Skelettbucht", "Endlose Tubes, hoch und schnell."],
      ["Tube-Riff", "Zwei Tubes mit einer Wand dazwischen."],
      ["Lange Wand", "Sanft und lang, gut für den Anfang."],
      ["Monsterriff", "Riesige Wellen, nur für Mutige."],
    ] as const).map(([name, blurb], i): BuildItem => ({ tool: `reef_${i}` as ToolId, label: name, name, cost: REEF_COST, group: "Riff", blurb, needs: ["Ein Strand mit Wellen"] })),
  },
];

/** Palette hotkeys by position (event.key, so Z works on German and US layouts). */
export const PALETTE_KEYS = ["r", "t", "z", "u", "i", "o"];

const money = new Intl.NumberFormat("de-DE");

/** Soft hyphens so long names break cleanly on the narrow cards. */
const BREAKS: Record<string, string> = {
  Mehrfamilienhaus: "Mehr\u00adfamilien\u00adhaus", Versorgungsleitung: "Versorgungs\u00adleitung", Holzfällerhütte: "Holzfäller\u00adhütte", Einschienenbahn: "Einschienen\u00adbahn",
  Tourismuszentrum: "Tourismus\u00adzentrum", Schrebergarten: "Schreber\u00adgarten", Picknickwiese: "Picknick\u00adwiese", Fernsehturm: "Fernseh\u00adturm", Tischtennis: "Tisch\u00adtennis", Industrieanlage: "Industrie\u00adanlage", Straßenlaterne: "Straßen\u00adlaterne", Schneekanone: "Schnee\u00adkanone",
};

function cardName(name: string): string {
  return BREAKS[name.replace(/\u00ad/g, "")] ?? name;
}

/** What the card "Landschaft" holds: reached through its wheel and the search, without cards of their own. */
export const LAND_TOOLS: BuildItem[] = [
  { tool: "tf_raise", label: "Heben", name: "Erde anheben", cost: 0, group: "Terraforming", blurb: "Ziehen zum Aufschütten von Hügeln, Rampen und Wällen mit natürlicher Böschung. Macht auch im Meer neues Land.", needs: ["Land oder Wasser"] },
  { tool: "tf_peak", label: "Spitze", name: "Bergspitze", cost: 0, group: "Terraforming", blurb: "Zieht einen spitzen Gipfel mit steilen Flanken hoch. Mit großem Pinsel beginnen, mit kleinem die Spitze formen.", needs: ["Freies Land"] },
  { tool: "tf_ridge", label: "Grat", name: "Berggrat", cost: 0, group: "Terraforming", blurb: "Am Gipfel ansetzen und ziehen: Der Grat hält die Höhe vom Startpunkt und fällt zu beiden Seiten steil ab.", needs: ["Freies Land"] },
  { tool: "tf_terrace", label: "Terrasse", name: "Terrassen", cost: 0, group: "Terraforming", blurb: "Macht aus einem Hang breite Stufen, 6 Meter hoch.", needs: ["Freies Land"] },
  { tool: "tf_smooth", label: "Glätten", name: "Gelände glätten", cost: 0, group: "Terraforming", blurb: "Nimmt Buckel und Kanten weg, der Berg behält seine Form.", needs: ["Freies Land"] },
  { tool: "tf_lower", label: "Senken", name: "Erde graben", cost: 0, group: "Terraforming", blurb: "Gräbt Erde ab und legt automatisch Erde-, Sand- und Felsschichten frei.", needs: ["Freies Land"] },
  { tool: "tf_flatten", label: "Planieren", name: "Gelände planieren", cost: 0, group: "Terraforming", blurb: "Macht das Gelände flach, auf der Höhe vom Startpunkt.", needs: ["Freies Land"] },
  { tool: "tf_waterpit", label: "Wassergrube", name: "Wassergrube ausheben", cost: 0, group: "Terraforming", blurb: "Hebt einen Teich oder Kanal bis unter den Wasserspiegel aus.", needs: ["Freies Land"] },
  { tool: "tf_paint", label: "Boden malen", name: "Bodenschicht malen", cost: 0, group: "Terraforming", blurb: "Bemalt das Terrain direkt mit Gras, Erde, Sand oder Fels.", needs: ["Land"] },
  { tool: "tf_clear", label: "Roden", name: "Roden", cost: 0, group: "Terraforming", blurb: "Nimmt Bäume, Steine und Gestrüpp weg. Der Boden bleibt, wie er ist.", needs: ["Land"] },
  { tool: "tf_grow", label: "Bewachsen", name: "Bewachsen lassen", cost: 0, group: "Terraforming", blurb: "Lässt auf gerodeten Flächen wieder Bäume, Steine und Gestrüpp wachsen.", needs: ["Gerodetes Land"] },
  { tool: "bulldoze", label: "Abriss", name: "Abriss", cost: 0, group: "Gelände", blurb: "Felder abreißen (ziehen geht auch). Gebäude geben einen Teil der Kosten zurück.", needs: [] },
];

/** The card a tool belongs to: all terrain brushes share one. */
export function cardOf(tool: ToolId): ToolId {
  return tool.startsWith("tf_") ? "tf_raise" : tool;
}

const TAB_KEY = "cityline-build-tab";

function loadTab(): BuildCategoryId {
  try {
    const raw = localStorage.getItem(TAB_KEY);
    if (raw && BUILD_MENU.some((entry) => entry.id === raw)) return raw as BuildCategoryId;
  } catch {
    // Storage can be blocked; fall back to the first tab.
  }
  return "city";
}

export function categoryOf(tool: ToolId): BuildCategory | null {
  return BUILD_MENU.find((category) => category.items.some((item) => item.tool === cardOf(tool))) ?? null;
}

export interface BuildMenu {
  /** Keeps the active tab and detail in sync with the current tool. */
  showTool: (tool: ToolId) => void;
  /** Marks tools as locked (e.g. landmarks below the needed rank); null unlocks. */
  setLocked: (locks: Partial<Record<ToolId, string | null>>) => void;
  /**
   * Free-city rank gates advanced tiles. Pass levelMode true in Level-Modus so every building stays available.
   */
  setUnlock: (rank: number, levelMode?: boolean) => void;
  /** How many of each stand in the city, as a small "×3" on the card. */
  setHave: (count: (tool: ToolId) => number) => void;
  /** Why a tool is still closed, or null. */
  lockOf: (tool: ToolId) => string | null;
  /** Hotkey 1–6: open that category's palette (toggles if already open). */
  selectCategory: (index: number) => void;
  /** Hotkey inside the open palette; returns the tool or null. */
  paletteTool: (key: string) => ToolId | null;
  /** Whether the palette is open (for hotkeys). */
  paletteOpen: () => boolean;
}

function itemUnlocked(item: BuildItem, rank: number, levelMode: boolean): boolean {
  if (levelMode) return true;
  return (item.fromRank ?? 0) <= rank;
}

export function mountBuildMenu(tabsHost: HTMLElement, gridHost: HTMLElement): BuildMenu {
  let active = loadTab();
  let lastSport: BuildCategoryId = isSport(active) ? active : "skate";
  let open = true;
  let current: ToolId = "inspect";
  let unlockRank = 0;
  let tipTimer = 0;
  let levelMode = false;
  const locked = new Map<ToolId, string>();
  const itemByTool = new Map<ToolId, { item: BuildItem; category: BuildCategory; button: HTMLButtonElement }>();
  const tabs = new Map<BuildCategoryId, HTMLButtonElement>();
  const panels = new Map<BuildCategoryId, HTMLElement>();
  const rail = tabsHost.closest<HTMLElement>("#rail") ?? document.body;

  // Floating tooltip (desktop hover / keyboard focus).
  const tip = document.createElement("div");
  tip.id = "build-tip";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  rail.append(tip);

  /** What the city still needs before this building opens, or null once it is open. */
  const rankLock = (item: BuildItem): string | null => {
    if (itemUnlocked(item, unlockRank, levelMode)) return null;
    const rank = RANKS[item.fromRank ?? 0];
    return rank ? `Ab Rang ${rank.name} (${rank.at} Einwohner)` : null;
  };

  const chips = (item: BuildItem) => {
    const lock = rankLock(item) ?? locked.get(item.tool);
    const list = lock ? [lock, ...item.needs] : item.needs;
    return [...new Set(list)].map((need, index) => `<span class="need${lock && index === 0 ? " lock" : ""}">${escapeHtml(need)}</span>`).join("");
  };

  /** Card price: money first, the wood it needs on its own line. */
  const paintCost = (host: Element, item: BuildItem) => {
    if (item.own) {
      const mine = wallet.owns(item.own);
      host.innerHTML = mine ? "<b>gehört dir</b>" : `<b><span class="coins">${money.format(item.cost)}</span></b>`;
      return;
    }
    const euro = item.cost > 0 ? `${money.format(item.cost)} €` : "kostenlos";
    host.innerHTML = `<b>${euro}</b>${item.woodCost ? `<small>${item.woodCost} Holz</small>` : item.per ? `<small>${escapeHtml(item.per)}</small>` : ""}`;
  };

  const costText = (item: BuildItem) => {
    if (item.own) return wallet.owns(item.own) ? "Gehört dir schon, Aufstellen ist frei" : `${money.format(item.cost)} Taler, du hast ${money.format(wallet.coins)}`;
    const euro = item.cost > 0 ? `${money.format(item.cost)} €${item.per ? ` ${item.per}` : ""}` : "kostenlos";
    return item.woodCost && item.woodCost > 0 ? `${euro} · ${item.woodCost} Holz` : euro;
  };
  // Bought or earned: the prices in Taler follow
  wallet.watch(() => {
    for (const { item, button } of itemByTool.values()) if (item.own && !button.hasAttribute("data-rank")) paintCost(button.querySelector(".build-item-cost")!, item);
  });
  const showTip = (tool: ToolId) => {
    const entry = itemByTool.get(tool);
    if (!entry) return;
    const { item, button } = entry;
    const index = entry.category.items.indexOf(item);
    const key = PALETTE_KEYS[index];
    tip.innerHTML = `<div class="tip-head"><b>${escapeHtml(item.name)}</b>${key ? `<kbd>${key.toUpperCase()}</kbd>` : ""}</div><span class="tip-cost">${escapeHtml(costText(item))}</span><p>${escapeHtml(item.blurb)}</p>${item.needs.length || locked.has(item.tool) ? `<div class="build-needs"><small>Braucht</small>${chips(item)}</div>` : ""}`;
    tip.hidden = false;
    const railRect = rail.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    const width = tip.offsetWidth;
    let left = rect.left - railRect.left + rect.width / 2 - width / 2;
    left = Math.max(4, Math.min(railRect.width - width - 4, left));
    tip.style.left = `${left}px`;
    tip.style.bottom = `${railRect.bottom - rect.top + 8}px`;
  };
  const hideTip = () => {
    tip.hidden = true;
  };

  const visibleItems = (category: BuildCategory): BuildItem[] =>
    category.items.filter((item) => itemUnlocked(item, unlockRank, levelMode));

  const paintUnlock = () => {
    for (const category of BUILD_MENU) {
      const visible = visibleItems(category);
      const panel = panels.get(category.id);
      const tab = tabs.get(category.id);
      if (panel) {
        panel.dataset.count = String(category.items.length);
        let keyIndex = 0;
        for (const item of category.items) {
          const entry = itemByTool.get(item.tool);
          if (!entry) continue;
          const on = itemUnlocked(item, unlockRank, levelMode);
          // Later buildings stay in sight with a lock: a missing harbour looked like a bug
          const cost = entry.button.querySelector(".build-item-cost");
          if (cost && on) paintCost(cost, item);
          else if (cost) {
            const rank = RANKS[item.fromRank ?? 0];
            cost.innerHTML = `<span>${rank?.name ?? ""}</span><span>ab ${rank?.at ?? 0} Einw.</span>`;
          }
          entry.button.toggleAttribute("data-rank", !on);
          entry.button.setAttribute("aria-disabled", String(!on));
          const keySlot = entry.button.querySelector(".build-item-key");
          if (!on) {
            if (keySlot) keySlot.textContent = "";
            entry.button.setAttribute("aria-label", `${item.name}, noch gesperrt. ${rankLock(item) ?? ""}`);
            continue;
          }
          const key = PALETTE_KEYS[keyIndex];
          keyIndex += 1;
          if (keySlot) keySlot.textContent = key ? key.toUpperCase() : "";
          entry.button.setAttribute(
            "aria-label",
            `${item.name}, ${item.own ? costText(item) : item.cost > 0 ? `${money.format(item.cost)} €` : "kostenlos"}${key ? `, Taste ${key.toUpperCase()}` : ""}`,
          );
        }
      }
      if (tab) {
        tab.hidden = visible.length === 0;
        // Hotkey labels stay 1..n over visible tabs only — refreshed in paintTabs.
      }
    }
    if (tabs.get(active)?.hidden) {
      const next = BUILD_MENU.find((category) => !tabs.get(category.id)?.hidden);
      if (next) active = next.id;
    }
  };

  /** The tabs in their row, left to right. */
  const shownTabs = (): { id: TabId; label: string; button: HTMLButtonElement }[] => {
    const own = BUILD_MENU.filter((category) => !isSport(category.id) && !tabs.get(category.id)?.hidden).map((category) => ({ id: category.id as TabId, label: category.label, button: tabs.get(category.id)! }));
    return SPORTS.some((id) => !tabs.get(id)?.hidden) ? [...own, { id: "sport", label: "Sport", button: sportTab }] : own;
  };
  const selectTab = (id: TabId, toggle = false) => select(id === "sport" ? lastSport : id, toggle);

  const paintTabs = () => {
    paintUnlock();
    sportTab.hidden = SPORTS.every((id) => tabs.get(id)?.hidden);
    shownTabs().forEach(({ button, label }, index) => {
      const key = button.querySelector(".tab-key");
      if (key) key.textContent = String(index + 1);
      button.title = `${label} (Taste ${index + 1})`;
    });
    const sport = isSport(active);
    sports.hidden = !sport;
    sportTab.classList.toggle("active", sport && open);
    sportTab.setAttribute("aria-selected", String(sport && open));
    sportTab.setAttribute("aria-expanded", String(sport && open));
    sportTab.tabIndex = sport ? 0 : -1;
    for (const [id, tab] of tabs) {
      const on = id === active && open;
      tab.classList.toggle("active", on);
      tab.setAttribute("aria-selected", String(on));
      tab.setAttribute("aria-expanded", String(on));
      tab.tabIndex = id === active ? 0 : -1;
    }
    for (const [id, panel] of panels) panel.hidden = id !== active || Boolean(tabs.get(id)?.hidden);
    gridHost.dataset.category = active;
    rail.dataset.palette = open ? "open" : "closed";
  };

  const select = (id: BuildCategoryId, toggle = false) => {
    if (toggle && id === active) open = !open;
    else open = true;
    active = id;
    if (isSport(id)) lastSport = id;
    try {
      localStorage.setItem(TAB_KEY, id);
    } catch {
      // Remembering the tab is optional.
    }
    hideTip();
    paintTabs();
  };

  const sports = document.createElement("div");
  sports.className = "build-subs";
  sports.setAttribute("role", "tablist");
  sports.setAttribute("aria-label", "Sportarten");
  gridHost.append(sports);
  const sportTab = document.createElement("button");
  sportTab.type = "button";
  sportTab.className = "build-tab";
  sportTab.id = "build-tab-sport";
  sportTab.setAttribute("role", "tab");
  sportTab.innerHTML = `<span class="tab-glyph">${toolSvg("sport", "tab-icon")}</span><span class="tab-label">Sport</span><kbd class="tab-key"></kbd>`;
  sportTab.addEventListener("click", () => select(lastSport, true));
  const walkTabs = (event: KeyboardEvent, row: readonly TabId[], at: TabId, go: (id: TabId) => HTMLElement | undefined) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const index = row.indexOf(at);
    if (index >= 0) go(row[(index + (event.key === "ArrowRight" ? 1 : -1) + row.length) % row.length]!)?.focus();
  };
  const walkMain = (event: KeyboardEvent) => walkTabs(event, shownTabs().map((tab) => tab.id), tabOf(active), (id) => {
    selectTab(id);
    return shownTabs().find((tab) => tab.id === id)?.button;
  });
  sportTab.addEventListener("keydown", walkMain);

  BUILD_MENU.forEach((category) => {
    const sport = isSport(category.id);
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = sport ? "build-sub" : "build-tab";
    tab.id = `build-tab-${category.id}`;
    tab.dataset.category = category.id;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", `build-panel-${category.id}`);
    tab.innerHTML = `<span class="tab-glyph">${toolSvg(category.icon, "tab-icon")}</span><span class="tab-label"></span>${sport ? "" : '<kbd class="tab-key"></kbd>'}`;
    tab.querySelector(".tab-label")!.textContent = category.label;
    tab.addEventListener("click", () => select(category.id, !sport));
    tab.addEventListener("keydown", (event) => {
      if (!sport) return walkMain(event);
      walkTabs(event, SPORTS.filter((id) => !tabs.get(id)?.hidden), active, (id) => {
        selectTab(id);
        return tabs.get(id as BuildCategoryId);
      });
    });
    tabs.set(category.id, tab);
    if (!sport) tabsHost.append(tab);

    const panel = document.createElement("div");
    panel.className = "build-grid";
    panel.id = `build-panel-${category.id}`;
    panel.dataset.category = category.id;
    panel.dataset.count = String(category.items.length);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    category.items.forEach((item, itemIndex) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "build-item";
      button.dataset.tool = item.tool;
      if (item.group) button.dataset.group = item.group;
      const key = PALETTE_KEYS[itemIndex];
      button.setAttribute("aria-label", `${item.name}, ${item.own ? costText(item) : item.cost > 0 ? `${money.format(item.cost)} €` : "kostenlos"}${key ? `, Taste ${key.toUpperCase()}` : ""}`);
      button.innerHTML = `<img class="build-item-bild" src="${BASE_URL}karten/${item.picture ?? item.tool}.webp" alt="" width="80" height="80" loading="lazy" decoding="async" draggable="false"><span class="build-item-label"></span><em class="build-item-cost"></em>${key ? `<kbd class="build-item-key">${key.toUpperCase()}</kbd>` : ""}`;
      button.querySelector(".build-item-label")!.textContent = cardName(item.label ?? item.name);
      paintCost(button.querySelector(".build-item-cost")!, item);
      itemByTool.set(item.tool, { item, category, button });
      button.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "mouse") return;
        showTip(item.tool);
      });
      button.addEventListener("pointerleave", (event) => {
        if (event.pointerType !== "mouse") return;
        hideTip();
      });
      button.addEventListener("blur", hideTip);
      let pressTimer = 0;
      let longPressed = false;
      button.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse") return;
        longPressed = false;
        window.clearTimeout(pressTimer);
        pressTimer = window.setTimeout(() => {
          longPressed = true;
          showTip(item.tool);
          button.classList.add("peek");
        }, 420);
      });
      const endPress = () => {
        window.clearTimeout(pressTimer);
        button.classList.remove("peek");
        if (longPressed) window.setTimeout(hideTip, 1600);
      };
      button.addEventListener("pointerup", endPress);
      button.addEventListener("pointercancel", endPress);
      button.addEventListener("contextmenu", (event) => event.preventDefault());
      // A long press only previews; capture runs before the HUD's tool click handler.
      button.addEventListener("click", (event) => {
        hideTip();
        const closed = rankLock(item) !== null;
        if (!longPressed && !closed) return;
        if (closed) {
          showTip(item.tool);
          window.clearTimeout(tipTimer);
          tipTimer = window.setTimeout(hideTip, 2600);
        }
        longPressed = false;
        event.preventDefault();
        event.stopImmediatePropagation();
      }, { capture: true });
      panel.append(button);
    });
    panels.set(category.id, panel);
    gridHost.append(panel);
  });
  sports.append(...SPORTS.map((id) => tabs.get(id)!));
  tabsHost.append(sportTab);
  tabsHost.setAttribute("role", "tablist");
  tabsHost.setAttribute("aria-label", "Baukategorien");
  paintTabs();
  // The status footer sits right above the bottom toolbar on desktop.
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => {
      document.body.style.setProperty("--rail-h", `${Math.round(rail.offsetHeight)}px`);
    }).observe(rail);
  }

  return {
    showTool(tool) {
      if (tool === current) return;
      current = tool;
      const entry = itemByTool.get(cardOf(tool));
      if (entry && entry.category.id !== active) select(entry.category.id);
    },
    setLocked(locks) {
      for (const [tool, reason] of Object.entries(locks) as [ToolId, string | null][]) {
        const entry = itemByTool.get(tool);
        if (!entry) continue;
        if (reason) {
          locked.set(tool, reason);
          entry.button.dataset.locked = "on";
        } else {
          locked.delete(tool);
          delete entry.button.dataset.locked;
        }
      }
    },
    setHave(count) {
      for (const button of rail.querySelectorAll<HTMLElement>(".build-item[data-tool]")) {
        const n = count(button.dataset.tool as ToolId);
        if (n > 0) button.dataset.have = String(n);
        else delete button.dataset.have;
      }
    },
    lockOf(tool) {
      const entry = itemByTool.get(tool);
      return entry ? rankLock(entry.item) ?? locked.get(tool) ?? null : null;
    },
    setUnlock(rank, inLevel = false) {
      const nextRank = Math.max(0, Math.floor(rank));
      if (nextRank === unlockRank && inLevel === levelMode) return;
      unlockRank = nextRank;
      levelMode = inLevel;
      paintTabs();
    },
    selectCategory(index) {
      const tab = shownTabs()[index];
      if (tab) selectTab(tab.id, true);
    },
    paletteTool(key) {
      if (!open) return null;
      const index = PALETTE_KEYS.indexOf(key.toLowerCase());
      if (index < 0) return null;
      const category = BUILD_MENU.find((entry) => entry.id === active);
      if (!category) return null;
      return visibleItems(category)[index]?.tool ?? null;
    },
    paletteOpen() {
      return open;
    },
  };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch);
}
