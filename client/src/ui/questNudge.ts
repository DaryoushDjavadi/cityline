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
  quest.append(sign);
  const sync = () => {
    const on = !seen().includes(who());
    quest.dataset.nudge = on ? "on" : "off";
  };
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
