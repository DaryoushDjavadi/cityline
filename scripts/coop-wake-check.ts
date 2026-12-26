/** 0.214: two real players on one boat (needs a running server, CITYLINE_URL): seats, poses, swap, leaving. */
import { io, type Socket } from "socket.io-client";
import { cityToSave, createCity, type WakeSeats } from "../shared/src/index.ts";

const base = process.env.CITYLINE_URL ?? "http://127.0.0.1:8787";
const room = "wake-check";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let failed = 0;
function ok(cond: boolean, label: string): void {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed += 1;
}

interface Client {
  socket: Socket;
  seats: WakeSeats | null;
  poses: { boat?: { x: number }; rider?: { points: number } }[];
}
async function join(name: string): Promise<Client> {
  const socket = io(base, { transports: ["websocket"] });
  const client: Client = { socket, seats: null, poses: [] };
  socket.on("wakeSeats", (seats: WakeSeats) => { client.seats = seats; });
  socket.on("wakePose", (pose: Client["poses"][number]) => client.poses.push(pose));
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`join timeout ${name}`)), 8000);
    socket.on("welcome", () => { clearTimeout(timer); resolve(); });
    socket.on("connect", () => socket.emit("join", { room, name, clientId: `wake-${name}-01` }));
  });
  return client;
}

async function main(): Promise<void> {
  await fetch(`${base}/api/cities`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cityToSave(createCity(), "Wake", room)) });
  const mia = await join("Mia");
  const ben = await join("Ben");
  mia.socket.emit("wakeSeat", { role: "driver" });
  await wait(150);
  ben.socket.emit("wakeSeat", { role: "driver" });
  await wait(150);
  ok(mia.seats?.driver?.name === "Mia" && mia.seats?.rider?.name === "Ben", "second player gets the free seat on the rope");
  const boat = { x: 12, z: 5, yaw: 1, speed: 14, turnRate: 0 };
  mia.socket.emit("wakePose", { boat });
  ben.socket.emit("wakePose", { boat: { ...boat, x: 99 }, rider: { points: 250 } });
  await wait(150);
  ok(ben.poses.at(-1)?.boat?.x === 12, "rider sees the boat of the driver");
  ok(mia.poses.at(-1)?.rider?.points === 250 && !mia.poses.at(-1)?.boat, "driver sees the rider, who cannot move the boat");
  ben.socket.emit("wakeSwap");
  await wait(150);
  ok(mia.seats?.driver?.name === "Mia" && mia.seats.swapAsk !== null, "a swap needs both players");
  mia.socket.emit("wakeSwap");
  await wait(150);
  ok(ben.seats?.driver?.name === "Ben" && ben.seats?.rider?.name === "Mia", "after both agree the roles are swapped");
  ben.socket.disconnect();
  await wait(300);
  ok(mia.seats?.driver === null && mia.seats?.rider?.name === "Mia", "when a player leaves the seat is free (the computer takes the helm)");
  mia.socket.disconnect();
  console.log(failed ? `${failed} FAILED` : "coop-wake-check: ALL PASSED");
  process.exit(failed ? 1 : 0);
}
void main();
