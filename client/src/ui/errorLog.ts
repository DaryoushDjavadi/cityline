/** Last script errors of this session, for bug reports. Installed before the game starts. */
const kept: { at: string; text: string }[] = [];

function keep(text: string): void {
  if (kept.length > 0 && kept[kept.length - 1]!.text === text) return;
  kept.push({ at: new Date().toISOString(), text: text.slice(0, 600) });
  if (kept.length > 12) kept.shift();
}

export function installErrorLog(): void {
  window.addEventListener("error", (event) => {
    if (event.message) keep(`${event.message} (${event.filename?.split("/").pop() ?? "?"}:${event.lineno}:${event.colno})`);
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason: unknown = event.reason;
    keep(reason instanceof Error ? (reason.stack ?? reason.message) : String(reason));
  });
}

export function recentErrors(): readonly { at: string; text: string }[] {
  return kept;
}
