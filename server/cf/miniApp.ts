/** Just enough of Express for routes.ts and bugReports.ts, on top of fetch requests. */
import type { Express } from "express";

const BODY_LIMIT = 2 * 1024 * 1024;

interface MiniRequest {
  body: unknown;
  headers: Record<string, string>;
  params: Record<string, string>;
  query: Record<string, string>;
  path: string;
  socket: { remoteAddress: string | undefined };
}

class MiniResponse {
  readonly headers = new Headers({ "Cache-Control": "no-store" });
  readonly sent: Promise<Response>;
  private code = 200;
  private finish!: (response: Response) => void;

  constructor() {
    this.sent = new Promise((resolve) => { this.finish = resolve; });
  }

  setHeader(name: string, value: string): this {
    this.headers.set(name, value);
    return this;
  }

  type(value: string): this {
    return this.setHeader("Content-Type", value);
  }

  status(code: number): this {
    this.code = code;
    return this;
  }

  json(value: unknown): void {
    this.type("application/json; charset=utf-8").send(JSON.stringify(value));
  }

  send(body: string | Uint8Array): void {
    this.finish(new Response(body as BodyInit, { status: this.code, headers: this.headers }));
  }
}

type Handler = (request: MiniRequest, response: MiniResponse) => unknown;

export class MiniApp {
  private readonly routes: { method: string; parts: string[]; handler: Handler }[] = [];

  get(path: string, handler: Handler): void { this.add("GET", path, handler); }
  post(path: string, handler: Handler): void { this.add("POST", path, handler); }
  delete(path: string, handler: Handler): void { this.add("DELETE", path, handler); }

  asExpress(): Express {
    return this as unknown as Express;
  }

  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const parts = url.pathname.split("/");
    for (const route of this.routes) {
      if (route.method !== request.method || route.parts.length !== parts.length) continue;
      const params: Record<string, string> = {};
      try {
        if (!route.parts.every((part, i) => (part.startsWith(":") ? Boolean((params[part.slice(1)] = decodeURIComponent(parts[i]!))) : part === parts[i]))) continue;
      } catch {
        break;
      }
      let body: unknown;
      if (request.method === "POST") {
        const text = await request.text();
        if (text.length > BODY_LIMIT) return Response.json({ ok: false, reason: "too_large" }, { status: 413 });
        try {
          body = text ? JSON.parse(text) : {};
        } catch {
          return Response.json({ ok: false, reason: "bad_json" }, { status: 400 });
        }
      }
      const response = new MiniResponse();
      await route.handler({
        body,
        params,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        headers: Object.fromEntries(request.headers),
        socket: { remoteAddress: request.headers.get("cf-connecting-ip") ?? undefined },
      }, response);
      return response.sent;
    }
    return Response.json({ ok: false, reason: "missing" }, { status: 404 });
  }

  private add(method: string, path: string, handler: Handler): void {
    this.routes.push({ method, parts: path.split("/"), handler });
  }
}
