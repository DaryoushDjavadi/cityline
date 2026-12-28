/**
 * A full browser storage must never stop the game (a phone holds only three or four cities).
 * Small notes such as settings or keys first push out what can be drawn again, and otherwise are simply not kept.
 * Cities are large: their writers handle a refusal themselves and tell the player.
 */
const SMALL = 20_000;
const REDRAWN = ["cityline.coast.", "cityline.facts."];

export function installStorageRoom(): void {
  const proto = Object.getPrototypeOf(window.localStorage) as Storage;
  const write = proto.setItem;
  proto.setItem = function (this: Storage, key: string, value: string): void {
    try {
      write.call(this, key, value);
      return;
    } catch (error) {
      if (String(value).length > SMALL) throw error;
    }
    for (const old of Object.keys(this)) if (old !== key && REDRAWN.some((start) => old.startsWith(start))) this.removeItem(old);
    try {
      write.call(this, key, value);
    } catch (error) {
      console.warn("Speicher voll, nicht gemerkt:", key, error);
    }
  };
}
