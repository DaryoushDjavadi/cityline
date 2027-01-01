/**
 * Guests of the ski lifts as real people who go round and round: they wait in line, move up, get on, ride up,
 * glide to the start of a run, come down and queue again. This file only knows places and moments, no models:
 * the layer draws whoever stands or sits, the run layer draws whoever is riding.
 */
import { pistePoint, type SkiRunRoute } from "../../../shared/src/index.ts";

export const GUEST_LOOKS = 6;
/** Seats taken per lift at once, and guests on all lifts and runs together: they are detailed figures. */
export const MAX_SEATED = 20;
const MAX_GUESTS = 150;
/** Every lift gets this many, however busy the others are. */
const MIN_GUESTS = 12;
/** Time a guest needs from the front of the line to the chair. */
const BOARD_SEC = 3;
/** Longer ways are not walked: they fade out and turn up again at the other end. */
const FAR = 130;

export interface Guest {
  look: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** 1 = there; they shrink away and come back where a way is too long to walk. */
  size: number;
  /** Height is measured again only after a step. */
  atX: number;
  atZ: number;
  way: { x: number; z: number }[];
  next: "queue" | "run";
  run: number;
  /** Boarding: time left until the chair is there. */
  left: number;
}

interface Place { x: number; z: number }

/** What the crowd has to know about a lift. */
export interface LiftPlace {
  cell: number;
  /** Place k of the waiting line, 0 = next one on. */
  slot(k: number): Place;
  /** Which way those in the line look. */
  faceYaw: number;
  /** Where one gets off, and a first step to the side so that nobody runs through the station. */
  off: Place;
  seats: number;
  carriers: number;
  cabins: boolean;
}

/** The runs: who starts there, and who came down. */
export interface GuestRuns {
  routesOf(cell: number): { index: number; route: SkiRunRoute; riders: number }[];
  startOf(index: number): Place;
  spawn(index: number, look: number, at?: number): boolean;
  arrivals: { cell: number; look: number; x: number; z: number; yaw: number }[];
}

interface Crowd {
  place: LiftPlace;
  /** Guests the line should hold, from the rules of the game. 0 = the lift takes nobody. */
  waiting: number;
  queue: Guest[];
  boarding: Map<number, Guest[]>;
  /** Guests by carrier. */
  seated: Map<number, Guest[]>;
  walkers: Guest[];
  /** Everyone of this lift, also those on the run. */
  size: number;
  born: number;
  isNew: boolean;
}

const turnTo = (from: number, to: number, step: number): number => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-step, Math.min(step, d));
};

export class SkiCrowds {
  private readonly crowds = new Map<number, Crowd>();

  constructor(private readonly runs: GuestRuns, private readonly ground: (x: number, z: number) => number) {}

  /** Lifts as they stand now. Crowds of lifts that did not change stay as they are. */
  sync(places: readonly LiftPlace[]): void {
    const keep = new Set(places.map((place) => place.cell));
    for (const cell of this.crowds.keys()) if (!keep.has(cell)) this.crowds.delete(cell);
    for (const place of places) {
      const old = this.crowds.get(place.cell);
      if (old && old.place.carriers === place.carriers && old.place.seats === place.seats && Math.hypot(old.place.slot(0).x - place.slot(0).x, old.place.slot(0).z - place.slot(0).z) < 0.1 && Math.hypot(old.place.off.x - place.off.x, old.place.off.z - place.off.z) < 0.1) {
        old.place = place;
        continue;
      }
      this.crowds.set(place.cell, { place, waiting: 0, queue: [], boarding: new Map(), seated: new Map(), walkers: [], size: 0, born: 0, isNew: true });
    }
  }

  setWaiting(cell: number, waiting: number): void {
    const crowd = this.crowds.get(cell);
    if (crowd) crowd.waiting = waiting;
  }

  private total(): number {
    let n = 0;
    for (const crowd of this.crowds.values()) n += crowd.size;
    return n;
  }

  private guest(crowd: Crowd, at: Place, look = -1): Guest {
    if (look < 0) {
      look = (crowd.born + crowd.place.cell) % GUEST_LOOKS;
      crowd.born += 1;
      crowd.size += 1;
    }
    return { look, x: at.x, y: this.ground(at.x, at.z), z: at.z, yaw: crowd.place.faceYaw, size: 1, atX: at.x, atZ: at.z, way: [], next: "queue", run: -1, left: 0 };
  }

  /** How many guests this lift keeps going: the line, the chairs and the runs. */
  private wanted(crowd: Crowd): number {
    if (crowd.waiting === 0) return 0;
    const runs = this.runs.routesOf(crowd.place.cell).length;
    const all = crowd.waiting + (crowd.place.cabins ? 6 : Math.min(MAX_SEATED, Math.round(crowd.place.carriers * crowd.place.seats * 0.4))) + Math.min(3, runs) * 5;
    // Fair shares: older lifts pass guests on to a new one
    return Math.min(all, Math.max(MIN_GUESTS, Math.floor(MAX_GUESTS / this.crowds.size)));
  }

