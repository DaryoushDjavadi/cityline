import { Game } from "./game/Game.ts";
import { loadFleet } from "./render/cityFleet.ts";
import { loadExternalModels } from "./render/externalModels.ts";
import { loadRoadTiles } from "./render/roadTiles.ts";
import { failSplash, finishSplash, splashProgress } from "./ui/splash.ts";
import { installErrorLog } from "./ui/errorLog.ts";
import { installStorageRoom } from "./storageRoom.ts";
import { quietText } from "./ui/quietText.ts";
import { installNoSelect } from "./ui/noSelect.ts";
import { installSoftKeyboard } from "./ui/softKeyboard.ts";

installErrorLog();
quietText();
try {
  installStorageRoom();
} catch {
  // Storage switched off in this browser: the game runs without it
}
installNoSelect();
installSoftKeyboard();

function start(): void {
  try {
    const canvas = document.querySelector<HTMLCanvasElement>("#view");
    if (!canvas) throw new Error("Canvas fehlt");
    new Game(canvas);
    // Already started by the game; asking again only waits for the same downloads
    finishSplash(() => Promise.allSettled([loadRoadTiles(), loadExternalModels(), loadFleet()]));
  } catch (error) {
    // Without this the splash would stay on "Cityline startet" forever.
    console.error("Cityline konnte nicht starten", error);
    failSplash();
  }
}

splashProgress(34);
// Building the city keeps the page busy: paint the bar first (the timer covers tabs opened in the background)
let started = false;
const startOnce = (): void => {
  if (started) return;
  started = true;
  start();
};
requestAnimationFrame(() => window.setTimeout(startOnce, 0));
window.setTimeout(startOnce, 250);
