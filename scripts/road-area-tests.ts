/** Streets side by side: one plain asphalt area, and no ground comes up through it on a twisted slope. */
import assert from "node:assert/strict";
import * as THREE from "three";
import { cellTriangleHeight, cutPlaza } from "../client/src/render/roadTiles.ts";

const tile = new THREE.BoxGeometry(10, 0.1, 10);
tile.setAttribute("color", new THREE.Float32BufferAttribute(new Array(tile.getAttribute("position").count * 3).fill(0.5), 3));
const open = cutPlaza(tile, 15);
const colors = open.getAttribute("color");
const seen = new Set<string>();
for (let i = 0; i < colors.count; i += 1) seen.add([colors.getX(i), colors.getY(i), colors.getZ(i)].map((v) => v.toFixed(3)).join());
assert.equal(seen.size, 1, "the middle of a square has one colour");

// Ground and street meet on the edges of a cell; only the middle of a twisted cell differs
const corners = [0, 3, 0, 3] as const;
assert.equal(cellTriangleHeight(corners, 0.5, 0.5), 0);
assert.equal(cellTriangleHeight(corners, 0.5, 0), 1.5);
console.log("road-area-tests ok");
