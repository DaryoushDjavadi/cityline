/**
 * Fast offline check of the realistic visitors (Quaternius Animated Men/Women, CC0):
 * bakes every look from the real GLBs and verifies frames, scale, facing, grounding, recolours and pose mapping.
 * Run: npm run visitor-tests
 */
import fs from "node:fs";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { bakeVisitorLooks, ROLE_LOOKS, VISITOR_HEIGHT, VISITOR_LOOKS, VISITOR_POSE_KEYS, WALK_FRAMES } from "../client/src/render/visitorModels.ts";
import { personFrameKey, walkCycleDistance } from "../client/src/render/externalModels.ts";

let failed = 0;
function check(ok: boolean, label: string): void {
  if (!ok) {
    failed += 1;
    console.error(`FAIL ${label}`);
  }
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
(loader as unknown as { loadAsync: (url: string) => Promise<unknown> }).loadAsync = async (url: string) => {
  const bytes = fs.readFileSync(`client/public${url}`);
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
};

const t0 = Date.now();
const baked = await bakeVisitorLooks(loader);
// Guests and the staff roles (police, vendor, artist …) are baked in one go.
const looks = VISITOR_LOOKS.length + Object.keys(ROLE_LOOKS).length;
check(baked.size === looks * VISITOR_POSE_KEYS.length, `expected ${looks * VISITOR_POSE_KEYS.length} frames, got ${baked.size}`);

let triangles = 0;
let maxJumpLift = 0;
for (const [key, geo] of baked) {
  const pos = geo.getAttribute("position");
  let finite = true;
  for (let i = 0; i < pos.array.length; i += 1) if (!Number.isFinite(pos.array[i])) finite = false;
  check(finite, `${key} has NaN`);
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const isRun = key.startsWith("run");
  const isJump = key.startsWith("jump");
  if (isJump) {
    // Jump clip intentionally lifts off the ground; feet must never sink below y = 0.
    check(box.min.y > -0.06 && box.min.y < 0.55, `${key} jump clearance out of range (${box.min.y.toFixed(3)})`);
    check(box.max.y > VISITOR_HEIGHT * 0.7 && box.max.y < VISITOR_HEIGHT * 1.45, `${key} jump height ${box.max.y.toFixed(2)}`);
    maxJumpLift = Math.max(maxJumpLift, box.min.y);
  } else if (isRun) {
    // Run stride has a brief airborne flight phase (~0.15–0.22 m); feet must never sink below y = 0.
    check(box.min.y > -0.06 && box.min.y < 0.28, `${key} run clearance out of range (${box.min.y.toFixed(3)})`);
    check(box.max.y > VISITOR_HEIGHT * 0.7 && box.max.y < VISITOR_HEIGHT * 1.2, `${key} run height ${box.max.y.toFixed(2)}`);
  } else {
    check(Math.abs(box.min.y) < 0.06, `${key} feet not on the ground (${box.min.y.toFixed(3)})`);
    check(box.max.y > VISITOR_HEIGHT * 0.7 && box.max.y < VISITOR_HEIGHT * 1.1, `${key} height ${box.max.y.toFixed(2)}`);
  }
  if (key.startsWith("idle0:")) triangles += (geo.getIndex()?.count ?? 0) / 3;
}
check(maxJumpLift > 0.15, `jump clip should lift off the ground (${maxJumpLift.toFixed(3)})`);

// Facing +z: eye-dark vertices sit in front of the head centre.
const stock = baked.get("idle0:0")!;
const p = stock.getAttribute("position");
let headZ = 0;
let headN = 0;
for (let i = 0; i < p.count; i += 1) if (p.getY(i) > 1.45) {
  headZ += p.getZ(i);
  headN += 1;
}
const colors = stock.getAttribute("color");
let eyeZ = 0;
let eyeN = 0;
for (let i = 0; i < p.count; i += 1) if (p.getY(i) > 1.3 && colors.getX(i) < 0.03 && colors.getY(i) < 0.03) {
  eyeZ += p.getZ(i);
  eyeN += 1;
}
check(eyeN > 0 && eyeZ / eyeN > headZ / headN, "characters must face +z");

// Recolours really change colours but share geometry buffers.
const a = baked.get("walk2:0")!;
const b = baked.get("walk2:8")!;
check(b.getAttribute("position") === baked.get("walk2:0")!.getAttribute("position"), "recolour shares position buffer");
check((a.getAttribute("color").array as Float32Array).some((v, i) => v !== (b.getAttribute("color").array as Float32Array)[i]), "recolour changes colours");

// Walk frames differ (the stride actually moves) and sit is lower than standing.
const walk0 = baked.get("walk0:1")!.getAttribute("position").array as Float32Array;
const walk2 = baked.get("walk2:1")!.getAttribute("position").array as Float32Array;
let moved = 0;
for (let i = 0; i < walk0.length; i += 1) moved = Math.max(moved, Math.abs(walk0[i]! - walk2[i]!));
check(moved > 0.15, `walk frames barely differ (${moved.toFixed(3)})`);
baked.get("sit:3")!.computeBoundingBox();
check(baked.get("sit:3")!.boundingBox!.max.y < VISITOR_HEIGHT * 0.9, "sit pose should be lower than standing");

// Pose → frame mapping.
check(personFrameKey("walkL", 0) === "walk0" && personFrameKey("walk", 0.5) === `walk${WALK_FRAMES / 2}`, "walk mapping");
check(personFrameKey("walk", 1.99) === `walk${WALK_FRAMES - 1}`, "walk wraps");
check(personFrameKey("idle", 0) === "idle0" && personFrameKey("idle", 0.3) === "idle1", "idle ping-pong");
check(personFrameKey("cheer", 0.5).startsWith("cheer") && personFrameKey("lie", 0) === "sit" && personFrameKey("low", 0) === "idle0", "other poses");
check(walkCycleDistance(1) > 1 && walkCycleDistance(1) < 2, "walk cycle distance");

const bytes = fs.readdirSync("client/public/models/quaternius/people").reduce((sum, f) => sum + fs.statSync(`client/public/models/quaternius/people/${f}`).size, 0);
console.log(`visitor-tests: ${baked.size} frames (${looks} looks × ${VISITOR_POSE_KEYS.length}), ~${Math.round(triangles / VISITOR_LOOKS.length)} tris/look, ${(bytes / 1048576).toFixed(2)} MB download, baked in ${Date.now() - t0} ms`);
if (failed > 0) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("visitor-tests ok");