  update(dt: number): void {
    for (const arrival of this.runs.arrivals) {
      const crowd = this.crowds.get(arrival.cell);
      if (!crowd) continue;
      // Too many after a quiet hour began: this one goes home
      if (crowd.size > this.wanted(crowd)) {
        crowd.size -= 1;
        continue;
      }
      const guest = this.guest(crowd, arrival, arrival.look);
      guest.yaw = arrival.yaw + Math.PI;
      crowd.walkers.push(guest);
    }
    this.runs.arrivals.length = 0;
    for (const crowd of this.crowds.values()) {
      const wanted = this.wanted(crowd);
      const fresh = crowd.isNew;
      crowd.isNew = false;
      // A new lift is full at once: the line first, then people on the runs; later single guests join the line
      for (let n = 0; n < (fresh ? 60 : 1) && crowd.size < wanted && (crowd.size < MIN_GUESTS || this.total() < MAX_GUESTS); n += 1) {
        const runs = fresh && crowd.queue.length >= crowd.waiting ? this.runs.routesOf(crowd.place.cell).filter((run) => run.riders < 6) : [];
        const run = runs[n % Math.max(1, runs.length)];
        if (run) {
          const look = (crowd.born + crowd.place.cell) % GUEST_LOOKS;
          if (this.runs.spawn(run.index, look, 0.08 + 0.84 * ((crowd.born * 0.618) % 1))) {
            crowd.born += 1;
            crowd.size += 1;
            continue;
          }
        }
        if (fresh && !run && crowd.queue.length >= crowd.waiting) break;
        const guest = this.guest(crowd, crowd.place.slot(crowd.queue.length));
        if (!fresh) guest.size = 0;
        crowd.queue.push(guest);
      }
      // Nobody is taken up any more: the line goes home, one after the other
      if (crowd.waiting === 0 && crowd.queue.length > 0) {
        const last = crowd.queue[crowd.queue.length - 1]!;
        last.size -= dt * 3;
        if (last.size <= 0) {
          crowd.queue.pop();
          crowd.size -= 1;
        }
      }
      crowd.queue.forEach((guest, k) => {
        if (crowd.waiting > 0) guest.size = Math.min(1, guest.size + dt);
        const to = crowd.place.slot(k);
        const gap = Math.hypot(to.x - guest.x, to.z - guest.z);
        // Nobody starts at the same moment: the one in front goes first
        const ahead = k === 0 ? Infinity : Math.hypot(crowd.queue[k - 1]!.x - guest.x, crowd.queue[k - 1]!.z - guest.z);
        if (gap > 0.5 || (gap > 0.04 && ahead > 1.35)) this.step(guest, to, 1.25 * dt);
        else guest.yaw = turnTo(guest.yaw, crowd.place.faceYaw + Math.sin(k * 7.3 + crowd.place.cell) * 0.22, dt * 2);
      });
      for (const list of crowd.boarding.values()) {
        for (const guest of list) {
          const to = guest.way[0]!;
          const gap = Math.hypot(to.x - guest.x, to.z - guest.z);
          this.step(guest, to, Math.min(gap, (gap * dt) / Math.max(dt, guest.left - 0.35)));
          guest.left -= dt;
        }
      }
      this.walk(crowd, dt);
    }
  }

  private step(guest: Guest, to: Place, way: number): void {
    const dx = to.x - guest.x;
    const dz = to.z - guest.z;
    const gap = Math.hypot(dx, dz);
    if (gap < 1e-4 || way <= 0) return;
    const k = Math.min(1, way / gap);
    guest.x += dx * k;
    guest.z += dz * k;
    // Figures look towards -z, so turning them round makes them face the way
    if (gap > 0.15) guest.yaw = turnTo(guest.yaw, Math.atan2(dx, dz) + Math.PI, way * 2.4);
    if (Math.hypot(guest.x - guest.atX, guest.z - guest.atZ) > 0.12) {
      guest.y = this.ground(guest.x, guest.z);
      guest.atX = guest.x;
      guest.atZ = guest.z;
    }
  }

  private walk(crowd: Crowd, dt: number): void {
    const { walkers } = crowd;
    for (let i = walkers.length - 1; i >= 0; i -= 1) {
      const guest = walkers[i]!;
      if (guest.next === "queue" && guest.way.length === 0) {
        const tail = crowd.place.slot(crowd.queue.length + 1);
        const gap = Math.hypot(tail.x - guest.x, tail.z - guest.z);
        if (gap > FAR) {
          guest.size -= dt * 1.5;
          if (guest.size > 0) continue;
          Object.assign(guest, { x: tail.x, z: tail.z, atX: tail.x, atZ: tail.z, y: this.ground(tail.x, tail.z), size: 0 });
        }
        this.step(guest, tail, (gap > 12 ? 4.6 : 2.4) * dt);
        guest.size = Math.min(1, guest.size + dt);
        if (gap < 1.2) {
          walkers.splice(i, 1);
          crowd.queue.push(guest);
        }
        continue;
      }
      guest.size = Math.min(1, guest.size + dt * 2);
      const to = guest.way[0];
      if (to) {
        const gap = Math.hypot(to.x - guest.x, to.z - guest.z);
        this.step(guest, to, (guest.way.length > 1 ? 2.2 : 3.4) * dt);
        if (gap < 0.3) guest.way.shift();
        continue;
      }
      walkers.splice(i, 1);
      if (!this.runs.spawn(guest.run, guest.look)) {
        // The run was closed in the meantime
        guest.next = "queue";
        walkers.push(guest);
      }
    }
  }

