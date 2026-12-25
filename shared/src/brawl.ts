/**
 * 0.177: Park-Prügelei 1v1 combat engine (Solo vs AI & server-authoritative Multiplayer PvP).
 * Pure, deterministic state machine shared between client and server.
 */

export type BrawlSide = "A" | "B";

export type BrawlAction =
  | "jabL"
  | "jabR"
  | "heavy"
  | "dodgeL"
  | "dodgeR"
  | "blockStart"
  | "blockEnd";

export type BrawlMove = "jabL" | "jabR" | "heavy";

export type BrawlFighterPhase =
  | "idle"
  | "windup"
  | "strike"
  | "recover"
  | "dodgeL"
  | "dodgeR"
  | "block"
  | "stunned"
  | "ko";

export type BrawlEventKind =
  | "hit"
  | "heavyHit"
  | "counterHit"
  | "block"
  | "guardBreak"
  | "perfectDodge"
  | "whiff"
  | "ko";

export interface BrawlEvent {
  seq: number;
  kind: BrawlEventKind;
  actor: BrawlSide;
  target: BrawlSide;
  dmg: number;
}

export interface BrawlFighterState {
  side: BrawlSide;
  /** Connected multiplayer player id, or null when controlled by AI. */
  playerId: string | null;
  name: string;
  shirtColor: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  phase: BrawlFighterPhase;
  move: BrawlMove | null;
  stateTime: number;
  stateDur: number;
  hitApplied: boolean;
  blocking: boolean;
  /** Seconds remaining where the next landed punch is a 1.5x Counter-Hit. */
  counterWindow: number;
  perfectDodges: number;
  hitsLanded: number;
  combo: number;
  /** Visual hit-flash intensity 0..1 (decays over time). */
  hitFlash: number;
}

export interface BrawlMatchState {
  brawlId: number;
  x: number;
  z: number;
  phase: "countdown" | "fighting" | "finished";
  countdown: number;
  elapsed: number;
  winner: BrawlSide | null;
  endReason: "ko" | "forfeit" | null;
  fighters: { A: BrawlFighterState; B: BrawlFighterState };
  lastEvent: BrawlEvent | null;
  seq: number;
  /** Internal AI decision timer (seconds). */
  aiTimer: number;
}

export const BRAWL_MAX_HP = 100;
export const BRAWL_MAX_STAMINA = 100;
export const BRAWL_COUNTDOWN = 1.2;

export const BRAWL_MOVES: Record<
  BrawlMove,
  { stamina: number; windup: number; strike: number; recover: number; dmg: number; chipDmg: number; blockDrain: number; stunDur: number }
> = {
  jabL: { stamina: 10, windup: 0.11, strike: 0.09, recover: 0.18, dmg: 10, chipDmg: 2, blockDrain: 8, stunDur: 0.16 },
  jabR: { stamina: 10, windup: 0.11, strike: 0.09, recover: 0.18, dmg: 10, chipDmg: 2, blockDrain: 8, stunDur: 0.16 },
  heavy: { stamina: 24, windup: 0.36, strike: 0.12, recover: 0.34, dmg: 24, chipDmg: 7, blockDrain: 18, stunDur: 0.4 },
};

export const BRAWL_DODGE = {
  stamina: 14,
  dur: 0.34,
  iframeDur: 0.24,
  refund: 12,
  counterWindow: 1.25,
  attackerPenalty: 0.26,
};

export const BRAWL_BLOCK_MIN_STAMINA = 4;
export const BRAWL_GUARD_BREAK_STUN = 0.46;
export const BRAWL_STAMINA_REGEN_IDLE = 25;
export const BRAWL_STAMINA_REGEN_BLOCK = 6;
export const BRAWL_COUNTER_MULT = 1.5;

export function otherSide(side: BrawlSide): BrawlSide {
  return side === "A" ? "B" : "A";
}

