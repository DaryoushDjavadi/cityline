import assert from "node:assert/strict";
import { computeBrawlCameraFraming } from "../client/src/render/parkBrawlFight.ts";
import {
  AVATAR_ACCESSORIES,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_PANTS_COLORS,
  AVATAR_SHIRT_COLORS,
  AVATAR_SHIRT_STYLES,
  AVATAR_SKINS,
  avatarKey,
  defaultAvatarForSeed,
  randomizeAvatar,
  renderAvatarPortraitSvg,
  sanitizeAvatarConfig,
} from "../client/src/ui/avatarConfig.ts";
import { cityStatTiers } from "../client/src/ui/cityStats.ts";
import {
  createProfile,
  listProfiles,
  profileAvatar,
  profileLevelBadge,
  updateProfileAvatar,
  type ProfileStore,
} from "../client/src/ui/profiles.ts";
import { partitionTourismStaff, type TourismTrainee } from "../shared/src/index.ts";

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  ok: ${name}`);
}

function memStore(): ProfileStore {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

console.log("Running Cityline 0.197.0 Tests...");

test("Brawl camera framing centers opponent head & chest on iPhone 11 portrait and Desktop", () => {
  const portrait = computeBrawlCameraFraming(375 / 812, false);
  const desktop = computeBrawlCameraFraming(1280 / 800, false);

  assert.ok(portrait.fov > desktop.fov, "portrait uses wider vertical FOV than landscape");
  assert.ok(portrait.eyeY > portrait.lookAtY && portrait.eyeY - portrait.lookAtY < 0.25, "subtle natural eye-to-chest angle");

  // Project opponent head top (1.65m) and chest (1.18m) onto screen Y [0..1]
  const checkFraming = (f: ReturnType<typeof computeBrawlCameraFraming>, label: string) => {
    const halfH = f.fighterDist * Math.tan((f.fov * Math.PI) / 360);
    const headTopY = (1 - (1.65 - f.lookAtY) / halfH) / 2;
    const chestY = (1 - (1.18 - f.lookAtY) / halfH) / 2;
    assert.ok(headTopY >= 0.22 && headTopY <= 0.45, `${label} headTopY=${headTopY.toFixed(3)} below HUD`);
    assert.ok(chestY >= 0.42 && chestY <= 0.60, `${label} chestY=${chestY.toFixed(3)} centered`);
  };
  checkFraming(portrait, "portrait");
  checkFraming(desktop, "desktop");

  const ko = computeBrawlCameraFraming(375 / 812, true);
  assert.ok(ko.lookAtY < portrait.lookAtY, "KO lowers lookAtY toward fallen opponent");
});

test("Tourismuszentrum partition removes trained staff from list and summarizes reserve", () => {
  const staff = [
    { name: "Anna", home: 1, slot: 0 },
    { name: "Ben", home: 2, slot: 0 },
    { name: "Clara", home: 3, slot: 0 },
    { name: "David", home: 4, slot: 0 },
  ];
  const trainees: TourismTrainee[] = [
    { home: 1, slot: 0, role: "janitor", startedAt: 0, readyAt: 50 },   // trained (tick 100 >= 50)
    { home: 2, slot: 0, role: "artist", startedAt: 80, readyAt: 150 },  // in training
    { home: 3, slot: 0, role: "janitor", startedAt: 0, readyAt: 40 },   // trained
  ];
  const part = partitionTourismStaff(staff, trainees, 100);
  assert.equal(part.pending.length, 2, "only untrained + in-training remain");
  assert.deepEqual(part.pending.map((p) => p.staff.name), ["Ben", "David"]);
  assert.equal(part.trainedTotal, 2);
  assert.equal(part.trainedCounts.janitor, 2);
  assert.equal(part.trainedSummary, "Ausgebildet: 2 Hausmeister");
});

test("Avatar config deterministic fallback, randomize, sanitize & SVG portrait", () => {
  const a1 = defaultAvatarForSeed("profile-alpha");
  const a2 = defaultAvatarForSeed("profile-alpha");
  assert.deepEqual(a1, a2, "deterministic for same seed");

  let step = 0;
  const rng = () => ((step += 1) * 0.37) % 1;
  const rand = randomizeAvatar(rng);
  assert.ok(rand.skin >= 0 && rand.skin < AVATAR_SKINS.length);
  assert.ok(AVATAR_HAIR_STYLES.some((h) => h.id === rand.hairStyle));
  assert.ok(rand.hairColor >= 0 && rand.hairColor < AVATAR_HAIR_COLORS.length);
  assert.ok(AVATAR_SHIRT_STYLES.some((s) => s.id === rand.shirtStyle));
  assert.ok(rand.shirtColor >= 0 && rand.shirtColor < AVATAR_SHIRT_COLORS.length);
  assert.ok(rand.pantsColor >= 0 && rand.pantsColor < AVATAR_PANTS_COLORS.length);
  assert.ok(AVATAR_ACCESSORIES.some((a) => a.id === rand.accessory));

  const clean = sanitizeAvatarConfig({ skin: 999, hairStyle: "invalid" as never, shirtColor: -5 }, "fallback");
  assert.ok(clean.skin >= 0 && clean.skin < AVATAR_SKINS.length);
  assert.ok(AVATAR_HAIR_STYLES.some((h) => h.id === clean.hairStyle));
  assert.ok(avatarKey(clean).length > 5);

  const svgUrl = renderAvatarPortraitSvg(rand);
  assert.ok(svgUrl.startsWith("data:image/svg+xml;charset=utf-8,"), "valid SVG data URL");
});

test("Profiles persist avatar config and stay backwards-compatible with legacy profiles", () => {
  const store = memStore();
  // Seed legacy profile without avatar field
  store.setItem("cityline-profiles", JSON.stringify({
    version: 1,
    active: "p-legacy1",
    profiles: [{ id: "p-legacy1", name: "Altspieler", color: "#c73e1d", createdAt: "2026-01-01T00:00:00.000Z" }],
  }));
  const loaded = listProfiles(store);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0]!.avatar, undefined);
  const fallback = profileAvatar(loaded[0]!);
  assert.deepEqual(fallback, defaultAvatarForSeed("p-legacy1"));

  const custom = sanitizeAvatarConfig({ skin: 2, hairStyle: "quiff", hairColor: 3, shirtStyle: "hoodie", shirtColor: 1, pantsColor: 0, accessory: "glasses" }, "new");
  const created = createProfile(store, "Neuspieler", custom);
  assert.ok(created);
  assert.deepEqual(created.avatar, custom);

  const updated = updateProfileAvatar(store, "p-legacy1", custom);
  assert.ok(updated);
  assert.deepEqual(updated.avatar, custom);
});

test("Profile level badge tiers escalate cleanly from starter to platinum", () => {
  assert.equal(profileLevelBadge(1, 8).tier, "starter");
  assert.equal(profileLevelBadge(2, 8).tier, "bronze");
  assert.equal(profileLevelBadge(3, 8).tier, "bronze");
  assert.equal(profileLevelBadge(4, 8).tier, "silver");
  assert.equal(profileLevelBadge(5, 8).tier, "silver");
  assert.equal(profileLevelBadge(6, 8).tier, "gold");
  assert.equal(profileLevelBadge(7, 8).tier, "gold");
  assert.equal(profileLevelBadge(8, 8).tier, "platinum");
  assert.equal(profileLevelBadge(9, 8).tier, "platinum");
});

test("City card stat tiers classify population and funds accurately", () => {
  assert.deepEqual(cityStatTiers(40, -500), { population: "low", funds: "danger" });
  assert.deepEqual(cityStatTiers(150, 25_000), { population: "mid", funds: "low" });
  assert.deepEqual(cityStatTiers(800, 350_000), { population: "high", funds: "mid" });
  assert.deepEqual(cityStatTiers(2500, 2_300_000), { population: "rich", funds: "rich" });
});

console.log(`All ${passed} Cityline 0.197.0 tests passed!`);
