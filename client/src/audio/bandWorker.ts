/** Works out the sounds of a song beside the game, so nothing stutters when a song begins. */
import { makeSound } from "./bandSounds.ts";

self.addEventListener("message", (event: MessageEvent<string[]>) => {
  for (const key of event.data) {
    const made = makeSound(key);
    (self as unknown as Worker).postMessage({ key, ...made }, [made.data.buffer as ArrayBuffer]);
  }
});
