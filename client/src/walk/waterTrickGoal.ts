/** Map a landed water-sport trick name to a sportGoals `on` key. */
export function waterTrickGoal(name: string): string {
  if (/flip/.test(name)) return "flip";
  if (/^\d+$/.test(name)) return "spin";
  if (/prung|Kicker|Nollie/.test(name)) return "jump";
  if (/Grind|slide|press|50-50/i.test(name)) return "slide";
  if (name === "Wellenritt") return "wave";
  if (/^(Wende|Halse)$/.test(name)) return "tack";
  return "grab";
}
