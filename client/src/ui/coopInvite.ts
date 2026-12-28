/** "Paulus sitzt im Lift", "Paulus ist in der Mine": join a friend with one tap. Stays as long as it is possible, or until it is put away. */
export interface CoopInvite {
  /** Friend and place; a new one is offered again after an earlier one was put away. */
  key: string;
  text: string;
  button: string;
  join: () => void;
}

let el: HTMLElement | null = null;
let shownFor = "";
let putAway = "";

export function showCoopInvite(offer: CoopInvite | null): void {
  if (!offer) putAway = "";
  const key = offer && offer.key !== putAway ? offer.key : "";
  if (key === shownFor) return;
  shownFor = key;
  el?.remove();
  el = null;
  if (!offer || !key) return;
  el = document.createElement("div");
  el.id = "coop-invite";
  el.className = "cl-note";
  el.setAttribute("role", "status");
  el.innerHTML = '<span></span><button type="button"></button><button type="button" class="ub-later" aria-label="Schließen">×</button>';
  el.querySelector("span")!.textContent = offer.text;
  const [go, later] = el.querySelectorAll("button");
  go!.textContent = offer.button;
  go!.addEventListener("click", () => offer.join());
  later!.addEventListener("click", () => {
    putAway = offer.key;
    showCoopInvite(offer);
  });
  document.body.appendChild(el);
}
