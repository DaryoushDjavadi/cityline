/** Fires, injured people and thieves: when they come, what they cost, what stopping them brings. */
import { applyCommand, createShowTown, CALL_INFO, cleanCalls, createCity, isRoad, parseCommand, populationOf, ServiceKind, crewPlan, crewPose, SHOW_TOWNS, stepCalls, type CityState } from "../shared/src/index.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, more: unknown = ""): void => {
  if (ok) passed += 1;
  else { failed += 1; console.error(`FEHLER ${name}`, more); }
};
const ready = createShowTown(SHOW_TOWNS[0]!.id);
delete ready.relaxed;
const town = (): CityState => structuredClone(ready);
const run = (city: CityState, ticks: number): void => { for (let i = 0; i < ticks; i += 1) { city.tick += 1; stepCalls(city, populationOf); } };

{
  const empty = createCity(5);
  run(empty, 9000);
  check("leere Stadt: nie etwas", (empty.progress?.calls?.list.length ?? 0) === 0 && !empty.progress?.calls?.last);
}
{
  const city = town();
  let begun = 0;
  let seen = 0;
  const kinds = new Set<string>();
  for (let i = 0; i < 60_000; i += 1) {
    run(city, 1);
    const list = city.progress!.calls?.list ?? [];
    if (list.length > 0 && list[0]!.id !== seen) { seen = list[0]!.id; begun += 1; kinds.add(list[0]!.kind); }
    if (list.length > 1) check("nie zwei auf einmal", false);
  }
  check("etwa alle zwanzig Minuten", begun >= 19 && begun <= 30, begun);
  check("alle drei Arten", kinds.size === 3, [...kinds]);
}
{
  const city = town();
  for (let i = 0; i < city.services.length; i += 1) if (city.services[i] === ServiceKind.Fire) city.services[i] = ServiceKind.None;
  check("Einsatz gerufen", applyCommand(city, { type: "call", call: { act: "start", kind: "fire" } }).ok);
  const call = city.progress!.calls!.list[0]!;
  check("Übung", call.drill === true && city.levels[call.cell]! > 0);
  check("kein zweiter derselben Art", !applyCommand(city, { type: "call", call: { act: "start", kind: "fire" } }).ok);
  const funds = city.funds;
  delete call.drill;
  run(city, CALL_INFO.fire.ticks + 1);
  check("ohne Wache kleiner Schaden", city.progress!.calls!.last?.how === "lost" && funds - city.funds === CALL_INFO.fire.loss && city.levels[call.cell]! > 0, city.progress!.calls);
  city.services[0] = ServiceKind.Fire;
  applyCommand(city, { type: "call", call: { act: "start", kind: "fire" } });
  delete city.progress!.calls!.list[0]!.drill;
  const before = city.funds;
  run(city, CALL_INFO.fire.ticks + 1);
  check("mit Wache nichts verloren", city.progress!.calls!.last?.how === "crew" && city.funds === before);
}
{
  const city = town();
  applyCommand(city, { type: "call", call: { act: "start", kind: "fire" } });
  const call = city.progress!.calls!.list[0]!;
  delete call.drill;
  city.funds = 10_000;
  check("fertig melden löscht nicht", !applyCommand(city, { type: "call", call: { act: "done", id: call.id } }).ok);
  let hits = 0;
  while (city.progress!.calls!.list.length > 0 && hits < 50) { applyCommand(city, { type: "call", call: { act: "hose", id: call.id, amount: 10 } }); hits += 1; }
  check("gelöscht nach zehn Güssen", hits === 10 && city.progress!.calls!.last?.how === "player" && city.funds === 10_000 + CALL_INFO.fire.pay, hits);
  applyCommand(city, { type: "call", call: { act: "start", kind: "thief" } });
  const thief = city.progress!.calls!.list[0]!;
  check("Dieb auf der Straße", isRoad(city, thief.cell) && thief.id > call.id);
  const funds = city.funds;
  check("gefasst, Übung bringt der Stadt nichts", applyCommand(city, { type: "call", call: { act: "done", id: thief.id } }).ok && city.funds === funds);
  check("weg ist weg", !applyCommand(city, { type: "call", call: { act: "done", id: thief.id } }).ok);
}
{
  const city = town();
  applyCommand(city, { type: "call", call: { act: "start", kind: "rescue" } });
  city.roads[city.progress!.calls!.list[0]!.cell] = 0;
  run(city, 1);
  check("Straße weg: Einsatz weg", city.progress!.calls!.list.length === 0);
}
check("Unsinn wird abgewiesen", parseCommand({ type: "call", call: { act: "hose", id: 1, amount: 99 } }) === null && parseCommand({ type: "call", call: { act: "start", kind: "x" } }) === null && parseCommand({ type: "call" }) === null);
check("Speichern hält alles", JSON.stringify(cleanCalls({ next: 5, list: [{ id: 1, kind: "fire", cell: 9, from: 1, until: 2, left: 50, drill: true, quatsch: 1 }, null, { id: 2 }], last: { id: 0, kind: "thief", how: "crew", cell: 3, pay: 0 } })) === '{"next":5,"list":[{"id":1,"kind":"fire","cell":9,"from":1,"until":2,"left":50,"drill":true}],"last":{"id":0,"kind":"thief","how":"crew","cell":3,"pay":0}}');

