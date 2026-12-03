/**
 * Little drawn preview of a ready-made coaster: the track seen from above at an angle (SVG, no
 * textures), higher track lighter, station marked. Cached per layout.
 */
import { PARK_SIZE, parkIndex, trackPath, type Blueprint } from "../../../shared/src/index.ts";

const cache = new Map<string, string>();

export function blueprintThumb(bp: Blueprint, w = 92, h = 64): string {
  const key = `${bp.id}:${w}x${h}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const path = trackPath({ station: parkIndex(PARK_SIZE >> 1, PARK_SIZE >> 1), dir: 0, pieces: bp.pieces });
  const pts = path.points.map((p) => ({ sx: (p.x - p.z * 0.35), sy: p.z * 0.62 - p.y * 0.9, y: p.y }));
  const xs = pts.map((p) => p.sx);
  const ys = pts.map((p) => p.sy);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const scale = Math.min((w - 10) / (Math.max(...xs) - minX || 1), (h - 10) / (Math.max(...ys) - minY || 1));
  const X = (p: { sx: number }) => ((p.sx - minX) * scale + 5).toFixed(1);
  const Y = (p: { sy: number }) => ((p.sy - minY) * scale + 5).toFixed(1);
  const line = (list: typeof pts) => list.map((p, i) => `${i ? "L" : "M"}${X(p)} ${Y(p)}`).join("");
  const ground = line(pts.map((p) => ({ ...p, sy: p.sy + p.y * 0.9 })));
  let top = "";
  const maxY = Math.max(...pts.map((p) => p.y), 1);
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    const t = Math.min(1, Math.max(0, ((a.y + b.y) / 2 - 0.5) / (maxY - 0.5)));
    const col = `rgb(${232},${Math.round(96 + 120 * t)},${Math.round(76 + 70 * t)})`;
    top += `<path d="M${X(a)} ${Y(a)}L${X(b)} ${Y(b)}" stroke="${col}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
  }
  const s0 = pts[0];
  const svg = `<svg class="bp-thumb" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><rect width="${w}" height="${h}" rx="9" fill="#5f8a4a"/><path d="${ground}" stroke="rgba(30,50,20,.45)" stroke-width="3.4" stroke-linejoin="round" fill="none"/>${top}<circle cx="${X(s0)}" cy="${Y(s0)}" r="3.4" fill="#ffe27a" stroke="#6a4a10" stroke-width="1"/></svg>`;
  cache.set(key, svg);
  return svg;
}
