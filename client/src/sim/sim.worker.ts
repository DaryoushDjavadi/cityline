import { buildMeta, createCity, createShowTown, packCells, stepSimulation, writeCity, type SimMeta } from "../../../shared/src/index.ts";

const city = createCity();
let generation = 1;
let running = true;

interface ResetMessage {
  t: "reset";
  generation: number;
  cells: Uint8Array;
  meta: SimMeta;
  running: boolean;
}

const scope = self as DedicatedWorkerGlobalScope;

/** 0.137: game speed (0 = Pause, 0.5, 1, 2): steps per 500 ms tick, accumulated. */
let speed = 1;
let credit = 0;

let stormRepairAck = 0;

scope.onmessage = (event: MessageEvent<ResetMessage | { t: "speed"; speed: number } | { t: "town"; id: string } | { t: "stormRepair"; seq: number; cost: number }>) => {
  if (event.data?.t === "town") {
    // Building a whole example city takes seconds on a phone; here it does not stop the picture.
    let town = null;
    try {
      town = createShowTown(event.data.id);
    } catch (error) {
      console.error("Fertige Stadt konnte nicht gebaut werden", error);
    }
    scope.postMessage({ t: "town", id: event.data.id, town });
    return;
  }
  if (event.data?.t === "speed") {
    speed = Math.max(0, Math.min(2, Number(event.data.speed) || 0));
    if (speed === 0) credit = 0;
    return;
  }
  if (event.data?.t === "stormRepair") {
    city.funds -= event.data.cost;
    stormRepairAck = event.data.seq;
    return;
  }
  if (event.data?.t !== "reset") return;
  generation = event.data.generation;
  running = event.data.running;
  writeCity(city, event.data.cells, event.data.meta);
};

setInterval(() => {
  if (!running) return;
  const stamp = generation;
  credit = Math.min(4, credit + speed);
  if (credit < 1) return;
  while (credit >= 1) {
    credit -= 1;
    stepSimulation(city);
  }
  const cells = packCells(city);
  // Transfer instead of structured-clone copy of the cell buffer.
  scope.postMessage({
    t: "tick",
    generation: stamp,
    cells,
    meta: buildMeta(city),
    ...(stormRepairAck > 0 ? { stormRepairAck } : {}),
  }, [cells.buffer]);
}, 500);
