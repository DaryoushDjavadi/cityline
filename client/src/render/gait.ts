/** One stride of walking and running, shared by players, residents and the character editor. Angles in radians. */

export interface LegStep {
  /** Thigh, + forwards. */
  hip: number;
  /** Bend of the knee. */
  knee: number;
  /** Pitch of the foot against the ground, + heel up. */
  foot: number;
  /** The same as turn of the ankle joint. */
  ankle: number;
}

const over = (value: number, power: number): number => Math.max(0, value) ** power;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** `phase` 0 = thigh passes the body on its way forwards, a quarter later the heel touches down. `run` 0..1. */
export function legStep(phase: number, run: number, amount = 1): LegStep {
  const s = Math.sin(phase);
  const hip = (mix(0.42, 0.8, run) * s + mix(0.05, 0.2, run)) * amount;
  // Swings through bent, gives a little when the weight comes onto it
  const knee = 0.05 + (mix(0.04, 0.24, run) + mix(0.98, 1.6, run) * over(Math.cos(phase + 0.45), 1.5) + mix(0.16, 0.34, run) * over(s, 1) * over(-Math.cos(phase), 1) * 2) * amount;
  const wish = (mix(-0.3, -0.08, run) * over(s, 5) + mix(0.62, 1.05, run) * over(-s, 2.5)) * amount;
  const ankle = Math.min(0.6, Math.max(-0.5, wish - knee + hip));
  return { hip, knee, ankle, foot: ankle + knee - hip };
}

/** The arm on the side of a leg swings against it. `swing` + forwards. */
export function armStep(phase: number, run: number, amount = 1): { swing: number; bend: number } {
  const s = -Math.sin(phase);
  return { swing: (mix(0.4, 0.85, run) * s - mix(0, 0.12, run)) * amount, bend: 0.24 + (mix(0.1, 1.3, run) + mix(0.2, 0.3, run) * Math.max(0, s)) * amount };
}
