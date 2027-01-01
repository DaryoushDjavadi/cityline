/**
 * Writing `textContent` throws the old text node away and puts in a new one. With many `:has()` rules in the style
 * sheets the browser then checks the whole page again (5 ms on a fast computer), and the displays of the sports write in every frame.
 * Changing the words of the node that is already there costs next to nothing and looks the same.
 */
export function quietText(): void {
  const own = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
  if (!own?.get || !own.set || !own.configurable) return;
  const { get, set } = own;
  Object.defineProperty(Element.prototype, "textContent", {
    configurable: true,
    enumerable: true,
    get,
    set(this: Element, value: unknown) {
      const text = value === null || value === undefined ? "" : String(value);
      const only = this.firstChild;
      if (text !== "" && only?.nodeType === Node.TEXT_NODE && only.nextSibling === null) {
        if (only.nodeValue !== text) only.nodeValue = text;
      } else if (text !== "" || only !== null) set.call(this, text);
    },
  });
}
