/** Songs with the sports: every list has its songs, they change, and they stop when it is over. */
import assert from "node:assert/strict";
import { PLAYLISTS, Soundtrack, type TunePlace } from "../client/src/audio/soundtrack.ts";
import { SONGS, songSeconds } from "../client/src/audio/songs.ts";

let checks = 0;
const ok = (value: unknown, text: string): void => { checks += 1; assert.ok(value, text); };

const known = new Set(SONGS.map((song) => song.id));
ok(known.size === SONGS.length && SONGS.length >= 15, "every song once");
for (const [place, list] of Object.entries(PLAYLISTS)) ok(list.length > 0 && list.every((id) => known.has(id)), place);

const log: number[] = [];
const names: string[] = [];
const band = new Soundtrack((song) => log.push(song), (name) => names.push(name));
band.step(null, 0);
ok(log.length === 0, "silent on the map");
band.step("skate", 1);
ok(SONGS[band.song]!.id === "randstein" && names.at(-1) === "Randstein", "the song of the sport");
const first = band.song;
band.step("moto", 5);
ok(band.song === first, "a song that fits plays on");
band.step(null, 6);
band.step("moto", 7);
band.step("moto", 12);
ok(band.song === first, "a short break is no reason to stop");
band.step("moto", 5 + songSeconds(first) + 10);
ok(band.song !== first && band.song >= 0, "then the next one");
const now = band.song;
band.skip(400);
ok(band.song !== now, "next");
band.step(null, 401);
band.step(null, 405);
ok(band.song === -1 && log.at(-1) === -1, "over");
band.step("sea", 410);
const deep = band.song;
band.step("sea", 410 + songSeconds(deep) + 4);
ok(band.song === deep && log.at(-1) === deep && log.at(-2) === -1, "the only song starts again");
let turns = new Set<number>();
for (const place of ["car"] as TunePlace[]) for (let i = 0; i < 12; i += 1) { band.step(place, 900 + i); band.skip(900 + i); turns.add(band.song); }
ok(turns.size === PLAYLISTS.car.length, "the radio knows them all");
console.log(`soundtrack-tests: ${checks} ok`);
