/** Saved storm damage. Optional in CityProgress so older saves load unchanged. */
export type StormDamageCause = "lightning" | "flood" | "wind" | "tornado";

export interface DamagedBuilding {
  cell: number;
  severity: 1 | 2 | 3;
  cause: StormDamageCause;
  /** Cost in € charged when construction workers repair this building. */
  repairCost: number;
  /** 0 = freshly damaged, 1 = fully repaired. */
  progress: number;
  /** True once repair cost has been deducted from city funds. */
  paid: boolean;
  createdAt: number;
}

export const MAX_STORM_DAMAGE = 256;
const MAX_CELL = 128 * 128;
const CAUSES: readonly string[] = ["lightning", "flood", "wind", "tornado"];
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function cleanDamagedBuilding(raw: unknown): DamagedBuilding | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const d = raw as Record<string, unknown>;
  if (!finite(d.cell) || !Number.isInteger(d.cell) || d.cell < 0 || d.cell >= MAX_CELL) return null;
  if (d.severity !== 1 && d.severity !== 2 && d.severity !== 3) return null;
  if (typeof d.cause !== "string" || !CAUSES.includes(d.cause)) return null;
  if (finite(d.progress) && d.progress >= 1) return null;
  const severity = d.severity;
  const fallback = severity === 3 ? 1400 : severity === 2 ? 750 : 350;
  return {
    cell: d.cell,
    severity,
    cause: d.cause as StormDamageCause,
    repairCost: finite(d.repairCost) && d.repairCost >= 0 ? Math.min(10_000, Math.round(d.repairCost)) : fallback,
    progress: finite(d.progress) ? Math.max(0, Math.min(1, d.progress)) : 0,
    paid: d.paid === true,
    createdAt: finite(d.createdAt) ? Math.max(0, d.createdAt) : 0,
  };
}

export function cleanStormDamage(raw: unknown): DamagedBuilding[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: DamagedBuilding[] = [];
  const seen = new Set<number>();
  const scan = Math.min(raw.length, MAX_STORM_DAMAGE * 4);
  for (let i = 0; i < scan && out.length < MAX_STORM_DAMAGE; i += 1) {
    const d = cleanDamagedBuilding(raw[i]);
    if (!d || seen.has(d.cell)) continue;
    seen.add(d.cell);
    out.push(d);
  }
  return out.length > 0 ? out : undefined;
}

/** One building changed by a coop client. createdAt identifies the damage so a late update cannot revive a repaired building. */
export interface StormDamageChange {
  op: "add" | "update" | "remove";
  cell: number;
  createdAt: number;
  damage?: DamagedBuilding;
}

export function cleanStormDamageChanges(raw: unknown): StormDamageChange[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_STORM_DAMAGE * 2) return null;
  const out: StormDamageChange[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const c = item as Record<string, unknown>;
    if (!finite(c.cell) || !Number.isInteger(c.cell) || c.cell < 0 || c.cell >= MAX_CELL) return null;
    if (!finite(c.createdAt) || c.createdAt < 0) return null;
    if (c.op === "remove") {
      out.push({ op: "remove", cell: c.cell, createdAt: c.createdAt });
    } else if (c.op === "add" || c.op === "update") {
      const d = cleanDamagedBuilding(c.damage);
      if (!d || d.cell !== c.cell || d.createdAt !== c.createdAt) return null;
      out.push({ op: c.op, cell: c.cell, createdAt: c.createdAt, damage: d });
    } else return null;
  }
  return out;
}

export function sameStormDamage(a: DamagedBuilding | undefined, b: DamagedBuilding | undefined, ignoreProgress = false): boolean {
  if (!a || !b) return a === b;
  return a.cell === b.cell && a.createdAt === b.createdAt && a.severity === b.severity && a.cause === b.cause
    && a.repairCost === b.repairCost && a.paid === b.paid && (ignoreProgress || a.progress === b.progress);
}

export function diffStormDamage(base: ReadonlyMap<number, DamagedBuilding>, current: readonly DamagedBuilding[]): StormDamageChange[] {
  const changes: StormDamageChange[] = [];
  const now = new Map<number, DamagedBuilding>();
  for (const d of current) now.set(d.cell, d);
  for (const [cell, old] of base) {
    const d = now.get(cell);
    if (!d || d.createdAt !== old.createdAt) changes.push({ op: "remove", cell, createdAt: old.createdAt });
  }
  for (const [cell, d] of now) {
    const old = base.get(cell);
    if (!old || old.createdAt !== d.createdAt) changes.push({ op: "add", cell, createdAt: d.createdAt, damage: { ...d } });
    else if (!sameStormDamage(old, d)) changes.push({ op: "update", cell, createdAt: d.createdAt, damage: { ...d } });
  }
  return changes;
}

/** Three-way merge: keep local changes not yet sent, accept changes made by other players. */
export function mergeStormDamage(
  base: ReadonlyMap<number, DamagedBuilding>,
  localEntries: readonly DamagedBuilding[],
  serverEntries: readonly DamagedBuilding[],
): DamagedBuilding[] {
  const local = new Map(localEntries.map((d) => [d.cell, d]));
  const server = new Map(serverEntries.map((d) => [d.cell, d]));
  const cells = new Set<number>([...server.keys(), ...local.keys(), ...base.keys()]);
  const out: DamagedBuilding[] = [];
  for (const cell of cells) {
    const b = base.get(cell);
    const l = local.get(cell);
    const s = server.get(cell);
    let result: DamagedBuilding | undefined;
    if (sameStormDamage(l, b)) result = s;
    else if (sameStormDamage(s, b)) result = l;
    else if (!s) result = l && (!b || l.createdAt !== b.createdAt) ? l : undefined;
    else if (!l) result = !b || s.createdAt !== b.createdAt ? s : undefined;
    else if (l.createdAt !== s.createdAt) result = s;
    else if (l.severity > s.severity) result = { ...l, paid: l.paid || s.paid };
    else if (s.severity > l.severity) result = { ...s, paid: l.paid || s.paid };
    else result = { ...s, paid: l.paid || s.paid, progress: Math.max(l.progress, s.progress) };
    if (result && out.length < MAX_STORM_DAMAGE) out.push({ ...result });
  }
  return out;
}

export function stormDamageMap(entries: readonly DamagedBuilding[] | undefined): Map<number, DamagedBuilding> {
  return new Map((entries ?? []).map((d) => [d.cell, { ...d }]));
}
