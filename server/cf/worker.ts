/**
 * The whole game on Cloudflare: static files from client/dist, and one Durable Object ("world") that runs the same
 * room server as Node (rooms.ts, routes.ts) and keeps the cities in its own database.
 */
import { DurableObject } from "cloudflare:workers";
import type { Server } from "socket.io";
import { decodeMessage, encodeMessage } from "../../shared/src/wire.ts";
import { flushFiles, openFiles } from "./doFs.ts";
import { MiniApp } from "./miniApp.ts";

interface Env {
  WORLD: DurableObjectNamespace<World>;
}

/** A whole city as a seed is the largest message a player sends. */
const MESSAGE_LIMIT = 4 * 1024 * 1024;

/** Stands in for a socket.io socket in rooms.ts. */
class PlainSocket {
  readonly id = crypto.randomUUID();
  lastSeen = Date.now();
  closeConnection: (() => void) | null = null;
  private readonly handlers = new Map<string, ((payload: unknown) => void)[]>();

  constructor(private readonly ws: WebSocket) {}

  on(event: string, handler: (payload: unknown) => void): void {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
  }

  emit(event: string, payload?: unknown): void {
    try {
      this.ws.send(encodeMessage(event, payload));
    } catch {
      // closing: "disconnect" follows
    }
  }

  disconnect(): void {
    this.closeConnection?.();
  }

  receive(event: string, payload: unknown): void {
    for (const handler of this.handlers.get(event) ?? []) {
      try {
        handler(payload);
      } catch (error) {
        console.error(`[room] ${event}`, error);
      }
    }
  }
}

export class World extends DurableObject<Env> {
  private readonly app = new MiniApp();
  private connected: (socket: PlainSocket) => void = () => undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      openFiles(ctx.storage);
      // Loaded late on purpose: persist.ts reads the stored cities as soon as it is imported
      const [{ attachCityServer }, { attachRoutes }] = await Promise.all([import("../src/rooms.ts"), import("../src/routes.ts")]);
      const io = { on: (_event: string, handler: (socket: PlainSocket) => void) => { this.connected = handler; } };
      attachRoutes(this.app.asExpress(), attachCityServer(io as unknown as Server));
      this.app.get("/api/host", (_request, response) => response.json({ urls: [] }));
    });
  }

  override async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname === "/ws") return this.accept(request);
    const response = await this.app.handle(request);
    if (request.method !== "GET") flushFiles();
    return response;
  }

  private accept(request: Request): Response {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("WebSocket expected", { status: 426 });
    const { 0: client, 1: ws } = new WebSocketPair();
    ws.accept();
    ws.binaryType = "arraybuffer";
    const socket = new PlainSocket(ws);
    this.connected(socket);
    let open = true;
    const close = (): void => {
      if (!open) return;
      open = false;
      try { ws.close(); } catch { /* already closed */ }
      socket.receive("disconnect", undefined);
      flushFiles();
    };
    socket.closeConnection = close;
    ws.addEventListener("message", (event) => {
      if (!open) return;
      const data = event.data as string | ArrayBuffer;
      if (data === "ping") {
        socket.lastSeen = Date.now();
        try { ws.send("pong"); } catch { /* closing */ }
        return;
      }
      if ((typeof data === "string" ? data.length : data.byteLength) > MESSAGE_LIMIT) return;
      const message = decodeMessage(data);
      // "disconnect" is ours alone
      if (message && message.event !== "disconnect") {
        socket.lastSeen = Date.now();
        socket.receive(message.event, message.payload);
      }
    });
    ws.addEventListener("close", close);
    ws.addEventListener("error", close);
    return new Response(null, { status: 101, webSocket: client });
  }
}

/** Nothing in client/dist has this name. Never answer with the start page: a browser would keep it as game code. */
function missingFile(request: Request): Response {
  const url = new URL(request.url);
  const page = request.headers.get("Accept")?.includes("text/html") && !/\.\w+$/.test(url.pathname);
  if (page) return new Response(null, { status: 302, headers: { Location: `/${url.search}`, "Cache-Control": "no-store" } });
  return new Response("Nicht gefunden", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/health") return Response.json({ ok: true, service: "cityline", path: pathname }, { headers: { "Cache-Control": "no-store" } });
    if (pathname === "/ws" || pathname.startsWith("/api/")) return env.WORLD.get(env.WORLD.idFromName("world")).fetch(request);
    return missingFile(request);
  },
} satisfies ExportedHandler<Env>;