function makeFighter(side: BrawlSide, playerId: string | null, name: string, shirtColor: number): BrawlFighterState {
  return {
    side,
    playerId,
    name,
    shirtColor,
    hp: BRAWL_MAX_HP,
    maxHp: BRAWL_MAX_HP,
    stamina: BRAWL_MAX_STAMINA,
    maxStamina: BRAWL_MAX_STAMINA,
    phase: "idle",
    move: null,
    stateTime: 0,
    stateDur: 0,
    hitApplied: false,
    blocking: false,
    counterWindow: 0,
    perfectDodges: 0,
    hitsLanded: 0,
    combo: 0,
    hitFlash: 0,
  };
}

export function createBrawlMatch(opts: {
  brawlId: number;
  x: number;
  z: number;
  playerAId: string | null;
  playerAName: string;
  playerBId?: string | null;
  playerBName?: string;
  shirtA?: number;
  shirtB?: number;
  countdown?: number;
}): BrawlMatchState {
  const countdown = opts.countdown ?? BRAWL_COUNTDOWN;
  return {
    brawlId: opts.brawlId,
    x: opts.x,
    z: opts.z,
    phase: countdown > 0 ? "countdown" : "fighting",
    countdown: Math.max(0, countdown),
    elapsed: 0,
    winner: null,
    endReason: null,
    fighters: {
      A: makeFighter("A", opts.playerAId, opts.playerAName || "Du", opts.shirtA ?? 0xd45a3c),
      B: makeFighter("B", opts.playerBId ?? null, opts.playerBName || "Park-Raufbold", opts.shirtB ?? 0x2f7d9a),
    },
    lastEvent: null,
    seq: 0,
    aiTimer: 0.7,
  };
}

/** A second human player joins an ongoing brawl as Fighter B (fair fresh PvP round). */
export function joinBrawlFighterB(match: BrawlMatchState, playerId: string, name: string): boolean {
  if (match.phase === "finished") return false;
  if (match.fighters.A.playerId === playerId) return false;
  if (match.fighters.B.playerId && match.fighters.B.playerId !== playerId) return false;
  const shirtA = match.fighters.A.shirtColor;
  const shirtB = match.fighters.B.shirtColor;
  match.fighters.A = makeFighter("A", match.fighters.A.playerId, match.fighters.A.name, shirtA);
  match.fighters.B = makeFighter("B", playerId, name || "Gegner", shirtB);
  match.phase = "countdown";
  match.countdown = BRAWL_COUNTDOWN;
  match.elapsed = 0;
  match.winner = null;
  match.endReason = null;
  match.lastEvent = null;
  match.seq += 1;
  return true;
}

export function forfeitBrawlFighter(match: BrawlMatchState, side: BrawlSide): boolean {
  if (match.phase === "finished") return false;
  match.phase = "finished";
  match.winner = otherSide(side);
  match.endReason = "forfeit";
  match.fighters[side].blocking = false;
  match.seq += 1;
  return true;
}

function emitEvent(match: BrawlMatchState, kind: BrawlEventKind, actor: BrawlSide, target: BrawlSide, dmg: number): void {
  match.seq += 1;
  match.lastEvent = { seq: match.seq, kind, actor, target, dmg };
}