{
  // The crew of the city drives there and finishes before the call runs out
  for (const kind of ["fire", "rescue", "thief"] as const) {
    const city = town();
    applyCommand(city, { type: "call", call: { act: "start", kind } });
    const call = city.progress!.calls!.list[0]!;
    const plan = crewPlan(city, call);
    check(kind + ": Weg von der Wache", !!plan && plan.way.length >= 1 && plan.done < CALL_INFO[kind].ticks, plan);
    if (!plan) continue;
    const funds = city.funds;
    let shrunk = false;
    let ticks = 0;
    while (city.progress!.calls!.list.length > 0 && ticks < 420) { run(city, 1); ticks += 1; if (kind === "fire" && (city.progress!.calls!.list[0]?.left ?? 100) < 100) shrunk = true; }
    check(kind + ": Kollegen fertig vor Ablauf", ticks === plan.done && city.progress!.calls!.last?.how === "crew" && city.funds === funds, { ticks, done: plan.done });
    if (kind === "fire") check("Brand wird beim Löschen kleiner", shrunk);
    if (kind === "rescue") check("Rettungswagen fährt zurück", crewPose(city, call, plan, plan.done).phase === "back");
  }
  const city = town();
  applyCommand(city, { type: "call", call: { act: "start", kind: "fire" } });
  const call = city.progress!.calls!.list[0]!;
  delete call.drill;
  city.funds = 10_000;
  run(city, 10);
  while (city.progress!.calls!.list.length > 0) applyCommand(city, { type: "call", call: { act: "hose", id: call.id, amount: 10 } });
  check("selbst schneller: Belohnung bleibt", city.progress!.calls!.last?.how === "player" && city.funds === 10_000 + CALL_INFO.fire.pay);
  const bare = town();
  for (let i = 0; i < bare.services.length; i += 1) if (bare.services[i] === ServiceKind.Police) bare.services[i] = ServiceKind.None;
  applyCommand(bare, { type: "call", call: { act: "start", kind: "thief" } });
  delete bare.progress!.calls!.list[0]!.drill;
  check("ohne Wache kein Einsatzwagen", crewPlan(bare, bare.progress!.calls!.list[0]!) === null);
  run(bare, CALL_INFO.thief.ticks + 1);
  check("ohne Wache wie bisher verloren", bare.progress!.calls!.last?.how === "lost");
}

console.log(`call-tests: ${passed} ok, ${failed} Fehler`);
if (failed) process.exit(1);
