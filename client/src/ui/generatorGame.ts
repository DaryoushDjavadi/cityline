/** Emergency generator: a small cable puzzle in a card. Tapping turns a piece; once everything glows, the generator starts. */
import "./generatorGame.css";
import { E, lit, makePuzzle, N, S, starsFor, turned, W } from "../game/cablePuzzle.ts";
import { playSfx } from "../audio/sfx.ts";

const SIZE = 5;

export function openGeneratorGame(onDone: (stars: 1 | 2 | 3) => void): void {
  document.querySelector("#generator-game")?.remove();
  const puzzle = makePuzzle(SIZE, Math.random);
  const start = performance.now();
  const turns = new Array<number>(SIZE * SIZE).fill(0);
  const box = document.createElement("section");
  box.id = "generator-game";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Notstrom: Kabel verbinden");
  const card = document.createElement("div");
  card.className = "gg-card";
  const head = document.createElement("header");
  const title = document.createElement("strong");
  title.textContent = "Notstrom";
  const clock = document.createElement("span");
  clock.className = "gg-clock";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "gg-x";
  close.textContent = "×";
  close.setAttribute("aria-label", "Schließen");
  head.append(title, clock, close);
  const note = document.createElement("p");
  note.textContent = "Kabel antippen und drehen, bis alles leuchtet.";
  const field = document.createElement("div");
  field.className = "gg-field";
  field.style.setProperty("--n", String(SIZE));
  const pieces = puzzle.ends.map((ends, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", `Kabel ${(i % SIZE) + 1}, ${Math.floor(i / SIZE) + 1} drehen`);
    const arms = [[N, "M50 50V0"], [E, "M50 50H100"], [S, "M50 50V100"], [W, "M50 50H0"]] as const;
    const way = arms.filter(([bit]) => ends & bit).map(([, d]) => d).join("");
    const last = arms.filter(([bit]) => ends & bit).length === 1;
    const mid = i === puzzle.source
      ? '<rect class="gg-gen" x="22" y="26" width="56" height="48" rx="9"/><path class="gg-bolt" d="M54 30 38 53h11l-3 18 17-24H52Z"/>'
      : last ? '<path class="gg-home" d="M50 22 78 46v30H22V46Z"/><path class="gg-win" d="M41 52h18v16H41Z"/>' : '<circle class="gg-knot" cx="50" cy="50" r="9"/>';
    // The house and the generator stay upright, only the cable turns
    button.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><g class="gg-turn"><path class="gg-coat" d="${way}"/><path class="gg-core" d="${way}"/></g>${mid}</svg>`;
    button.addEventListener("click", () => {
      if (box.dataset.done) return;
      puzzle.ends[i] = turned(puzzle.ends[i]!);
      turns[i]! += 1;
      button.querySelector<SVGGElement>(".gg-turn")!.style.transform = `rotate(${turns[i]! * 90}deg)`;
      playSfx("click");
      paint();
    });
    field.append(button);
    return button;
  });
  card.append(head, note, field);
  box.append(card);
  document.body.append(box);
  const tick = window.setInterval(() => {
    const s = Math.floor((performance.now() - start) / 1000);
    clock.textContent = `${"★".repeat(starsFor(s))}${"☆".repeat(3 - starsFor(s))} ${s} s`;
  }, 250);
  const end = (): void => {
    window.clearInterval(tick);
    window.removeEventListener("keydown", key, true);
    box.remove();
  };
  const key = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.stopPropagation();
      end();
    }
  };
  window.addEventListener("keydown", key, true);
  close.addEventListener("click", end);
  for (const type of ["pointerdown", "pointermove", "wheel", "touchmove"]) box.addEventListener(type, (event) => event.stopPropagation());
  function paint(): void {
    const on = lit(puzzle);
    pieces.forEach((piece, i) => piece.classList.toggle("on", on.has(i)));
    if (on.size < pieces.length || box.dataset.done) return;
    box.dataset.done = "1";
    const stars = starsFor((performance.now() - start) / 1000);
    window.clearInterval(tick);
    note.textContent = `Läuft! ${"★".repeat(stars)}`;
    window.setTimeout(() => {
      end();
      onDone(stars);
    }, 900);
  }
  paint();
}