/** Apply a fighter's input action. Returns true if the action was accepted. */
export function applyBrawlAction(match: BrawlMatchState, side: BrawlSide, action: BrawlAction): boolean {
  if (match.phase !== "fighting") {
    // Allow holding/releasing block during countdown so player can buffer guard
    if (match.phase === "countdown" && (action === "blockStart" || action === "blockEnd")) {
      match.fighters[side].blocking = action === "blockStart";
      return true;
    }
    return false;
  }
  const f = match.fighters[side];
  if (f.phase === "ko") return false;

  if (action === "blockEnd") {
    f.blocking = false;
    if (f.phase === "block") {
      f.phase = "idle";
      f.stateTime = 0;
      f.stateDur = 0;
    }
    return true;
  }

  if (action === "blockStart") {
    f.blocking = true;
    if (f.phase === "idle" && f.stamina >= BRAWL_BLOCK_MIN_STAMINA) {
      f.phase = "block";
      f.stateTime = 0;
      f.stateDur = 0;
      return true;
    }
    return true;
  }

  // Attacks & dodges require idle or block (cancels block cleanly)
  if (f.phase !== "idle" && f.phase !== "block") return false;

  if (action === "dodgeL" || action === "dodgeR") {
    if (f.stamina < BRAWL_DODGE.stamina) return false;
    f.stamina = Math.max(0, f.stamina - BRAWL_DODGE.stamina);
    f.blocking = false;
    f.phase = action;
    f.move = null;
    f.stateTime = 0;
    f.stateDur = BRAWL_DODGE.dur;
    f.hitApplied = false;
    return true;
  }

  // Attack: jabL, jabR, heavy
  const spec = BRAWL_MOVES[action];
  if (f.stamina < spec.stamina) return false;
  f.stamina = Math.max(0, f.stamina - spec.stamina);
  f.blocking = false;
  f.phase = "windup";
  f.move = action;
  f.stateTime = 0;
  f.stateDur = spec.windup;
  f.hitApplied = false;
  return true;
}

function resolveStrike(match: BrawlMatchState, attackerSide: BrawlSide): void {
  const atk = match.fighters[attackerSide];
  const defSide = otherSide(attackerSide);
  const def = match.fighters[defSide];
  const move = atk.move;
  if (!move || def.phase === "ko") return;
  const spec = BRAWL_MOVES[move];

  // 1. Check dodge i-frames -> Perfect Dodge!
  if ((def.phase === "dodgeL" || def.phase === "dodgeR") && def.stateTime <= BRAWL_DODGE.iframeDur) {
    def.stamina = Math.min(def.maxStamina, def.stamina + BRAWL_DODGE.refund);
    def.counterWindow = BRAWL_DODGE.counterWindow;
    def.perfectDodges += 1;
    atk.combo = 0;
    // Attacker whiffs and enters extended recovery immediately
    atk.phase = "recover";
    atk.stateTime = 0;
    atk.stateDur = spec.recover + BRAWL_DODGE.attackerPenalty;
    emitEvent(match, "perfectDodge", defSide, attackerSide, 0);
    return;
  }

  // Late dodge (outside i-frames) still avoids jab if near end? No, punish late dodge as clean hit.
  const isCounter = atk.counterWindow > 0;
  if (isCounter) atk.counterWindow = 0;

  // 2. Check active block
  if (def.phase === "block") {
    const chip = isCounter ? Math.round(spec.chipDmg * 1.4) : spec.chipDmg;
    def.hp = Math.max(0, def.hp - chip);
    def.stamina = Math.max(0, def.stamina - spec.blockDrain);
    def.hitFlash = 0.45;
    atk.combo = 0;

    if (def.hp <= 0) {
      def.phase = "ko";
      def.blocking = false;
      def.stateTime = 0;
      def.stateDur = 0;
      match.phase = "finished";
      match.winner = attackerSide;
      match.endReason = "ko";
      emitEvent(match, "ko", attackerSide, defSide, chip);
      return;
    }

    if (def.stamina <= 0) {
      // Guard break!
      def.blocking = false;
      def.phase = "stunned";
      def.move = null;
      def.stateTime = 0;
      def.stateDur = BRAWL_GUARD_BREAK_STUN;
      def.hitFlash = 0.9;
      emitEvent(match, "guardBreak", attackerSide, defSide, chip);
      return;
    }

    emitEvent(match, "block", attackerSide, defSide, chip);
    return;
  }

  // 3. Clean hit (or Counter-Hit!)
  const rawDmg = isCounter ? Math.round(spec.dmg * BRAWL_COUNTER_MULT) : spec.dmg;
  def.hp = Math.max(0, def.hp - rawDmg);
  def.hitFlash = 1;
  atk.hitsLanded += 1;
  atk.combo += 1;
  def.combo = 0;

  if (def.hp <= 0) {
    def.phase = "ko";
    def.blocking = false;
    def.move = null;
    def.stateTime = 0;
    def.stateDur = 0;
    match.phase = "finished";
    match.winner = attackerSide;
    match.endReason = "ko";
    emitEvent(match, "ko", attackerSide, defSide, rawDmg);
    return;
  }

  // Heavy hits and counter hits stagger the defender (interrupting windup!)
  if (move === "heavy" || isCounter) {
    def.phase = "stunned";
    def.move = null;
    def.blocking = false;
    def.stateTime = 0;
    def.stateDur = isCounter ? Math.max(spec.stunDur, 0.42) : spec.stunDur;
  }

  emitEvent(match, isCounter ? "counterHit" : move === "heavy" ? "heavyHit" : "hit", attackerSide, defSide, rawDmg);
}

