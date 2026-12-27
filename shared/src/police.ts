import { cellsWith } from "./cells.ts";
import { ServiceKind, type CityState } from "./types.ts";

/** Number of active patrol units each Police station can dispatch simultaneously. */
export const POLICE_UNITS_PER_STATION = 2;

export interface PoliceCapacity {
  stations: number;
  stationCells: number[];
  totalUnits: number;
}

export interface PoliceIncidentStatus {
  activeAccidents: number;
  activeParkCalls: number;
  waitingIncidents: number;
  overloaded: boolean;
  noStation: boolean;
}

/** All built Police stations in the city. */
export function policeStations(city: CityState): number[] {
  const cells: number[] = [];
  for (const i of cellsWith(city.services, ServiceKind.Police)) {
    cells.push(i);
  }
  return cells;
}

/** Current city police capacity (stations × patrol units per station). */
export function policeCapacity(city: CityState): PoliceCapacity {
  const stationCells = policeStations(city);
  const stations = stationCells.length;
  return {
    stations,
    stationCells,
    totalUnits: stations * POLICE_UNITS_PER_STATION,
  };
}

/** Compute incident overload / missing-station status for badges and the feedback board. */
export function evaluatePoliceStatus(
  city: CityState,
  activeAccidents: number,
  activeParkCalls: number,
  waitingIncidents: number,
  cap: PoliceCapacity = policeCapacity(city),
): PoliceIncidentStatus {
  const totalDemand = activeAccidents + activeParkCalls + waitingIncidents;
  const noStation = cap.stations === 0 && totalDemand > 0;
  const overloaded = cap.stations > 0 && (waitingIncidents > 0 || activeAccidents + activeParkCalls > cap.totalUnits);
  return {
    activeAccidents,
    activeParkCalls,
    waitingIncidents,
    overloaded,
    noStation,
  };
}
