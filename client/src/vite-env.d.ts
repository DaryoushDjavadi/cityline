/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 0.137: game server origin for a separate static client (e.g. Render Static Site), e.g. https://cityline.onrender.com */
  readonly VITE_SERVER_URL?: string;
}