function stepFighter(match: BrawlMatchState, side: BrawlSide, dt: number): void {
  const f = match.fighters[side];
  if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt * 3.4);
  if (f.counterWindow > 0) f.counterWindow = Math.max(0, f.counterWindow - dt);
  if (f.phase === "ko") return;

  // Stamina regeneration
  if (f.phase === "idle") {
    f.stamina = Math.min(f.maxStamina, f.stamina + BRAWL_STAMINA_REGEN_IDLE * dt);
    if (f.blocking && f.stamina >= BRAWL_BLOCK_MIN_STAMINA) {
      f.phase = "block";
      f.stateTime = 0;
      f.stateDur = 0;
    }
    return;
  }

  if (f.phase === "block") {
    f.stamina = Math.min(f.maxStamina, f.stamina + BRAWL_STAMINA_REGEN_BLOCK * dt);
    if (!f.blocking || f.stamina < BRAWL_BLOCK_MIN_STAMINA * 0.5) {
      f.phase = "idle";
      f.stateTime = 0;
      f.stateDur = 0;
    }
    return;
  }

  f.stateTime += dt;

  if (f.phase === "windup") {
    if (f.stateTime >= f.stateDur && f.move) {
      const spec = BRAWL_MOVES[f.move];
      f.phase = "strike";
      f.stateTime = 0;
      f.stateDur = spec.strike;
      f.hitApplied = false;
    }
    return;
  }

  if (f.phase === "strike") {
    if (!f.hitApplied && f.stateTime >= f.stateDur * 0.35) {
      f.hitApplied = true;
      resolveStrike(match, side);
      if (match.phase === "finished") return;
      // Note: if perfectDodge happened, resolveStrike already transitioned atk to "recover"
      if (f.phase !== "strike") return;
    }
    if (f.stateTime >= f.stateDur && f.move) {
      const spec = BRAWL_MOVES[f.move];
      f.phase = "recover";
      f.stateTime = 0;
      f.stateDur = spec.recover;
    }
    return;
  }

  // recover, dodgeL, dodgeR, stunned
  if (f.stateTime >= f.stateDur) {
    f.move = null;
    f.stateTime = 0;
    f.stateDur = 0;
    if (f.blocking && f.stamina >= BRAWL_BLOCK_MIN_STAMINA) {
      f.phase = "block";
    } else {
      f.phase = "idle";
    }
  }
}

