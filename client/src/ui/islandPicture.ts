/** A small drawn island for city cards that have no photo yet. The same city always gets the same island. */
export function islandPicture(code: string, population: number): string {
  let seed = 2166136261;
  for (const letter of code) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619);
  const random = (): number => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9;
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296;
  };
  const points: [number, number][] = [];
  const count = 11;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const reach = 0.72 + random() * 0.42;
    points.push([100 + Math.cos(angle) * 66 * reach, 62 + Math.sin(angle) * 34 * reach]);
  }
  /** Smooth closed line through the points, grown by `wide` around the middle. */
  const coast = (wide: number, down = 0): string => {
    const at = (i: number): [number, number] => {
      const [x, y] = points[(i + count) % count]!;
      return [100 + (x - 100) * wide, 62 + (y - 62) * wide + down];
    };
    const middle = (i: number): string => {
      const [a, b] = [at(i), at(i + 1)];
      return `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
    };
    let path = `M${middle(-1)}`;
    for (let i = 0; i < count; i += 1) path += `Q${at(i).map((v) => v.toFixed(1)).join(" ")} ${middle(i)}`;
    return `${path}Z`;
  };
  const things: { y: number; svg: string }[] = [];
  const spot = (): [number, number] => {
    const angle = random() * Math.PI * 2;
    const far = Math.sqrt(random()) * 0.68;
    return [100 + Math.cos(angle) * 58 * far, 61 + Math.sin(angle) * 26 * far];
  };
  if (random() < 0.5) {
    const [x, y] = [100 + (random() - 0.5) * 50, 50];
    things.push({ y: y - 6, svg: `<path d="M${x - 24} ${y}l15-24 6 7 5-10 18 27Z" fill="#8d8379"/><path d="M${x - 9} ${y - 24}l6 7 5-10 6 9-5 3-4-3-4 5-6-5Z" fill="#fbf4e4"/>` });
  }
  const houses = population <= 0 ? 0 : Math.min(11, 2 + Math.floor(Math.log2(1 + population / 40)));
  const walls = ["#faf3e4", "#f2cf8a", "#8fc3bf", "#e8a58f"];
  for (let i = 0; i < houses; i += 1) {
    const [x, y] = spot();
    const tall = population > 900 && random() < 0.4 ? 17 : 8;
    things.push({ y, svg: `<path d="M${x - 5} ${y}v${-tall}h10v${tall}Z" fill="${walls[Math.floor(random() * walls.length)]}"/><path d="M${x - 6.5} ${y - tall}l6.500-6 6.500 6Z" fill="#d9482c"/>` });
  }
  for (let i = 0; i < 13 - houses; i += 1) {
    const [x, y] = spot();
    things.push({ y, svg: `<path d="M${x} ${y - 13}l5.500 13h-11Z" fill="${random() < 0.5 ? "#2f6b45" : "#3f8350"}"/>` });
  }
  things.sort((a, b) => a.y - b.y);
  return `<svg viewBox="0 0 200 118" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path fill="#2a8a90" d="M0 0h200v118H0Z"/><path d="${coast(1.26, 3)}" fill="#3ba0a1"/><path d="${coast(1.07, 5)}" fill="#c9a970"/><path d="${coast(1.07)}" fill="#f1dcab"/><path d="${coast(0.93)}" fill="#8db75a"/>${things.map((thing) => thing.svg).join("")}</svg>`;
}
