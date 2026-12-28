/** The built halfpipe as a solid shape: ride up the wall, fly over the coping, drop back in. Same measures as `fpPipeParts`. */
import { FUNPARK_LENGTH, ServiceKind, type FunparkObstacle } from "../../../shared/src/index.ts";

const RADIUS = 2.5;
const FLAT = 1.35;
const TOP = 1.4;
const FLOOR = 0.24;
const HALF = FUNPARK_LENGTH[ServiceKind.FunparkPipe]! / 2;
/** Outer edge of the decks. */
const EDGE = 4.65;
/** The mesh sits a little deeper than its pose. */
const SUNK = 0.12;
/** Where the wall ends and the deck begins, measured across and along the curve. */
export const PIPE_LIP = FLAT + RADIUS * Math.sin(TOP);
const LIP_ARC = FLAT + RADIUS * TOP;
/** Softer than in the air: a normal carve has to reach the coping. */
const PULL = 12;
const MAX_ACROSS = 13;

export const builtPipes = (obstacles: readonly FunparkObstacle[]): FunparkObstacle[] => obstacles.filter((o) => o.kind === ServiceKind.FunparkPipe);

export interface PipeSpot { along: number; across: number }

export function pipeSpot(pipe: FunparkObstacle, x: number, z: number): PipeSpot {
  const dx = x - pipe.x;
  const dz = z - pipe.z;
  const sin = Math.sin(pipe.yaw);
  const cos = Math.cos(pipe.yaw);
  return { along: dx * sin + dz * cos, across: dx * cos - dz * sin };
}

const profile = (across: number): number => {
  const a = Math.abs(across);
  if (a <= FLAT) return FLOOR;
  return FLOOR + RADIUS * (1 - Math.cos(Math.min(TOP, Math.asin(Math.min(1, (a - FLAT) / RADIUS)))));
};

const surface = (pipe: FunparkObstacle, at: PipeSpot): number => pipe.y - SUNK + pipe.rise * at.along + pipe.across * at.across + profile(at.across);

/** Top of the halfpipe at a point, or -Infinity beside it. */
export function pipeHeight(pipes: readonly FunparkObstacle[], x: number, z: number): number {
  let top = -Infinity;
  for (const pipe of pipes) {
    if (Math.abs(x - pipe.x) > 7 || Math.abs(z - pipe.z) > 7) continue;
    const at = pipeSpot(pipe, x, z);
    if (Math.abs(at.along) <= HALF && Math.abs(at.across) <= EDGE) top = Math.max(top, surface(pipe, at));
  }
  return top;
}

/** The pipe whose walls hold this point (not its decks). */
export function pipeAt(pipes: readonly FunparkObstacle[], x: number, z: number): FunparkObstacle | null {
  for (const pipe of pipes) {
    if (Math.abs(x - pipe.x) > 7 || Math.abs(z - pipe.z) > 7) continue;
    const at = pipeSpot(pipe, x, z);
    if (Math.abs(at.along) <= HALF && Math.abs(at.across) < PIPE_LIP) return pipe;
  }
  return null;
}

/** Direction (away from the pipe) of the outer wall a point lies behind, seen from where the rider came. */
export function pipeFace(pipe: FunparkObstacle, fromX: number, fromZ: number): { x: number; z: number } {
  const at = pipeSpot(pipe, fromX, fromZ);
  const sin = Math.sin(pipe.yaw);
  const cos = Math.cos(pipe.yaw);
  const beside = Math.abs(at.across) - EDGE > Math.abs(at.along) - HALF;
  const dir = Math.sign(beside ? at.across : at.along) || 1;
  return beside ? { x: cos * dir, z: -sin * dir } : { x: sin * dir, z: cos * dir };
}

/** Rider on the curve: `arc` runs across along the snow (0 = middle), both speeds lie on the surface. */
export interface PipeRide {
  pipe: FunparkObstacle;
  along: number;
  arc: number;
  va: number;
  vs: number;
}

const angleOf = (arc: number): number => Math.min(TOP, Math.max(0, (Math.abs(arc) - FLAT) / RADIUS));

