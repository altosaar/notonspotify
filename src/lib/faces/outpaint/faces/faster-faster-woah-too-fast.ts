/**
 * The time in neon: a light runs back and forth along the strokes of each digit,
 * faster as the minute goes on, on black, in a faint pool of its own colour that
 * has faded out well inside the box. What is drawn is digits and nothing else.
 *
 * So nothing structural continues. The next thing along would be another digit,
 * and a continuation doesn't write. The layout does have an answer, though: it
 * asks for the whole window and sets the digits to its width, up to 1180px. Given
 * the stage it does just that, so `reflow`. `ambient` is the other way to go, the
 * neon lighting the room.
 */
import type { Outpainter } from "../types.ts";

export default [] as Outpainter[];
export const recommended = "reflow";
