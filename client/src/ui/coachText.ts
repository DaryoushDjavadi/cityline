import type { GoalStep } from "../../../shared/src/index.ts";

/** Contracts that get step-by-step help: street, house, supply, first job, village, shop and workshop. */
export const COACHED = 1 | 2 | 4 | 8 | 16 | 32;

const FIRST: Record<string, string> = {
  "4:cottage": "Bau zuerst ein Wohnhaus an die Straße.",
  "4:power": "Im Haus ist es dunkel. Bau ein Kraftwerk direkt daneben.",
  "4:water": "Jetzt fehlt Wasser. Bau ein Wasserwerk neben Haus oder Kraftwerk.",
  "4:line": "Die Werke stehen zu weit weg. Zieh eine Leitung zum Haus.",
  "8:shop": "Bau einen Laden, dort finden die Leute Arbeit.",
  "8:": "Stell jemanden ein, dann verdient deine Stadt Geld.",
  "16:cottage": "Bau noch mehr Häuser nebeneinander, bis 48 Leute hier wohnen.",
};

/** The button next to it, or null while the finger is needed on the map. */
export function coachButton(now: { bit: number; step: GoalStep; tool: string; placing: boolean }): string | null {
  const tool = now.step.tool ?? "";
  if (tool === "" || tool !== now.tool) return now.step.label;
  if (now.placing || tool === "road" || tool === "line") return null;
  return now.bit === 16 ? "Noch eins" : "Platz zeigen";
}

export function coachLine(now: { bit: number; text: string; step: GoalStep; tool: string; placing: boolean }, touch: boolean): string {
  const tool = now.step.tool ?? "";
  if (now.step.fun) return `Lust auf eine Runde? Surfen, Skaten, Autofahren: ${touch ? "Drück dafür lange auf die Karte" : "Klick dafür rechts auf die Karte"}.`;
  if (now.step.wire) return "Ein Gebäude hat noch keinen Strom oder kein Wasser. Leg eine Leitung hin.";
  if (tool === "" || tool !== now.tool) return FIRST[`${now.bit}:${tool}`] ?? now.text;
  if (tool === "road") return touch ? "Zieh mit dem Finger eine Linie über die Wiese." : "Zieh mit gedrückter Maustaste eine Linie über die Wiese.";
  if (tool === "line") return "Zieh eine Linie vom Werk bis ans Haus.";
  if (now.placing) return `Passt der Platz? Dann drück auf „Bauen“. Oder tippe woandershin.`;
  if (now.bit === 16) return FIRST["16:cottage"]!;
  return "Tippe auf ein Feld direkt neben der Straße.";
}