/** Touches the curve with a world speed. `vy` counts only when coming from the air: falling along the wall turns into speed. */
export function enterPipe(pipe: FunparkObstacle, x: number, z: number, vx: number, vz: number, vy: number | null): PipeRide {
  const at = pipeSpot(pipe, x, z);
  const sin = Math.sin(pipe.yaw);
  const cos = Math.cos(pipe.yaw);
  const side = Math.sign(at.across) || 1;
  const angle = Math.abs(at.across) <= FLAT ? 0 : Math.min(TOP, Math.asin(Math.min(1, (Math.abs(at.across) - FLAT) / RADIUS)));
  const out = vx * cos - vz * sin;
  const vs = vy === null ? out : out * Math.cos(angle) + vy * Math.sin(angle) * side;
  return { pipe, along: at.along, arc: side * (angle > 0 ? FLAT + RADIUS * angle : Math.abs(at.across)), va: vx * sin + vz * cos, vs: Math.max(-MAX_ACROSS, Math.min(MAX_ACROSS, vs)) };
}

/** One step on the curve. "lip" = over the coping, "out" = left at one of the open ends. `steer` turns, `push` pumps or brakes. */
export function stepPipe(ride: PipeRide, dt: number, steer: number, push: number): "in" | "lip" | "out" {
  const turn = steer * 2.6 * dt;
  const sin = Math.sin(turn);
  const cos = Math.cos(turn);
  // Heading 0 = along the pipe, positive = towards +across, like the yaw of the rider
  const va = ride.va * cos - ride.vs * sin;
  const vs = ride.vs * cos + ride.va * sin;
  const angle = angleOf(ride.arc);
  const speed = Math.hypot(va, vs);
  const gain = speed > 0.3 ? 1 + ((push > 0 ? push * 4 : push * 12) - 0.15 * speed) * dt / Math.max(1, speed) : 1;
  ride.va = va * Math.max(0, gain) - ride.pipe.rise * PULL * dt;
  ride.vs = vs * Math.max(0, gain) - (Math.sin(angle) * Math.sign(ride.arc) + ride.pipe.across * Math.cos(angle)) * PULL * dt;
  ride.vs = Math.max(-MAX_ACROSS, Math.min(MAX_ACROSS, ride.vs));
  ride.along += ride.va * dt;
  ride.arc += ride.vs * dt;
  if (Math.abs(ride.along) > HALF) return "out";
  return Math.abs(ride.arc) >= LIP_ARC && ride.vs * ride.arc > 0 ? "lip" : "in";
}

export interface PipePose { x: number; y: number; z: number; vx: number; vz: number; vy: number; angle: number; side: number }

export function pipePose(ride: PipeRide): PipePose {
  const { pipe } = ride;
  const angle = angleOf(ride.arc);
  const side = Math.sign(ride.arc) || 1;
  const across = angle > 0 ? side * (FLAT + RADIUS * Math.sin(angle)) : ride.arc;
  const sin = Math.sin(pipe.yaw);
  const cos = Math.cos(pipe.yaw);
  const flat = ride.vs * Math.cos(angle);
  return {
    x: pipe.x + sin * ride.along + cos * across,
    z: pipe.z + cos * ride.along - sin * across,
    y: surface(pipe, { along: ride.along, across }),
    vx: sin * ride.va + cos * flat,
    vz: cos * ride.va - sin * flat,
    vy: ride.vs * Math.sin(angle) * side + pipe.rise * ride.va + pipe.across * flat,
    angle,
    side,
  };
}

/** Sideways speed for the flight above the coping: just enough inwards to come down on the wall again. */
export function dropIn(ride: PipeRide): { vx: number; vz: number } {
  const { pipe } = ride;
  const inwards = -Math.sign(ride.arc) * 0.55;
  return { vx: Math.sin(pipe.yaw) * ride.va + Math.cos(pipe.yaw) * inwards, vz: Math.cos(pipe.yaw) * ride.va - Math.sin(pipe.yaw) * inwards };
}
