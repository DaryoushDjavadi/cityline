import { Game } from "./game/Game.ts";
import { finishSplash } from "./ui/splash.ts";
import { installNoSelect } from "./ui/noSelect.ts";

installNoSelect();

const canvas = document.querySelector<HTMLCanvasElement>("#view");
if (!canvas) throw new Error("Canvas fehlt");
new Game(canvas);
finishSplash();
