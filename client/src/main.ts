import { Game } from "./game/Game.ts";
import { finishSplash } from "./ui/splash.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#view");
if (!canvas) throw new Error("Canvas fehlt");
new Game(canvas);
finishSplash();
