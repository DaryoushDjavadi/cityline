/**
 * "Hände hoch!" (client/src/ui/handsUpGame.ts): reine Logik – Zeitfenster an Abfahrten/Loopings,
 * Gut/Perfekt/verpasst, Rundenwertung, lokale Bestenliste (kaputte Daten, Limit, Rang).
 *   npx tsx scripts/handsup-tests.ts
 */
import { BOARD_KEY, BOARD_SIZE, HandsGame, POINTS, WINDOW, addScore, eventKinds, loadBoard, type GameEvent, type Store } from "../client/src/ui/handsUpGame.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}
const memory = (initial?: string): Store & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(BOARD_KEY, initial);
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
};

// 1. Which pieces make a window.
{
  const kinds = eventKinds(["straight", "up", "down", "loop", "left", "plunge", "fall", "rise", "bleft"]);
  ok(JSON.stringify(kinds) === JSON.stringify([null, null, "drop", "loop", null, "drop", "drop", null, null]), "drops and loops only");
}

const L = 100;
const events: GameEvent[] = [{ kind: "drop", s0: 20, s1: 30 }, { kind: "loop", s0: 50, s1: 60 }];
/** Rides at 10 units/s in 0.1 s steps; returns every outcome. */
function drive(game: HandsGame, from: number, to: number, active = true, onStep?: (s: number, t: number) => void): { type: string }[] {
  const out: { type: string }[] = [];
  for (let s = from; s <= to + 1e-9; s += 1) { // 1 unit = 0.1 s
    out.push(...game.step(0.1, s, active));
    onStep?.(s, (s - from) / 10);
  }
  return out;
}

// 2. A window opens at the drop, closes after its time, unused = verpasst.
{
  const game = new HandsGame(events, L);
  let out = drive(game, 0, 19);
  ok(out.length === 0 && !game.open && game.next === "drop", "nothing before the drop");
  out = drive(game, 20, 20);
  ok(out.some((o) => o.type === "open") && game.open?.kind === "drop", "window opens at the drop");
  out = drive(game, 21, 20 + WINDOW.drop.seconds * 10 + 1);
  ok(out.some((o) => o.type === "miss"), "unused window = verpasst");
  ok(!game.open && game.score === 0, "no points for a miss");
  ok(game.press().type === "none", "press without window does nothing");
}

// 3. Gut / Perfekt timing; double press does not score twice.
{
  const game = new HandsGame(events, L);
  drive(game, 0, 20);
  // t = 0.1 s → 5 % → Gut
  const good = game.press();
  ok(good.type === "good" && good.points === POINTS.good, "early press = Gut");
  ok(game.press().type === "none", "second press in the same window is ignored");
  ok(game.score === POINTS.good, "score after Gut");
  drive(game, 21, 31);
  ok(!game.open, "window closed after the hit");
  // loop: hit in the middle
  drive(game, 32, 50);
  drive(game, 51, 50 + Math.round(WINDOW.loop.seconds * 10 * 0.45));
  const perfect = game.press();
  ok(perfect.type === "perfect" && perfect.points === POINTS.perfect, "middle press = Perfekt");
  ok(game.score === POINTS.good + POINTS.perfect, "score adds up");
  ok(game.max === 2 * POINTS.perfect, "max = perfect on every window");
  // late press in the window is Gut again
  const late = new HandsGame(events, L);
  drive(late, 0, 20 + Math.round(WINDOW.drop.seconds * 10 * 0.9));
  ok(late.press().type === "good", "late press = Gut");
  const mid = new HandsGame(events, L);
  drive(mid, 0, 20 + Math.round(WINDOW.drop.seconds * 10 * 0.4));
  ok(mid.press().type === "perfect", "perfect zone of a drop");
}

