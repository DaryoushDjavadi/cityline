/** Messages of the plain WebSocket connection (Cloudflare): JSON, with byte arrays appended in binary form. */

const HOLE = "$bytes";

export function encodeMessage(event: string, payload: unknown): string | Uint8Array {
  const parts: Uint8Array[] = [];
  const text = JSON.stringify([event, payload], (_key, value: unknown) => {
    if (value instanceof Uint8Array) {
      parts.push(value);
      return { [HOLE]: value.length };
    }
    return value;
  });
  if (parts.length === 0) return text;
  const head = new TextEncoder().encode(text);
  const out = new Uint8Array(4 + head.length + parts.reduce((sum, part) => sum + part.length, 0));
  new DataView(out.buffer).setUint32(0, head.length);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Null for anything that is not a message of ours. */
export function decodeMessage(data: string | ArrayBuffer): { event: string; payload: unknown } | null {
  try {
    let text = "";
    let at = 0;
    if (typeof data === "string") text = data;
    else {
      const length = new DataView(data).getUint32(0);
      at = 4 + length;
      text = new TextDecoder().decode(new Uint8Array(data, 4, length));
    }
    const message = JSON.parse(text, (_key, value: unknown) => {
      if (typeof data === "string" || !value || typeof value !== "object" || !(HOLE in value)) return value;
      const length = Number((value as Record<string, unknown>)[HOLE]);
      const part = new Uint8Array(data.slice(at, at + length));
      at += length;
      return part;
    }) as unknown;
    if (!Array.isArray(message) || typeof message[0] !== "string") return null;
    return { event: message[0], payload: message[1] ?? undefined };
  } catch {
    return null;
  }
}