  /** A chair comes round: seconds until it stands at the front of the line. `seat` tells where to get on. */
  approach(cell: number, carrier: number, seconds: number, seat: (s: number) => Place): void {
    const crowd = this.crowds.get(cell);
    if (!crowd || seconds > BOARD_SEC || crowd.boarding.has(carrier)) return;
    const list: Guest[] = [];
    crowd.boarding.set(carrier, list);
    if (crowd.size === 0 || crowd.waiting === 0) return;
    let riding = 0;
    for (const guests of crowd.seated.values()) riding += guests.length;
    // The line never runs dry: those in front wait for the next ones to come down
    // A small crowd never waits for a full line, otherwise nobody would ride at all
    const hold = Math.max(1, Math.round(Math.min(crowd.waiting * 0.7, crowd.size * 0.35)));
    while (list.length < crowd.place.seats && crowd.queue.length > hold && riding + list.length < (crowd.place.cabins ? 24 : MAX_SEATED)) {
      const guest = crowd.queue.shift()!;
      guest.way = [seat(list.length)];
      guest.left = Math.max(0.5, seconds);
      list.push(guest);
    }
  }

  /** The chair leaves the valley with everyone who stood ready. */
  depart(cell: number, carrier: number): void {
    const crowd = this.crowds.get(cell);
    const list = crowd?.boarding.get(carrier);
    if (!crowd || !list) return;
    crowd.boarding.delete(carrier);
    if (list.length > 0) crowd.seated.set(carrier, list);
  }

  isNew(cell: number): boolean {
    return this.crowds.get(cell)?.isNew ?? false;
  }

  /** A new lift already has people on its chairs. */
  fill(cell: number, carrier: number): void {
    const crowd = this.crowds.get(cell);
    if (!crowd || crowd.waiting === 0 || crowd.seated.has(carrier)) return;
    const room = Math.min(crowd.place.seats, MAX_SEATED - crowd.seated.size * crowd.place.seats, Math.max(MAX_GUESTS - this.total(), MIN_GUESTS / 2 - crowd.size));
    if (room < 1) return;
    crowd.seated.set(carrier, Array.from({ length: room }, () => this.guest(crowd, crowd.place.slot(0))));
  }

  seated(cell: number, carrier: number): readonly Guest[] {
    return this.crowds.get(cell)?.seated.get(carrier) ?? NOBODY;
  }

  /** Up at the top: off the chair and over to the start of a run. */
  arrive(cell: number, carrier: number, at: (s: number) => Place): void {
    const crowd = this.crowds.get(cell);
    const list = crowd?.seated.get(carrier);
    if (!crowd || !list) return;
    crowd.seated.delete(carrier);
    const runs = this.runs.routesOf(cell);
    list.forEach((guest, s) => {
      const from = at(s);
      Object.assign(guest, { x: from.x, z: from.z, atX: from.x, atZ: from.z, y: this.ground(from.x, from.z), way: [], next: "queue" });
      if (crowd.place.cabins) guest.size = 0;
      const run = runs.length ? runs[(crowd.born + s + carrier) % runs.length]! : null;
      if (run) {
        const start = this.runs.startOf(run.index);
        guest.next = "run";
        guest.run = run.index;
        guest.way = [{ x: crowd.place.off.x + s * 0.5, z: crowd.place.off.z + s * 0.5 }, start];
      }
      crowd.walkers.push(guest);
    });
  }

  /** Everyone who stands or glides on the snow. */
  standing(draw: (guest: Guest) => void): void {
    for (const crowd of this.crowds.values()) {
      crowd.queue.forEach(draw);
      for (const list of crowd.boarding.values()) list.forEach(draw);
      crowd.walkers.forEach(draw);
    }
  }

  /** For tests: who is where. */
  count(cell: number): { queue: number; boarding: number; seated: number; walkers: number; size: number } {
    const crowd = this.crowds.get(cell);
    const sum = (map?: Map<number, Guest[]>): number => [...(map?.values() ?? [])].reduce((n, list) => n + list.length, 0);
    return { queue: crowd?.queue.length ?? 0, boarding: sum(crowd?.boarding), seated: sum(crowd?.seated), walkers: crowd?.walkers.length ?? 0, size: crowd?.size ?? 0 };
  }
}

const NOBODY: readonly Guest[] = [];

/** Place beside the middle of a run: metres to the side, seen uphill. Inverse of `pistePoint`. */
export function besideRun(route: SkiRunRoute, along: number, yaw: number, x: number, z: number): number {
  const mid = pistePoint(route, along);
  return -(x - mid.x) * Math.cos(yaw) + (z - mid.z) * Math.sin(yaw);
}
