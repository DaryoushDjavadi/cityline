/** Waving, clapping, dancing …: what the own figure does for the others while it stands. */
import type * as THREE from "three";

export const GESTURES = [
  { id: "wave", name: "Winken", time: 3 },
  { id: "clap", name: "Klatschen", time: 4 },
  { id: "dance", name: "Tanzen", time: Infinity },
  { id: "cheer", name: "Jubeln", time: 3 },
  { id: "point", name: "Zeigen", time: 3 },
  { id: "sit", name: "Hinsetzen", time: Infinity },
] as const;
/** "spray" has no button: the graffiti sets it. */
export type GestureId = (typeof GESTURES)[number]["id"] | "spray";

/** In the pose that travels to the friends, `trick` starts with this. */
export const GESTURE_TAG = "@";
export const gestureOf = (trick: string): GestureId | null => (trick === `${GESTURE_TAG}spray` ? "spray" : trick.startsWith(GESTURE_TAG) ? GESTURES.find((entry) => entry.id === trick.slice(1))?.id ?? null : null);

export function gesturePose(rig: THREE.Group, id: GestureId, time: number, dt: number): void {
  const joints = rig.userData as Record<string, THREE.Object3D | undefined>;
  const k = 1 - Math.exp(-dt * 12);
  const set = (name: string, x: number, z = 0, y = 0): void => {
    const r = joints[name]?.rotation;
    if (!r) return;
    r.x += (x - r.x) * k;
    r.y += (y - r.y) * k;
    r.z += (z - r.z) * k;
  };
  const both = (part: string, x: number, z = 0): void => {
    set(`left${part}`, x, -z);
    set(`right${part}`, x, z);
  };
  let low = 0;
  let turn = 0;
  let side = 0;
  both("Leg", 0, 0.05);
  both("Knee", 0.04);
  both("Ankle", 0);
  if (id === "wave") {
    set("spine", 0, -0.05);
    set("leftArm", 0, -0.14);
    set("leftElbow", -0.25);
    set("rightArm", -0.2, 2.5 + Math.sin(time * 9) * 0.12);
    set("rightElbow", -0.2, Math.sin(time * 9) * 0.45);
  } else if (id === "clap") {
    const open = 0.5 + 0.5 * Math.sin(time * 15);
    set("spine", 0.05);
    both("Arm", -0.95, 0.1 + open * 0.28);
    set("leftElbow", -1.05, 0.5 - open * 0.35);
    set("rightElbow", -1.05, -0.5 + open * 0.35);
  } else if (id === "dance") {
    const beat = time * 7.4;
    const s = Math.sin(beat);
    low = 0.05 + 0.05 * Math.cos(beat * 2);
    side = s * 0.09;
    turn = Math.sin(beat * 0.25) * 0.7;
    set("spine", 0.08, s * 0.14);
    set("leftLeg", -0.16 - Math.max(0, s) * 0.5, -0.1);
    set("rightLeg", -0.16 - Math.max(0, -s) * 0.5, 0.1);
    set("leftKnee", 0.32 + Math.max(0, s) * 0.75);
    set("rightKnee", 0.32 + Math.max(0, -s) * 0.75);
    const up = Math.sin(beat * 0.25) > 0;
    set("leftArm", up ? -2.5 + s * 0.3 : -0.8 - s * 0.5, -0.45);
    set("rightArm", up ? -2.5 - s * 0.3 : -0.8 + s * 0.5, 0.45);
    both("Elbow", up ? -0.5 : -1.35);
  } else if (id === "cheer") {
    const hop = Math.abs(Math.sin(time * 7));
    low = -0.24 * hop;
    set("spine", -0.08);
    both("Arm", -2.75 - 0.2 * hop, 0.4);
    both("Elbow", -0.25);
    both("Leg", -0.2 * (1 - hop), 0.08);
    both("Knee", 0.4 * (1 - hop));
  } else if (id === "spray") {
    set("spine", 0.04, Math.sin(time * 2.6) * 0.05);
    set("rightArm", -1.95 + Math.sin(time * 5.2) * 0.3, 0.1 + Math.sin(time * 2.6) * 0.42);
    set("rightElbow", -0.18);
    set("leftArm", 0.1, -0.16);
    set("leftElbow", -0.35);
  } else if (id === "point") {
    set("spine", 0.06, 0, 0.1);
    set("rightArm", -1.75 + Math.sin(time * 5) * 0.06, 0.55);
    set("rightElbow", -0.04);
    set("leftArm", -0.2, -0.5);
    set("leftElbow", -1.5);
  } else {
    low = 0.46;
    set("spine", 0.02 + Math.sin(time * 1.4) * 0.02);
    both("Leg", -1.5, 0.16);
    both("Knee", 0.9);
    both("Arm", -0.75, 0.12);
    both("Elbow", -0.55);
  }
  rig.rotation.set(0, turn, 0);
  rig.position.set(side, -low * rig.scale.y, 0);
}
