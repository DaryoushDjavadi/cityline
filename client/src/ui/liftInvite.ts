/** "Paulus sitzt im Lift": take the place beside a friend. Stays as long as there is a free one, or until it is put away. */
import type { LiftSeat } from "../../../shared/src/index.ts";

let el: HTMLElement | null = null;
let shownFor = "";
let putAway = "";

export function showLiftInvite(friend: LiftSeat | null, join: (cell: number) => void): void {
  if (!friend) putAway = "";
  const key = friend && friend.id !== putAway ? `${friend.id}:${friend.cell}` : "";
  if (key === shownFor) return;
  shownFor = key;
  el?.remove();
  el = null;
  if (!friend || !key) return;
  el = document.createElement("div");
  el.id = "lift-invite";
  el.className = "cl-note";
  el.setAttribute("role", "status");
  el.innerHTML = '<span></span><button type="button">Dazusetzen</button><button type="button" class="ub-later" aria-label="Schließen">×</button>';
  el.querySelector("span")!.textContent = `${friend.name} sitzt im Lift`;
  const [go, later] = el.querySelectorAll("button");
  go!.addEventListener("click", () => join(friend.cell));
  later!.addEventListener("click", () => {
    putAway = friend.id;
    showLiftInvite(friend, join);
  });
  document.body.appendChild(el);
}
