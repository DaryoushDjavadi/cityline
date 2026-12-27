/**
 * 0.139: new players often miss that the quest banner opens the first task. Until it is tapped once
 * (remembered per player name in localStorage), it glows gently and carries a small sign
 * "Tippen für deine erste Aufgabe". Absolutely positioned — the top HUD layout does not move.
 */
const KEY = "cityline.questTapped";

function seen(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

export function initQuestNudge(playerName: () => string): void {
  const quest = document.querySelector<HTMLElement>("#quest");
  const button = document.querySelector<HTMLButtonElement>("#open-brief");
  if (!quest || !button) return;
  const who = () => (playerName() || "?").toLowerCase();
  const sign = document.createElement("span");
  sign.className = "quest-nudge";
  sign.setAttribute("aria-hidden", "true");
  sign.textContent = "Tippen für deine erste Aufgabe";
  // 0.140: the sign lives on <body> (fixed) — inside the top bar it was clipped on the iPhone.
  document.body.append(sign);
  const place = () => {
    // Already tapped once: nothing to measure, for the rest of the game
    if (quest.dataset.nudge !== "on") {
      if (sign.dataset.on !== "off") sign.dataset.on = "off";
      return;
    }
    const rect = quest.getBoundingClientRect();
    const hidden =
      quest.dataset.collapsed === "on" || rect.width < 40 || quest.offsetParent === null ||
      document.body.dataset.dive === "on" || document.body.dataset.park === "on" || document.body.dataset.walk === "on" ||
      document.querySelector("#lobby")?.hasAttribute("hidden") === false ||
      document.querySelector("#notes")?.hasAttribute("hidden") === false ||
      document.querySelector("#level-end")?.hasAttribute("hidden") === false ||
      document.querySelector("#name-gate")?.hasAttribute("hidden") === false ||
      document.querySelector("#avatar-editor:not([hidden])") !== null ||
      document.querySelector(".avatar-editor-backdrop:not([hidden])") !== null ||
      document.querySelector(".sea-book:not([hidden])") !== null ||
      document.querySelector("[role='dialog']:not([hidden])") !== null ||
      // The first-run tip under the banner already explains it; the sign would cover its title.
      (document.querySelector<HTMLElement>("#quest-hint-ok")?.offsetParent ?? null) !== null;
    const show = hidden ? "off" : "on";
    if (sign.dataset.on !== show) sign.dataset.on = show;
    if (hidden) return;
    const margin = 8;
    const width = sign.offsetWidth;
    const mid = rect.left + rect.width / 2;
    const left = Math.max(margin, Math.min(window.innerWidth - margin - width, mid - width / 2));
    const at = `${Math.round(left)}px`;
    const top = `${Math.round(rect.bottom + 4)}px`;
    if (sign.style.left !== at) sign.style.left = at;
    if (sign.style.top !== top) sign.style.top = top;
  };
  const sync = () => {
    const on = !seen().includes(who());
    quest.dataset.nudge = on ? "on" : "off";
    place();
  };
  window.addEventListener("resize", place);
  window.setInterval(place, 400);
  button.addEventListener("click", () => {
    const list = seen();
    if (!list.includes(who())) {
      list.push(who());
      try {
        localStorage.setItem(KEY, JSON.stringify(list.slice(-20)));
      } catch {
        /* private mode: the glow just stays for this session */
      }
    }
    quest.dataset.nudge = "off";
  });
  sync();
  // The name can change on the lobby screen; check again when the game becomes visible.
  window.addEventListener("focus", sync);
  document.addEventListener("visibilitychange", sync);
  window.setTimeout(sync, 1500);
}
