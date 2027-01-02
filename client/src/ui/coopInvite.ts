/** "Paulus sitzt im Lift", "Paulus ist in der Mine": join a friend with one tap. Shrinks to a round sign after a while. Stays as long as it is possible, or until it is put away. */
export interface CoopInvite {
  /** Friend and place; a new one is offered again after an earlier one was put away. */
  key: string;
  text: string;
  button: string;
  join: () => void;
  /** Put away with the cross. */
  away?: () => void;
  /** Does not shrink: it is over in a moment anyway. */
  stay?: boolean;
}

const SHRINK_MS = 8000;

let el: HTMLElement | null = null;
let shownFor = "";
let putAway = "";
let timer = 0;

export function showCoopInvite(offer: CoopInvite | null): void {
  if (!offer) putAway = "";
  const key = offer && offer.key !== putAway ? offer.key : "";
  if (key === shownFor) return;
  shownFor = key;
  window.clearTimeout(timer);
  el?.remove();
  el = null;
  if (!offer || !key) return;
  el = document.createElement("div");
  el.id = "coop-invite";
  el.className = "cl-note";
  el.setAttribute("role", "status");
  el.innerHTML = '<button type="button" class="ci-small" aria-label="Einladung zeigen"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M18 8v7M14.500 11.500h7"/></svg></button><span></span><button type="button"></button><button type="button" class="ub-later" aria-label="Schließen">×</button>';
  el.querySelector("span")!.textContent = offer.text;
  const card = el;
  const shrink = (): void => { if (!offer.stay) timer = window.setTimeout(() => card.classList.add("small"), SHRINK_MS); };
  const [open, go, later] = el.querySelectorAll("button");
  go!.textContent = offer.button;
  go!.addEventListener("click", () => offer.join());
  open!.title = offer.text;
  open!.addEventListener("click", () => {
    card.classList.remove("small");
    shrink();
  });
  shrink();
  later!.addEventListener("click", () => {
    putAway = offer.key;
    offer.away?.();
    showCoopInvite(offer);
  });
  document.body.appendChild(el);
}
