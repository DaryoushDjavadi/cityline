/**
 * Bots and agents try the game with their own profiles and cities. Players do not need to see those.
 * They stay on the server and open as always by code; `?e2e=1` or `?tests=1` in the address lists them again.
 */
const AGENT = /^grok|^(claude|codex|agent|bot|e2e)[-_ \d]|playtest/i;
const PLAIN = /^(test|testaccount|testkonto|teststadt|testinsel|pr(ü|ue)fer|e2e)([-_ ]?\d+)?$/i;

export const showsTests = (): boolean => {
  if (typeof location === "undefined") return false;
  const query = new URLSearchParams(location.search);
  return query.has("e2e") || query.has("tests");
};

/** A name only bots use. `own`: it is on this device, so somebody may have called their city "Test" themselves. */
export function isTestName(name: string, own = false): boolean {
  const clean = name.trim();
  return AGENT.test(clean) || (!own && PLAIN.test(clean));
}
