/** Lies over everything during the Stadtrundfahrt: hides the panels, any touch or key ends it. */
import "./tourCover.css";

export function showTourCover(onEnd: () => void): () => void {
  document.getElementById("tour-cover")?.remove();
  const root = document.createElement("button");
  root.id = "tour-cover";
  root.type = "button";
  root.setAttribute("aria-label", "Stadtrundfahrt beenden");
  root.innerHTML = "<span><b>Stadtrundfahrt</b>Tippen beendet sie</span>";
  // The click that started the tour must not end it
  const since = performance.now();
  const end = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    if (performance.now() - since < 400) return;
    onEnd();
  };
  root.addEventListener("click", end);
  root.addEventListener("wheel", end, { passive: false });
  window.addEventListener("keydown", end, true);
  document.body.append(root);
  document.body.classList.add("on-tour");
  return () => {
    window.removeEventListener("keydown", end, true);
    document.body.classList.remove("on-tour");
    root.remove();
  };
}
