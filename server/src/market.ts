/** The market between the islands: one list for all cities. The rules are in shared/src/barter.ts. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Express } from "express";
import { cleanMarket, type MarketOffer } from "../../shared/src/barter.ts";
import { storageInfo } from "./persist.ts";

export interface MarketDesk { list: () => MarketOffer[]; save: (list: MarketOffer[]) => void }

export function createMarket(): MarketDesk {
  const file = (): string => path.join(process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : storageInfo().directory, "market", "offers.list");
  let known: MarketOffer[] | null = null;
  return {
    list() {
      if (known) return known;
      try {
        known = existsSync(file()) ? cleanMarket(JSON.parse(readFileSync(file(), "utf8"))) : [];
      } catch (error) {
        console.error("[market]", error);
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

/** Returns what takes the offers of a deleted city away. */
export function attachMarket(app: Express, desk: MarketDesk): (code: string) => void {
  app.get("/api/market", (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json({ ok: true, offers: desk.list() });
  });
  return (code) => {
    const rest = desk.list().filter((offer) => offer.code !== code);
    if (rest.length < desk.list().length) desk.save(rest);
  };
}
