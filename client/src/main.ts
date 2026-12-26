import { Game } from "./game/Game.ts";
import { failSplash, finishSplash } from "./ui/splash.ts";
import { installNoSelect } from "./ui/noSelect.ts";

installNoSelect();

try {
  const canvas = document.querySelector<HTMLCanvasElement>("#view");
  if (!canvas) throw new Error("Canvas fehlt");
  new Game(canvas);
  finishSplash();
} catch (error) {
  // Without this the splash would claim "Server wacht kurz auf" forever.
  console.error("Cityline konnte nicht starten", error);
  failSplash();
}
