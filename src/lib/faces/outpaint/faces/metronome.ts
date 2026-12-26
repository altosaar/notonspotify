/**
 * Three balls in a room. Each crosses it from left to right once per unit, the
 * second's in a minute, the minute's in an hour, bouncing between floor and
 * ceiling on the way. Every position is a fraction of the room and there is
 * nothing drawn but the balls.
 *
 * So there is no picture to continue, only a room to make bigger, and the face
 * already does that for itself: `reflow`.
 */
import type { Outpainter } from "../types.ts";

export default [] as Outpainter[];
export const recommended = "reflow";
