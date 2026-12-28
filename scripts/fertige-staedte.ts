/** Builds the ready-made towns once per release as files, so a phone only has to load them (npm run build). */
import { mkdirSync, writeFileSync } from "node:fs";
import { cityToSave } from "../shared/src/save.ts";
import { SHOW_TOWNS, createShowTown, showTownCode } from "../shared/src/showTowns.ts";

const folder = new URL("../client/public/staedte/", import.meta.url);
mkdirSync(folder, { recursive: true });
for (const town of SHOW_TOWNS) {
  const city = createShowTown(town.id);
  if (!city) throw new Error(`Fertige Stadt fehlt: ${town.id}`);
  const text = JSON.stringify(cityToSave(city, town.name, showTownCode(town)));
  writeFileSync(new URL(`${town.id}.json`, folder), text);
  console.log(`${town.name}: ${Math.round(text.length / 1024)} KB`);
}
