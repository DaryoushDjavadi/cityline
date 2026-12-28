/**
 * 0.199: Charming Cityline loading status lines & compact gameplay tips for all loading surfaces
 * (initial splash, voyage island transition, arrival banner, lobby loading).
 */

export const LOADING_MESSAGES: readonly string[] = [
  "Riesenrad wird geölt …",
  "Popcorn wird vorbereitet …",
  "Achterbahn-Schienen werden geprüft …",
  "Stromleitungen werden verlegt …",
  "Bewohner ziehen ein …",
  "Parkbänke werden frisch gestrichen …",
  "Waffeleisen heizt vor …",
  "Gleise werden poliert …",
  "Karussellpferde werden gestriegelt …",
  "Baustellenhelme werden verteilt …",
  "Wasserleitungen werden gespült …",
  "Eintrittskarten werden gedruckt …",
  "Lieferwagen werden beladen …",
  "Parktore werden aufgeschlossen …",
];

export const GAME_TIPS: readonly string[] = [
  "Tipp: Tippe ein Gebäude an, um es im Gebäudefenster um 90° zu drehen.",
  "Tipp: Du kannst Häuser direkt über Strom- und Wasserleitungen bauen.",
  "Tipp: Mit einer Baufirma rüstest du Häuser mit Pool, Solar oder Garage auf.",
  "Tipp: Im Tourismuszentrum bildest du Personal für den Erlebnispark aus.",
  "Tipp: Straßen verbinden angrenzende Gebäude automatisch mit Energie & Wasser.",
  "Tipp: Hausmeister halten Parkwege sauber und heben die Besucherlaune.",
  "Tipp: Mit zwei Fingern drehst und kippst du die Kamera jederzeit frei.",
  "Tipp: Pausiere die Zeit in der Zeitleiste, wenn du in Ruhe umbauen willst.",
  "Tipp: Holzfäller und Bauernhöfe füllen deine Lager für größere Bauprojekte.",
  "Tipp: Ein gut angebundenes Depot hält Lieferwagen frei von Staus.",
];

export interface LoadingFrame {
  message: string;
  tip: string;
  messageIndex: number;
  tipIndex: number;
}

export interface LoadingTickerOptions {
  messageIntervalMs?: number;
  tipIntervalMs?: number;
  seed?: number;
}

export function pickLoadingFrame(step: number, seed = 0): LoadingFrame {
  const s = Math.abs(Math.floor(seed));
  const messageIndex = (s + Math.max(0, Math.floor(step))) % LOADING_MESSAGES.length;
  const tipIndex = (s + Math.floor(Math.max(0, step) / 2)) % GAME_TIPS.length;
  return {
    message: LOADING_MESSAGES[messageIndex]!,
    tip: GAME_TIPS[tipIndex]!,
    messageIndex,
    tipIndex,
  };
}

export function startLoadingTicker(
  onUpdate: (frame: LoadingFrame) => void,
  options: LoadingTickerOptions = {},
): () => void {
  const messageIntervalMs = options.messageIntervalMs ?? 1750;
  const tipIntervalMs = options.tipIntervalMs ?? 4200;
  const baseSeed = options.seed ?? Math.floor(Math.random() * 997);
  let msgStep = 0;
  let tipStep = 0;
  let stopped = false;

  const emit = () => {
    if (stopped) return;
    const messageIndex = (baseSeed + msgStep) % LOADING_MESSAGES.length;
    const tipIndex = (baseSeed + tipStep) % GAME_TIPS.length;
    onUpdate({
      message: LOADING_MESSAGES[messageIndex]!,
      tip: GAME_TIPS[tipIndex]!,
      messageIndex,
      tipIndex,
    });
  };

  emit();
  const msgTimer = window.setInterval(() => {
    msgStep += 1;
    emit();
  }, messageIntervalMs);
  const tipTimer = window.setInterval(() => {
    tipStep += 1;
    emit();
  }, tipIntervalMs);

  return () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(msgTimer);
    window.clearInterval(tipTimer);
  };
}
