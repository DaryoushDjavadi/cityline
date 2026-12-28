import assert from "node:assert/strict";
import { cleanWakePose, emptyWakeSeats, takeWakeSeat } from "../shared/src/index.ts";

const seats = emptyWakeSeats();
takeWakeSeat(seats, { id: "a", name: "A" }, "rider");
const piece = { kind: "slider", x: 12.5, z: -40, yaw: 1.2, side: -1 };
assert.deepEqual(cleanWakePose({ course: [piece] }, seats, "a"), { course: [piece] }, "the obstacles reach everybody");
assert.equal(cleanWakePose({ course: [piece] }, seats, "b"), null, "spectators cannot lay any");
const odd = cleanWakePose({ course: [null, 5, { kind: "x", x: "y", z: 1e9 }, ...Array(40).fill(piece)] }, seats, "a")!;
assert.ok(odd.course!.length <= 12 && odd.course!.every((o) => Number.isFinite(o.x) && Math.abs(o.z) <= 800));
console.log("wake-course-tests ok");