/** Reactive, telegraphed AI for Fighter B when no second human player has joined. */
function stepBrawlAI(match: BrawlMatchState, dt: number, rng: () => number): void {
  const ai = match.fighters.B;
  const player = match.fighters.A;
  if (ai.playerId !== null || match.phase !== "fighting" || ai.phase === "ko") return;

  match.aiTimer -= dt;
  if (match.aiTimer > 0) return;

  // Release block before choosing next action
  if (ai.phase === "block") {
    applyBrawlAction(match, "B", "blockEnd");
  }
  if (ai.phase !== "idle") {
    match.aiTimer = 0.14;
    return;
  }

  // React to player heavy windup sometimes (fair: ~38% dodge or block, so player still lands heavies!)
  if (player.phase === "windup" && player.move === "heavy") {
    const r = rng();
    if (r < 0.22 && ai.stamina >= BRAWL_DODGE.stamina) {
      applyBrawlAction(match, "B", rng() < 0.5 ? "dodgeL" : "dodgeR");
      match.aiTimer = 0.48;
      return;
    }
    if (r < 0.42 && ai.stamina >= 18) {
      applyBrawlAction(match, "B", "blockStart");
      match.aiTimer = 0.46;
      return;
    }
  }

  // If AI has a counter window, capitalize!
  if (ai.counterWindow > 0 && ai.stamina >= BRAWL_MOVES.jabR.stamina) {
    applyBrawlAction(match, "B", rng() < 0.65 ? "jabR" : "heavy");
    match.aiTimer = 0.62 + rng() * 0.25;
    return;
  }

  // Low stamina -> recover / brief guard
  if (ai.stamina < 24) {
    if (rng() < 0.35 && ai.stamina >= BRAWL_BLOCK_MIN_STAMINA) {
      applyBrawlAction(match, "B", "blockStart");
      match.aiTimer = 0.5;
    } else {
      match.aiTimer = 0.55 + rng() * 0.25;
    }
    return;
  }

  // Normal tactical mix: telegraphed heavy hooks (fun to dodge!), quick jabs, occasional guard/dodge
  const roll = rng();
  if (roll < 0.34) {
    applyBrawlAction(match, "B", rng() < 0.5 ? "jabL" : "jabR");
    match.aiTimer = 0.58 + rng() * 0.34;
  } else if (roll < 0.64 && ai.stamina >= BRAWL_MOVES.heavy.stamina) {
    applyBrawlAction(match, "B", "heavy");
    match.aiTimer = 0.88 + rng() * 0.35;
  } else if (roll < 0.82) {
    applyBrawlAction(match, "B", "blockStart");
    match.aiTimer = 0.45 + rng() * 0.3;
  } else if (roll < 0.92 && ai.stamina >= BRAWL_DODGE.stamina) {
    applyBrawlAction(match, "B", rng() < 0.5 ? "dodgeL" : "dodgeR");
    match.aiTimer = 0.55 + rng() * 0.25;
  } else {
    match.aiTimer = 0.38 + rng() * 0.22;
  }
}

/** Advance the brawl simulation by `dt` seconds (clamped for stability). */
export function stepBrawlMatch(match: BrawlMatchState, dt: number, rng: () => number = Math.random): void {
  const step = Math.min(Math.max(dt, 0), 0.1);
  if (step <= 0 || match.phase === "finished") return;

  if (match.phase === "countdown") {
    match.countdown = Math.max(0, match.countdown - step);
    if (match.countdown <= 0) {
      match.phase = "fighting";
      match.seq += 1;
    }
    return;
  }

  match.elapsed += step;
  stepBrawlAI(match, step, rng);
  stepFighter(match, "A", step);
  if ((match.phase as BrawlMatchState["phase"]) === "finished") return;
  stepFighter(match, "B", step);
}

/** Compact serializable snapshot for Socket.IO sync. */
export interface BrawlSnapshot {
  brawlId: number;
  x: number;
  z: number;
  phase: "countdown" | "fighting" | "finished";
  countdown: number;
  elapsed: number;
  winner: BrawlSide | null;
  endReason: "ko" | "forfeit" | null;
  fighters: { A: BrawlFighterState; B: BrawlFighterState };
  lastEvent: BrawlEvent | null;
  seq: number;
}

export function snapshotBrawl(match: BrawlMatchState): BrawlSnapshot {
  return {
    brawlId: match.brawlId,
    x: match.x,
    z: match.z,
    phase: match.phase,
    countdown: Math.round(match.countdown * 100) / 100,
    elapsed: Math.round(match.elapsed * 100) / 100,
    winner: match.winner,
    endReason: match.endReason,
    fighters: {
      A: { ...match.fighters.A },
      B: { ...match.fighters.B },
    },
    lastEvent: match.lastEvent ? { ...match.lastEvent } : null,
    seq: match.seq,
  };
}
