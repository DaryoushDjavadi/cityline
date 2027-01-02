/** The hearts of all islands in one list. The rules are in shared/src/houseStar.ts. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Express } from "express";
import { barterDay } from "../../shared/src/barter.ts";
import { cleanHearts, houseBoard, type Heart } from "../../shared/src/houseStar.ts";
import { storageInfo } from "./persist.ts";

export interface HeartDesk { list: () => Heart[]; save: (list: Heart[]) => void }

export function createHearts(): HeartDesk {
  const file = (): string => path.join(process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : storageInfo().directory, "market", "hearts.list");
  let known: Heart[] | null = null;
  return {
    list() {
      if (known) return known;
      try {
        known = existsSync(file()) ? cleanHearts(JSON.parse(readFileSync(file(), "utf8"))) : [];
      } catch (error) {
        console.error("[hearts]", error);
        known = [];
      }
      return known;
    },
    save(list) {
      known = list;
      mkdirSync(path.dirname(file()), { recursive: true });
      writeFileSync(`${file()}.tmp`, JSON.stringify(list), "utf8");
      renameSync(`${file()}.tmp`, file());
    },
  };
}

/** Returns what takes the hearts of a deleted city away. */
export function attachHearts(app: Express, desk: HeartDesk): (code: string) => void {
  app.get("/api/houses", (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(houseBoard(desk.list(), barterDay(Date.now())));
  });
  return (code) => {
    const rest = desk.list().filter((heart) => heart.code !== code);
    if (rest.length < desk.list().length) desk.save(rest);
  };
}
