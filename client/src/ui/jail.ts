/** Caught: a short time behind bars. Whoever turns the lock at the right moment three times is out sooner. */
import "./jail.css";
import { playSfx, playSound } from "../audio/sfx.ts";

const WAIT = 25;
const PINS = 3;

let end: (() => void) | null = null;
export const inJail = (): boolean => end !== null;

export function goToJail(done: (broke: boolean) => void): void {
  end?.();
  if (document.pointerLockElement) document.exitPointerLock();
  const root = document.createElement("div");
  root.id = "jail";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Im Gefängnis");
  const bars = Array.from({ length: 9 }, (_, i) => `<rect x="${i * 50 - 6}" y="0" width="12" height="240"/>`).join("");
  root.innerHTML = `<section><h2>Erwischt!</h2>
    <div class="jl-cell"><svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="400" height="240" fill="#8d7b84"/><path fill="#7d6b75" d="M0 60h400v4H0zM0 122h400v4H0zM70 0h4v60h-4zM230 0h4v60h-4zM140 64h4v58h-4zM310 64h4v58h-4z"/>
      <rect y="182" width="400" height="58" fill="#5b4c58"/><rect x="262" y="26" width="76" height="62" rx="4" fill="#4a3d48"/><rect x="268" y="32" width="64" height="50" fill="#8fc9e8"/><path stroke="#5b4c58" stroke-width="6" d="M284 32v50M300 32v50M316 32v50"/>
      <rect x="24" y="150" width="150" height="14" rx="4" fill="#a8794f"/><path fill="#6b4d36" d="M32 164h8v32h-8zM158 164h8v32h-8z"/><rect x="28" y="138" width="44" height="14" rx="6" fill="#f6ebd9"/>
      <g fill="#5b4c58"><g class="jl-bars">${bars}</g><rect y="0" width="400" height="12"/><rect y="228" width="400" height="12"/></g></svg>
      <svg class="jl-lock" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="#f5b83a"/><circle cx="60" cy="60" r="52" fill="none" stroke="#c98a1e" stroke-width="6"/><path class="jl-zone" fill="none" stroke="#2f9c9c" stroke-width="13"/><circle cx="60" cy="60" r="13" fill="#5b4c58"/><rect class="jl-pin" x="57" y="12" width="6" height="42" rx="3" fill="#d9482c"/></svg>
    </div>
    <p>Du kommst in <b class="jl-left">${WAIT}</b> Sekunden frei. Oder du knackst das Schloss: Drück, wenn der rote Stift im grünen Feld ist.</p>
    <div class="jl-row"><span class="jl-pins" aria-hidden="true">${"<i></i>".repeat(PINS)}</span><button type="button">Drücken</button></div></section>`;
  document.body.append(root);
  const pin = root.querySelector<SVGRectElement>(".jl-pin")!;
  const zone = root.querySelector<SVGPathElement>(".jl-zone")!;
  const left = root.querySelector<HTMLElement>(".jl-left")!;
  const button = root.querySelector("button")!;
  const dots = [...root.querySelectorAll(".jl-pins i")];
  let [angle, spin, time, open, hold] = [0, 2.3, WAIT, 0, 0];
  let from = 1.4;
  let wide = 0.95;
  const place = (): void => {
    const at = (a: number): string => `${(60 + Math.sin(a) * 44).toFixed(1)} ${(60 - Math.cos(a) * 44).toFixed(1)}`;
    zone.setAttribute("d", `M${at(from)}A44 44 0 0 1 ${at(from + wide)}`);
  };
  place();
  const finish = (broke: boolean): void => {
    if (end !== close) return;
    close();
    done(broke);
  };
  const press = (): void => {
    if (hold > 0) return;
    const off = (((angle - from) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (off <= wide) {
      dots[open]!.classList.add("on");
      open += 1;
      playSfx("toggle");
      if (open >= PINS) {
        root.classList.add("out");
        playSfx("achievement");
        hold = 9;
        window.setTimeout(() => finish(true), 700);
        return;
      }
      spin = -spin * 1.22;
      wide *= 0.86;
      from = (from + 2 + Math.random() * 2.4) % (Math.PI * 2);
      place();
    } else {
      playSound("liftMast", 0.6);
      hold = 0.8;
      root.classList.remove("miss");
      void root.offsetWidth;
      root.classList.add("miss");
    }
  };
  const onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.code !== "Space" && e.code !== "Enter") return;
    e.preventDefault();
    if (e.type === "keydown" && !e.repeat) press();
  };
  let raf = 0;
  let last = performance.now();
  const frame = (now: number): void => {
    const real = (now - last) / 1000;
    const dt = Math.min(0.1, real);
    last = now;
    raf = requestAnimationFrame(frame);
    if (open >= PINS) return;
    time -= real;
    if (hold > 0) hold -= dt;
    else angle += spin * dt;
    pin.setAttribute("transform", `rotate(${((angle * 180) / Math.PI).toFixed(1)} 60 60)`);
    const text = String(Math.max(0, Math.ceil(time)));
    if (left.textContent !== text) left.textContent = text;
    if (time <= 0) finish(false);
  };
  const close = (): void => {
    end = null;
    cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", onKey, true);
    root.remove();
  };
  end = close;
  button.addEventListener("pointerdown", (e) => { e.preventDefault(); press(); });
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);
  raf = requestAnimationFrame(frame);
}
/** Without an end, for leaving the city meanwhile. */
export const leaveJail = (): void => end?.();
