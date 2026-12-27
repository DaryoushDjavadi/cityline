/** Connection to the co-op room: socket.io on the Node server, a plain WebSocket on Cloudflare (build with VITE_NET=ws). */
import { io } from "socket.io-client";
import { decodeMessage, encodeMessage } from "../../../shared/src/wire.ts";

/** The part of socket.io the game uses. */
export interface RoomSocket {
  readonly connected: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(event: string, handler: (payload: any) => void): unknown;
  emit(event: string, payload?: unknown): unknown;
  connect(): unknown;
  disconnect(): unknown;
  removeAllListeners(): unknown;
}

const FIRST_RETRY_MS = 800;
const LAST_RETRY_MS = 5000;
const PING_MS = 20_000;
/** No sign of life for this long: the line is dead, even if the browser has not noticed. */
const SILENCE_MS = 45_000;

class PlainSocket implements RoomSocket {
  connected = false;
  private ws: WebSocket | null = null;
  private wanted = false;
  private retry = FIRST_RETRY_MS;
  private retryTimer = 0;
  private pingTimer = 0;
  private heard = 0;
  private readonly handlers = new Map<string, ((payload: unknown) => void)[]>();

  constructor(private readonly url: string) {
    this.connect();
  }

  on(event: string, handler: (payload: unknown) => void): void {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
  }

  /** Without a connection the message is lost: after a reconnect the room sends its whole state anyway. */
  emit(event: string, payload?: unknown): void {
    if (this.connected) this.ws?.send(encodeMessage(event, payload));
  }

  connect(): void {
    this.wanted = true;
    window.clearTimeout(this.retryTimer);
    if (this.ws) return;
    const ws = new WebSocket(this.url);
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    ws.onopen = () => {
      this.connected = true;
      this.retry = FIRST_RETRY_MS;
      this.heard = Date.now();
      this.pingTimer = window.setInterval(() => {
        if (Date.now() - this.heard > SILENCE_MS) this.drop();
        else ws.send("ping");
      }, PING_MS);
      this.fire("connect", undefined);
    };
    ws.onmessage = (event: MessageEvent<string | ArrayBuffer>) => {
      this.heard = Date.now();
      if (event.data === "pong") return;
      const message = decodeMessage(event.data);
      if (message) this.fire(message.event, message.payload);
    };
    ws.onclose = () => this.drop();
  }

  disconnect(): void {
    this.wanted = false;
    window.clearTimeout(this.retryTimer);
    this.drop();
  }

  removeAllListeners(): void {
    this.handlers.clear();
  }

  private drop(): void {
    const ws = this.ws;
    if (!ws) return;
    this.ws = null;
    window.clearInterval(this.pingTimer);
    ws.onopen = ws.onmessage = ws.onclose = null;
    ws.close();
    const was = this.connected;
    this.connected = false;
    if (this.wanted) {
      this.retryTimer = window.setTimeout(() => this.connect(), this.retry);
      this.retry = Math.min(LAST_RETRY_MS, this.retry * 1.6);
    }
    if (was) this.fire("disconnect", this.wanted ? "transport close" : "io client disconnect");
    else this.fire("connect_error", undefined);
  }

  private fire(event: string, payload: unknown): void {
    for (const handler of this.handlers.get(event) ?? []) handler(payload);
  }
}

export function openRoomSocket(origin: string): RoomSocket {
  if (import.meta.env.VITE_NET === "ws") return new PlainSocket(origin.replace(/^http/, "ws") + "/ws");
  return io(origin, { reconnection: true, reconnectionDelay: FIRST_RETRY_MS, reconnectionAttempts: Infinity }) as unknown as RoomSocket;
}
