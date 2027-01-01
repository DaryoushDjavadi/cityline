/** Seats, basketball, records and the messages between friends in a home. */
import assert from "node:assert/strict";
import { cleanHomeBall, cleanHomeRoom, homeBlocked, HOME_ACTS, PIECES, type HomePiece } from "../shared/src/index.ts";
import { Ball, barAt, barPower, barWidth, hoopOf, SWEET, throwSpeed } from "../client/src/walk/hoop.ts";
import { seatsOf, seatText, HIPS } from "../client/src/walk/homeSeats.ts";
import { chordOf } from "../client/src/audio/band.ts";
import { SONGS, songSeconds } from "../client/src/audio/songs.ts";
let n = 0;
const ok = (value: unknown, text: string): void => { n += 1; assert.ok(value, text); };

// Seats lie on their furniture, whichever way it stands
for (const kind of PIECES) for (let r = 0; r < 4; r += 1) {
  const piece: HomePiece = { k: kind.id, x: 2, z: -8, r, c: 0 };
  const seats = seatsOf(piece);
  assert.equal(seats.length > 0, seatText(kind.id) !== null);
  const [w, d] = r % 2 ? [kind.d, kind.w] : [kind.w, kind.d];
  for (const seat of seats) ok(Math.abs(seat.x - 2) < w / 2 && Math.abs(seat.z + 8) < d / 2 && seat.y > -HIPS && seat.eye.y > 0.7, `${kind.id} ${r}`);
}
const sofa = seatsOf({ k: "sofa", x: 0, z: 0, r: 1, c: 0 });
ok(Math.abs(sofa[0]!.yaw - Math.PI / 2) < 1e-9 && sofa[0]!.x > 0, "a turned sofa looks the other way");

// Basketball: in the green part every throw goes in, from everywhere and every side
const free = (): boolean => false;
let clean = 0;
let shots = 0;
for (let r = 0; r < 4; r += 1) for (const d of [2.4, 3.5, 5, 7, 9, 10.8]) for (const a of [-0.9, -0.4, 0, 0.4, 0.9]) {
  const hoop = hoopOf({ k: "korb", x: 5, z: -14, r, c: 0 });
  const from = { x: hoop.x + Math.sin(hoop.yaw + a) * d, y: 1.95, z: hoop.z + Math.cos(hoop.yaw + a) * d };
  const ball = new Ball(from, throwSpeed(from, hoop, 0, 0), hoop, free);
  while (!ball.done) ball.step(1 / 47);
  shots += 1;
  ok(ball.scored, `misses from ${d} at ${a}`);
  if (!ball.touched) clean += 1;
}
ok(clean > shots * 0.7, `clean ${clean} of ${shots}`);
// Far off never does
const hoop = hoopOf({ k: "korb", x: 0, z: -10, r: 0, c: 0 });
for (const power of [-1.6, -1, 1, 1.6]) {
  const from = { x: 0.2, y: 1.95, z: hoop.z + 6 };
  const ball = new Ball(from, throwSpeed(from, hoop, power, 0), hoop, free);
  while (!ball.done) ball.step(1 / 60);
  ok(!ball.scored && ball.pos.y >= 0.1 && Number.isFinite(ball.pos.x), `power ${power}`);
}
ok(barPower(SWEET, 0.1) === 0 && barPower(0.2, 0.1) < 0 && barPower(0.95, 0.05) > 0, "bar");
ok(barWidth(10, 10) >= 0.05 && barWidth(2, 0) > barWidth(9, 0), "farther is harder");
for (let t = 0; t < 20; t += 0.13) ok(barAt(t, 3) >= 0 && barAt(t, 3) <= 1, "bar stays inside");

// Records: complete bars, notes inside their four bars, on the scale
for (const [i, song] of SONGS.entries()) {
  ok(songSeconds(i) > 40 && songSeconds(i) < 120, song.id);
  if ("band" in song) {
    // Songs of the band: every part is there, its lines are 16 or 32 steps long and lie on signs the band knows
    for (const name of song.form) ok(song.band.parts[name.split("-")[0]!] !== undefined && /^[A-Z](-[dbgkla]+)?$/.test(name), `${song.id} ${name}`);
    for (const [name, part] of Object.entries(song.band.parts)) {
      const line = (text: string | undefined, signs: RegExp): void => ok(text === undefined || ((text.length === 16 || text.length === 32) && signs.test(text)), `${song.id} ${name} ${text}`);
      line(part.kick, /^[x.]+$/); line(part.snare, /^[xo.]+$/); line(part.hat, /^[xor.]+$/); line(part.tom, /^[hml.]+$/);
      line(part.gtr, /^[Xxm.-]+$/); line(part.bass, /^[rfotsFl.-]+$/); line(part.keys?.line, /^[Xx.-]+$/); line(part.arp?.line, /^[0-7.-]+$/);
      ok([1, 2, 4].includes(part.chords.length) && part.chords.every((chord) => chordOf(chord).tones.length === 4), `${song.id} ${name} chords`);
      ok((part.lead?.notes ?? []).every(([step, midi, length]) => step >= 0 && step + length <= 64 && midi > 50 && midi < 90), `${song.id} ${name} lead`);
    }
    continue;
  }
  ok([song.kick, song.snare, song.hat, song.open].every((line) => line.length === 16 && /^[xo.]+$/.test(line)), song.id);
  ok(song.lead.notes.every(([step, midi, length]) => step >= 0 && step + length <= 64.5 && midi > 50 && midi < 90), song.id);
  ok(song.chords.length === 4, song.id);
}

// Messages: only what makes sense goes through
ok(HOME_ACTS.has("room") && !HOME_ACTS.has("nonsense"), "acts");
assert.deepEqual(cleanHomeRoom({ at: 5, song: 2, pos: 1.5, party: true, off: [1, -1, 3.2, 4, 900], x: 1 }), { at: 5, song: 2, pos: 1.5, party: true, off: [1, 4] });
for (const bad of [null, {}, { at: "1", song: 0, pos: 0 }, { at: 1, song: 1.5, pos: 0 }, { at: 1, song: 0, pos: NaN }, { at: Infinity, song: 0, pos: 0 }]) assert.equal(cleanHomeRoom(bad), null);
ok(cleanHomeBall({ hoop: 3, ball: [1, 2, 3, 4, 5, 6] }), "ball");
for (const bad of [{ hoop: -1, ball: [1, 2, 3, 4, 5, 6] }, { hoop: 1, ball: [1, 2] }, { hoop: 1, ball: [1, 2, 3, 4, 5, 1e9] }, { hoop: 1, ball: [1, 2, 3, 4, 5, NaN] }]) assert.equal(cleanHomeBall(bad), null);
ok(homeBlocked(2, -8, [{ k: "sofa", x: 2, z: -8, r: 0, c: 0 }]), "sofa stands in the way");
console.log(`home-fun-tests: ${n} ok, ${clean}/${shots} clean`);
