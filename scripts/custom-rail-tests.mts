/** Tests for Custom Rails: data validation, save/load backward compatibility, all 7 profiles, and multi-sport grinding. */
import assert from "node:assert/strict";
import {
  createCity,
  applyCommand,
  cityToSave,
  saveToCity,
  RAIL_PROFILES,
  cleanCustomRail,
  changeCustomRails,
  customRailSkateLines,
  streetLines,
  wakeStreetGrinds,
  isWater,
  cellToWorld,
  type CustomRail,
} from "../shared/src/index.ts";
import { buildCustomRailGeometry, CustomRailLayer } from "../client/src/render/customRailLayer.ts";
import { SkateBody } from "../client/src/walk/skatePhysics.ts";
import { LandBody } from "../client/src/walk/landPhysics.ts";
import { WaterBody } from "../client/src/walk/waterPhysics.ts";
import { WAKE_WATER_Y } from "../client/src/walk/wakeboardBoat.ts";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log("  ok:", name);
}

console.log("custom-rail-tests:");

test("cleanCustomRail validates all 7 profiles and clamps points/heights", () => {
  assert.equal(RAIL_PROFILES.length, 7);
  for (const profile of RAIL_PROFILES) {
    const r = cleanCustomRail({
      id: 1,
      profile,
      color: 2,
      points: [
        { x: 0, z: 0, h: 0.05 }, // clamped up to min 0.2
        { x: 10, z: 0, h: 99 },  // clamped down to max 5.5
      ],
    });
    assert.ok(r, `profile ${profile} should be valid`);
    assert.equal(r.profile, profile);
    assert.equal(r.points[0]!.h, 0.2);
    assert.equal(r.points[1]!.h, 5.5);
  }
  assert.equal(cleanCustomRail({ id: 1, profile: "square", color: 0, points: [{ x: 0, z: 0, h: 1 }] }), null, "needs >=2 points");
});

test("applyCommand + save/load roundtrip + old save backward compatibility", () => {
  const city = createCity();
  // Backward compatibility: save without customRails loads cleanly
  const oldSave = cityToSave(city, "Old");
  assert.equal(oldSave.meta.progress?.customRails, undefined);
  const loadedOld = saveToCity(oldSave);
  assert.equal(loadedOld.progress?.customRails, undefined);

  // Add custom rail via command
  const rail: CustomRail = {
    id: 1,
    profile: "ribbed",
    color: 1,
    smooth: true,
    points: [
      { x: 0, z: 0, h: 0.7 },
      { x: 8, z: 2, h: 1.4 },
      { x: 16, z: 0, h: 0.8 },
    ],
  };
  const res = applyCommand(city, { type: "customRail", id: 1, rail });
  assert.equal(res.ok, true);
  assert.equal(city.progress?.customRails?.length, 1);

  const saved = cityToSave(city, "New");
  assert.equal(saved.meta.progress?.customRails?.length, 1);
  const restored = saveToCity(saved);
  assert.equal(restored.progress?.customRails?.[0]?.profile, "ribbed");
  assert.equal(restored.progress?.customRails?.[0]?.smooth, true);
  assert.equal(restored.progress?.customRails?.[0]?.points.length, 3);

  // Delete rail
  const del = applyCommand(city, { type: "customRail", id: 1, rail: null });
  assert.equal(del.ok, true);
  assert.equal(city.progress?.customRails, undefined);
});

test("all 7 profiles build valid 3D geometry; water adds float pontoons, land does not", () => {
  for (const profile of RAIL_PROFILES) {
    const rail: CustomRail = {
      id: 1,
      profile,
      color: 0,
      points: [
        { x: 0, z: 0, h: 0.8 },
        { x: 10, z: 0, h: 1.2 },
      ],
    };
    const landGeo = buildCustomRailGeometry(rail, () => ({ y: 0, wet: false }));
    const waterGeo = buildCustomRailGeometry(rail, () => ({ y: 0, wet: true }));
    assert.ok(landGeo && landGeo.attributes.position!.count > 30, `land geo for ${profile}`);
    assert.ok(waterGeo && waterGeo.attributes.position!.count > landGeo.attributes.position!.count, `water geo for ${profile} should include float pontoons`);
    landGeo.dispose();
    waterGeo.dispose();
  }
});

