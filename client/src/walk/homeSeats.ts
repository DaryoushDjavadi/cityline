/** Where one sits and lies on the furniture of the home. */
import type { HomePiece } from "../../../shared/src/index.ts";

export interface Seat {
  /** Hips. */
  x: number;
  z: number;
  /** Root of the figure, so that the hips rest on the furniture. */
  y: number;
  /** Which way the figure looks, lying: where the feet point (0 = +z). */
  yaw: number;
  pose: "chair" | "lie" | "lounge";
  /** Eyes of whoever looks through them. */
  eye: { x: number; y: number; z: number };
  /** On the button. */
  text: string;
}

/** Hips of a standing figure above its feet. */
export const HIPS = 0.963;
type Place = readonly [x: number, z: number, height: number, yaw: number, pose: Seat["pose"]];
const Q = Math.PI / 2;
const TUB = 0.56;
const PLACES: Record<string, readonly Place[]> = {
  sofa: [[-0.53, 0.12, 0.52, 0, "chair"], [0.53, 0.12, 0.52, 0, "chair"]],
  sessel: [[0, 0.12, 0.51, 0, "chair"]],
  ecksofa: [[-0.75, -0.38, 0.52, 0, "chair"], [0.1, -0.38, 0.52, 0, "chair"], [0.92, 0.4, 0.52, -Q, "chair"]],
  zweisitzer: [[-0.36, 0.12, 0.52, 0, "chair"], [0.36, 0.12, 0.52, 0, "chair"]],
  kinosessel: [[0, 0.14, 0.52, 0, "chair"]],
  kinoreihe: [[-0.8, 0.14, 0.52, 0, "chair"], [0, 0.14, 0.52, 0, "chair"], [0.8, 0.14, 0.52, 0, "chair"]],
  hocker: [[0, 0, 0.48, 0, "chair"]],
  barhocker: [[0, 0, 0.8, 0, "chair"]],
  schaukelstuhl: [[0, 0.05, 0.47, 0, "chair"]],
  gartenstuhl: [[0, 0.03, 0.47, 0, "chair"]],
  einzelbett: [[0, 0, 0.58, 0, "lie"]],
  himmelbett: [[-0.45, 0, 0.58, 0, "lie"], [0.45, 0, 0.58, 0, "lie"]],
  stuhl: [[0, 0.03, 0.48, 0, "chair"]],
  bank: [[-0.42, 0.04, 0.47, 0, "chair"], [0.42, 0.04, 0.47, 0, "chair"]],
  bett: [[-0.4, 0, 0.58, 0, "lie"], [0.4, 0, 0.58, 0, "lie"]],
  liege: [[0, -0.12, 0.41, 0, "lounge"]],
  haengematte: [[0, 0, 0.48, Q, "lounge"]],
  whirlpool: [0, 1, 2, 3].map((i): Place => [Math.sin(i * Q) * TUB, Math.cos(i * Q) * TUB, 0.44, i * Q + Math.PI, "chair"]),
};
const TEXT: Record<string, string> = { bett: "Hinlegen", einzelbett: "Hinlegen", himmelbett: "Hinlegen", liege: "Hinlegen", haengematte: "Hinlegen", whirlpool: "Reinsetzen" };

export const seatText = (kind: string): string | null => (PLACES[kind] ? TEXT[kind] ?? "Hinsetzen" : null);

export function seatsOf(piece: HomePiece): Seat[] {
  const turn = piece.r * Q;
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  return (PLACES[piece.k] ?? []).map(([px, pz, height, yaw, pose]) => {
    const x = piece.x + px * c + pz * s;
    const z = piece.z - px * s + pz * c;
    const look = yaw + turn;
    // Lying the head is behind the hips, sitting above them
    const [back, up] = pose === "lie" ? [0.72, 0.34] : pose === "lounge" ? [0.52, 0.6] : [-0.08, 0.84];
    return { x, z, y: pose === "chair" ? height + 0.09 - HIPS : height + 0.14, yaw: look, pose, eye: { x: x - Math.sin(look) * back, y: height + up, z: z - Math.cos(look) * back }, text: seatText(piece.k)! };
  });
}
