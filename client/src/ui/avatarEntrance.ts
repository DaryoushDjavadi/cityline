/** Short scene after a character was made: seen from head to toe with its name and a cheer, then the camera rides up to the face. Any tap skips it. Styles: `figur.css`. */
import { AvatarPreviewStage } from "../render/avatarStage.ts";
import type { AvatarConfig } from "./avatarConfig.ts";

export function playAvatarEntrance(name: string, config: AvatarConfig): void {
  const root = document.createElement("div");
  root.id = "avatar-entrance";
  root.setAttribute("role", "status");
  const host = document.createElement("div");
  host.className = "fa-stage";
  root.append(host);
  document.body.append(root);
  const stage = new AvatarPreviewStage(host, { ...config, expression: "grin" });
  const title = document.createElement("p");
  title.className = "fa-name";
  title.innerHTML = "<span>Hallo,</span><b></b>";
  const word = title.querySelector("b")!;
  word.textContent = name;
  // Long names get smaller letters instead of running out of the picture
  word.style.setProperty("--n", String(Math.max(6, name.length)));
  host.append(title);
  const wide = window.innerWidth > window.innerHeight;
  stage.look(wide ? { y: 0.95, d: 4.5, yaw: 0.2 } : { y: 1.12, d: 4.6, yaw: 0.2 });
  if (wide) stage.place(-0.82);

  const timers = [
    window.setTimeout(() => stage.play("cheer"), 350),
    window.setTimeout(() => {
      stage.pace = 3.2;
      stage.look(wide ? { y: 1.38, d: 1.55, yaw: 0.16 } : { y: 1.4, d: 1.15, yaw: 0.16 });
      if (wide) stage.place(-0.3, true);
      root.classList.add("near");
    }, 2000),
    window.setTimeout(() => stage.play("wink"), 3200),
    window.setTimeout(() => root.classList.add("out"), 4500),
    window.setTimeout(() => end(), 4850),
  ];
  const resize = (): void => stage.resize();
  const skip = (ev: KeyboardEvent): void => {
    if (ev.key === "Escape" || ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      end();
    }
  };
  const end = (): void => {
    for (const id of timers) window.clearTimeout(id);
    window.removeEventListener("resize", resize);
    window.removeEventListener("keydown", skip, true);
    if (!root.isConnected) return;
    root.remove();
    stage.dispose();
  };
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", skip, true);
  root.addEventListener("click", end);
}
