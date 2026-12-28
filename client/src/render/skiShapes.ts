/** Numbers shared by the ski models and by what moves on them. No imports: models.ts and the rides both need this. */

/** Kicker of the snow park: run-up length, width, lip height and place of the lip in front of the middle. */
export const KICKER = { length: 7.2, width: 5, height: 1.9, lip: 3.2 };
/** Snow cannon: how far the barrel is turned up, and where the snow leaves it. */
export const CANNON_TILT = 0.44;
export const CANNON_MOUTH = { y: 2.78, z: 1.05 };
/** Groomed run: middle beside the lift rope, half width. */
export { PISTE_OFFSET } from "../../../shared/src/index.ts";
export { RUN_HALF as PISTE_HALF } from "../../../shared/src/index.ts";