// 4. Lap result: valid lap is reported once, then everything resets.
{
  const game = new HandsGame(events, L);
  drive(game, 0, 20);
  drive(game, 21, 28);
  game.press();
  const lap = [...drive(game, 29, 99), ...game.step(0.1, 1, true)].filter((o) => o.type === "lap") as unknown as { score: number; max: number; valid: boolean; hits: number }[];
  ok(lap.length === 1, "one lap result at the wrap");
  ok(lap[0].valid && lap[0].max === 200 && lap[0].score >= 50 && lap[0].hits === 1, `lap result (${JSON.stringify(lap[0])})`);
  ok(game.score === 0 && game.hits === 0 && game.next === "drop", "new lap starts clean");
}

// 5. Boarding mid-lap / switching camera away makes the lap invalid (no cheating the board).
{
  const late = new HandsGame(events, L);
  late.step(0.1, 40, true); // boarded after the drop
  ok(!late.lapValid, "events behind the boarding point cannot be played");
  const away = new HandsGame(events, L);
  drive(away, 0, 20);
  ok(!!away.open, "window open");
  away.step(0.1, 21, false);
  ok(!away.open && !away.lapValid, "camera switch closes the window and voids the lap");
  const skipped = new HandsGame(events, L);
  drive(skipped, 0, 19);
  drive(skipped, 20, 25, false);
  ok(!skipped.lapValid && !skipped.open, "a window passed in another camera is skipped");
  const wrap = drive(skipped, 26, 99).concat(skipped.step(0.1, 1, false) as never[]);
  ok((wrap as { type: string; valid?: boolean }[]).some((o) => o.type === "lap" && o.valid === false), "voided lap reports invalid");
  ok(skipped.lapValid, "next lap is valid again");
  const none = new HandsGame([], L);
  drive(none, 0, 99);
  const empty = none.step(0.1, 1, true).find((o) => o.type === "lap") as { valid: boolean } | undefined;
  ok(!!empty && empty.valid === false, "a coaster without drops/loops never scores a lap");
}

// 6. Leaderboard: sorted, limited, ranked, robust against garbage.
{
  const store = memory();
  ok(loadBoard(store, "a").length === 0, "empty board");
  ok(addScore(store, "a", 300, 1).rank === 1, "first score is rank 1");
  ok(addScore(store, "a", 100, 2).rank === 2, "lower score is rank 2");
  ok(addScore(store, "a", 500, 3).rank === 1, "new record is rank 1");
  for (let i = 0; i < 10; i += 1) addScore(store, "a", 10 + i, 10 + i);
  const board = loadBoard(store, "a");
  ok(board.length === BOARD_SIZE, `top ${BOARD_SIZE} only (${board.length})`);
  ok(board.every((entry, i) => i === 0 || board[i - 1].score >= entry.score), "sorted descending");
  ok(board[0].score === 500, "record stays on top");
  ok(addScore(store, "a", 1, 99).rank === 0, "score below the list does not rank");
  ok(loadBoard(store, "b").length === 0, "boards are per coaster");
  addScore(store, "b", 40, 5);
  ok(loadBoard(store, "a")[0].score === 500 && loadBoard(store, "b")[0].score === 40, "coasters do not mix");
  for (const garbage of ["not json", "[]", "null", "{\"a\":5}", "{\"a\":[1,\"x\",{\"score\":\"9\"},{\"score\":-3},{\"score\":7,\"at\":1}]}", ""]) {
    const broken = memory(garbage);
    const loaded = loadBoard(broken, "a");
    ok(Array.isArray(loaded) && loaded.every((e) => Number.isFinite(e.score) && e.score >= 0), `garbage ${JSON.stringify(garbage).slice(0, 20)} is survived`);
    ok(addScore(broken, "a", 10, 1).rank === 1 || loaded.length > 0, "can still add after garbage");
  }
  ok(loadBoard(null, "a").length === 0 && addScore(null, "a", 10, 1).rank === 1, "no storage: works without saving");
  const throwing: Store = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("full"); } };
  ok(loadBoard(throwing, "a").length === 0 && addScore(throwing, "a", 10, 1).rank === 1, "storage that throws is survived");
}

console.log(`handsup-tests: alles ok (${checks} Prüfungen)`);