test("Skateboard, BMX, Snowboard/Ski, and Kite/Wakeboard can grind Custom Rails", () => {
  const city = createCity();
  const landRail: CustomRail = {
    id: 1,
    profile: "handrail",
    color: 0,
    points: [
      { x: -10, z: 0, h: 0.7 },
      { x: 10, z: 0, h: 0.7 },
    ],
  };
  applyCommand(city, { type: "customRail", id: 1, rail: landRail });

  // Skate/BMX streetLines & Snowboard/Ski wakeStreetGrinds both include the custom rail
  const sLines = streetLines(city, () => 0);
  assert.ok(sLines.length >= 1, "streetLines includes custom rail");
  const wGrinds = wakeStreetGrinds(city);
  assert.ok(wGrinds.length >= 1, "wakeStreetGrinds includes custom rail");

  // Skateboard actually locks onto the rail and grinds!
  const sWorld = { height: () => 0, rough: () => false, blocked: () => false, lines: sLines };
  const skate = new SkateBody(sWorld);
  skate.x = -6;
  skate.y = 1.0;
  skate.z = 0;
  skate.yaw = Math.PI / 2;
  skate.vx = 14;
  skate.vy = -1;
  skate.vz = 0;
  skate.mode = "air";
  let skateGrinded = false;
  for (let i = 0; i < 30; i++) {
    skate.step(1 / 60, { push: false, brake: false, steer: 0, ollie: false, flip: false, grab: false, grind: false });
    if (skate.grind) skateGrinded = true;
  }
  assert.equal(skateGrinded, true, "Skateboard grinds Custom Rail");

  // BMX (LandBody) locks onto the rail and grinds!
  const lWorld = {
    height: () => 0,
    blocked: () => false,
    ground: () => ({ pace: 1, grip: 1 }),
    lines: sLines,
  };
  const bmx = new LandBody("bmx");
  bmx.place(-6, 0, Math.PI / 2, lWorld);
  bmx.y = 1.0;
  bmx.speed = 14;
  bmx.vy = -1;
  bmx.mode = "air";
  let bmxGrinded = false;
  for (let i = 0; i < 30; i++) {
    bmx.step(1 / 60, { gas: false, brake: false, steer: 0, jump: false, spin: false, flip: false, drift: false }, lWorld);
    if (bmx.grind) bmxGrinded = true;
  }
  assert.equal(bmxGrinded, true, "BMX grinds Custom Rail");

  // Water contact for Kite & Wakeboard via CustomRailLayer
  const layer = new CustomRailLayer();
  // Put a custom rail on water (find a water cell in waterCity)
  const waterCity = createCity();
  let waterIdx = -1;
  for (let i = 0; i < waterCity.width * waterCity.height; i++) {
    if (isWater(waterCity, i)) { waterIdx = i; break; }
  }
  assert.ok(waterIdx >= 0, "found water cell");
  const { x: wx, z: wz } = cellToWorld(waterCity, waterIdx % waterCity.width, Math.floor(waterIdx / waterCity.width));
  const waterRail: CustomRail = {
    id: 2,
    profile: "thick",
    color: 3,
    points: [
      { x: wx - 8, z: wz, h: 0.9 },
      { x: wx + 8, z: wz, h: 0.9 },
    ],
  };
  applyCommand(waterCity, { type: "customRail", id: 2, rail: waterRail });
  layer.show(waterCity);
  const contact = layer.waterContact(wx, wz);
  assert.ok(contact, "CustomRailLayer.waterContact hits water Custom Rail");
  assert.equal(contact.obstacle.kind, "rail");
  assert.ok(contact.height > 0.5, "waterContact returns rail height");
});

test("Water sport grinds continuously across water -> land (island) -> water rail, crashes only if leaving rail over land", () => {
  const islandMinZ = 10;
  const islandMaxZ = 30;
  const isWaterZ = (z: number) => z < islandMinZ || z > islandMaxZ;
  const obstacle = { kind: "rail" as const, x: 0, z: 20, yaw: 0, side: 1 as const };
  const railWorld = {
    free: (_x: number, z: number) => isWaterZ(z),
    height: () => WAKE_WATER_Y,
    wind: { x: 0, z: 1, power: 1 },
    contact: (x: number, z: number) => {
      if (Math.abs(x) <= 1.0 && z >= 0 && z <= 40) {
        const along = z / 40;
        const h = z >= islandMinZ && z <= islandMaxZ ? 1.4 : 0.6;
        return { obstacle, height: h + 0.14, along, beside: x };
      }
      return null;
    },
  };

  // Ride straight from water (z = 2) onto rail, across island (z = 10..30), back into water (z = 42)!
  const kite = new WaterBody("kite");
  kite.place(0, 2, 0, railWorld);
  kite.speed = 13;
  let grindedOverLand = false;
  let maxYOverLand = -99;
  for (let i = 0; i < 240; i++) {
    kite.step(1 / 60, { steer: 0, gas: 1, jump: false, grab: false, kiteX: 0, kiteY: 0 }, railWorld);
    if (!isWaterZ(kite.z) && kite.onDeck) {
      grindedOverLand = true;
      maxYOverLand = Math.max(maxYOverLand, kite.y);
    }
    assert.notEqual(kite.mode, "crash", `should not crash while grinding across island (z=${kite.z.toFixed(1)})`);
  }
  assert.equal(grindedOverLand, true, "Kite grinds across dry land/island");
  assert.ok(maxYOverLand > WAKE_WATER_Y + 1.1, "Grind height follows rail height over island");
  assert.ok(kite.z > islandMaxZ + 2, `Kite exited island back into water (z=${kite.z.toFixed(1)})`);

  // Leaving/bailing off the rail while over land triggers normal crash!
  const bailKite = new WaterBody("kite");
  bailKite.place(0, 20, 0, railWorld);
  bailKite.x = 5;
  bailKite.z = 20;
  bailKite.speed = 8;
  bailKite.step(1 / 60, { steer: 0, gas: 1, jump: false, grab: false, kiteX: 0, kiteY: 0 }, railWorld);
  assert.equal(bailKite.mode, "crash", "Leaving rail over dry land triggers normal crash");
});

console.log(`PASS: ${passed} custom-rail tests`);
