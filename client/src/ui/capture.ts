/** The picture on screen right now, without the menus. Runs right behind the game's own frame, while its canvas is still filled. */
export function captureCanvas(most: number): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    const giveUp = window.setTimeout(() => resolve(null), 1200);
    requestAnimationFrame(() => {
      window.clearTimeout(giveUp);
      try {
        const source = [...document.querySelectorAll("canvas")]
          .map((canvas) => ({ canvas, box: canvas.getBoundingClientRect() }))
          .filter(({ canvas, box }) => canvas.width > 200 && box.width * box.height > 0 && getComputedStyle(canvas).visibility !== "hidden")
          .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height)[0]?.canvas;
        if (!source) return resolve(null);
        const scale = Math.min(1, most / Math.max(source.width, source.height));
        const picture = document.createElement("canvas");
        picture.width = Math.round(source.width * scale);
        picture.height = Math.round(source.height * scale);
        const pen = picture.getContext("2d")!;
        pen.imageSmoothingQuality = "high";
        pen.drawImage(source, 0, 0, picture.width, picture.height);
        resolve(picture);
      } catch {
        resolve(null);
      }
    });
  });
}
