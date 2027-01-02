/** The editors with points (rail, run, lift): moving, putting in between, taking away, undo, second finger, Esc. */
import assert from "node:assert/strict";
import { CustomRailBuilder, railLegAt } from "../client/src/ui/customRailBuilder.ts";
import { LiftBuilder } from "../client/src/ui/liftBuilder.ts";
import { RunBuilder } from "../client/src/ui/runBuilder.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const canvas = { setPointerCapture: () => undefined };
const ev = (id: number, x: number, y: number, type = "pointermove"): Any => ({ pointerId: id, clientX: x, clientY: y, button: 0, pointerType: "touch", type, stopPropagation: () => undefined, preventDefault: () => undefined });
const key = (code: string): Any => ({ code, key: code, preventDefault: () => undefined, stopPropagation: () => undefined });
(globalThis as Any).HTMLInputElement ??= class {};

// Screen and ground are the same here: x = x, y = z
function rail(points: number[]): Any {
  const editor = new CustomRailBuilder() as Any;
  for (const quiet of ["paint", "draw", "hint", "paintHeight"]) editor[quiet] = () => undefined;
  editor.active = true;
  editor.points = [...points];
  editor.outer = { draft: () => undefined };
  editor.host = { canvas, pick: (x: number, z: number) => ({ x, z }), show: () => undefined, screen: (all: number[]) => Array.from({ length: all.length / 3 }, (_, i) => ({ x: all[i * 3], y: all[i * 3 + 1] })) };
  return editor;
}
const line = [0, 0, 1, 100, 0, 2, 200, 0, 1];
{
  const editor = rail(line);
  const tap = (x: number, y: number): void => { editor.onDown(ev(1, x, y)); editor.onUp(ev(1, x, y, "pointerup")); };
  tap(50, 5);
  assert.deepEqual(editor.points.slice(3, 6), [50, 5, 1.5], "a tap on the line puts a point in between, half as high");
  tap(300, 0);
  assert.equal(editor.count, 5, "a tap beside it goes on at the end");
  editor.act("undo");
  editor.act("undo");
  assert.deepEqual(editor.points, line, "undo goes back step by step");

  editor.onDown(ev(1, 104, 3));
  editor.onMove(ev(1, 154, 43));
  assert.deepEqual(editor.points.slice(3, 5), [150, 40], "dragging moves the point without a jump");
  editor.onDown(ev(2, 10, 300));
  assert.deepEqual(editor.points, line, "a second finger puts it back");
  editor.onUp(ev(1, 154, 43, "pointerup"));
  editor.onUp(ev(2, 10, 300, "pointerup"));
  assert.deepEqual(editor.points, line, "and lifting both changes nothing");

  editor.chosen = 1;
  editor.act("hup");
  assert.equal(editor.points[5], 2.2);
  editor.act("undo");
  assert.equal(editor.points[5], 2, "the height can be undone as well");
  editor.chosen = 1;
  editor.act("remove");
  assert.equal(editor.count, 2);
  assert.equal(railLegAt([{ x: 0, y: 0 }, null, { x: 9, y: 9 }], 1, 1).leg, -1, "nothing behind the camera");
}

{
  const editor = new LiftBuilder() as Any;
  editor.paint = () => undefined;
  editor.active = true;
  const nodes = [{ x: 100, z: 0, type: 0 }, { x: 200, z: 0, type: 1 }];
  editor.draft = { summitCell: 9, nodes: nodes.map((n) => ({ ...n })) };
  editor.host = {
    canvas, valleyCell: 1, pick: (x: number, z: number) => ({ x, z }), validate: () => ({ ok: true }), towers: () => [],
    screen: (draft: Any) => [{ x: 0, y: 0 }, ...draft.nodes.map((n: Any) => ({ x: n.x, y: n.z })), { x: 300, y: 0 }],
  };
  editor.onDown(ev(1, 102, 2));
  editor.onMove(ev(1, 132, 52));
  assert.deepEqual([editor.draft.nodes[0].x, editor.draft.nodes[0].z], [130, 50], "a pylon follows the finger without a jump");
  editor.onDown(ev(2, 10, 300));
  assert.deepEqual(editor.draft.nodes, nodes, "a second finger puts it back");
  assert.equal(editor.history.length, 0, "and leaves no step behind");
  editor.onUp(ev(1, 132, 52, "pointerup"));
  editor.onUp(ev(2, 10, 300, "pointerup"));
  editor.chosen = 0;
  editor.onKey(key("Delete"));
  assert.equal(editor.draft.nodes.length, 1, "the key takes a pylon away");
  editor.undo();
  assert.deepEqual(editor.draft.nodes, nodes);
  editor.chosen = 1;
  editor.onDown(ev(1, 150, 400));
  editor.onUp(ev(1, 150, 400, "pointerup"));
  assert.equal(editor.chosen, -1, "a tap beside the lift lets go");
}

for (const host of [{ draft: true }, { draft: false }, { draft: false, pendingLift: true }]) for (const chosen of [-1, 1]) {
  const editor = new RunBuilder() as Any;
  const done: string[] = [];
  Object.assign(editor, { host, chosen, act: (name: string) => done.push(name) });
  editor.onKey(key("Escape"));
  assert.deepEqual(done, ["cancel"], "Esc always throws the changes to a run away");
}
console.log("editor-tests: ok");
