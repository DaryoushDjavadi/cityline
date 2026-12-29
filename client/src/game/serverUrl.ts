// In Vite dev the server runs separately on port 8787.
// In a production build the same Node process serves the client, API and WebSockets –
// unless VITE_SERVER_URL is set (0.137: the instant static client on a CDN talks to the game server).
// The figures and boards load pictures from here and are also built in tests, outside a browser
const browser = typeof location !== "undefined";
const DEV_SERVER = browser ? `http://${location.hostname}:8787` : "";
const REMOTE_SERVER = (browser ? import.meta.env.VITE_SERVER_URL ?? "" : "").trim().replace(/\/+$/, "");

export const isDevServer = browser && import.meta.env.DEV;

/** Origin for socket.io. */
export function socketUrl(): string {
  if (isDevServer) return DEV_SERVER;
  return REMOTE_SERVER || location.origin;
}

/** URL for an API path such as "/api/rooms". Relative in production (absolute with VITE_SERVER_URL). */
export function apiUrl(path: string): string {
  if (isDevServer) return `${DEV_SERVER}${path}`;
  return REMOTE_SERVER ? `${REMOTE_SERVER}${path}` : path;
}
