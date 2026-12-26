/**
 * The shapes a mark rides, as arithmetic.
 *
 * Every one of them is a run of straight pieces and circular ones, which is what
 * makes one implementation serve all: a length is a sum, a point is a lookup and
 * one line of trigonometry, and a part of a path is a shorter run of pieces.
 * Nothing is measured off the DOM. The superellipse is the one shape that is not
 * made of either, and is a many-sided polygon here.
 *
 * Closed paths start at twelve and run clockwise. `u` is a fraction of the whole
 * length, so equal steps of `u` are equal steps along the path, corners included.
 */

/** Where a path runs, once it has a shape. */
interface Run {
  /** Go the other way round, from the same start. */
  reverse?: boolean;
  /** Start this fraction of the way round and not at twelve. Closed paths only. */
  begin?: number;
  /** Only the part from here to here: one rank's share of a path cut in three. */
  span?: [from: number, to: number];
}

export type Path = Run &
  (
    | { shape: "circle"; x: number; y: number; r: number }
    /** |x|ⁿ + |y|ⁿ = rⁿ. 2 is a circle, 4 a squircle. */
    | { shape: "squircle"; x: number; y: number; r: number; n: number }
    /** `r` is out to the vertices, before `corner` rounds them off. */
    | {
        shape: "polygon";
        x: number;
        y: number;
        r: number;
        sides: number;
        corner: number;
        /** A side at the top, and not a vertex. */
        flat: boolean;
      }
    | { shape: "stadium"; x: number; y: number; w: number; h: number; corner: number }
    /** A gauge: `sweep` degrees of a circle, open at the bottom. */
    | { shape: "arc"; x: number; y: number; r: number; sweep: number }
    | { shape: "segment"; x1: number; y1: number; x2: number; y2: number }
  );

export type Shape = Path["shape"];

type Piece =
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; length: number }
  | { kind: "arc"; x: number; y: number; r: number; a0: number; a1: number; length: number };

export interface Point {
  x: number;
  y: number;
  /** Which way the path is heading here, in radians: 0 is to the right. */
  angle: number;
}

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Curve {
  length: number;
  closed: boolean;
  /** The middle, where a hand or a sector starts from. */
  centre: { x: number; y: number };
  /** The whole path, for a `d` attribute. */
  d: string;
  /** Goes round again past 1 on a closed path, and stops at the ends of an open one. */
  at(u: number): Point;
  /** The part between two fractions, for a `d`. `join` carries on from a point
   *  already drawn to, instead of starting a new subpath. */
  slice(from: number, to: number, join?: boolean): string;
  bounds(): Bounds;
}

const { PI, abs, cos, hypot, min, sin, tan } = Math;
const EPSILON = 1e-6;

const line = (x1: number, y1: number, x2: number, y2: number): Piece => ({
  kind: "line",
  x1,
  y1,
  x2,
  y2,
  length: hypot(x2 - x1, y2 - y1),
});
const arc = (x: number, y: number, r: number, a0: number, a1: number): Piece => ({
  kind: "arc",
  x,
  y,
  r,
  a0,
  a1,
  length: abs(a1 - a0) * r,
});

/** Part of a piece, by length from its start. */
function cut(piece: Piece, from: number, to: number): Piece {
  const a = piece.length ? from / piece.length : 0;
  const b = piece.length ? to / piece.length : 0;
  if (piece.kind === "line") {
    const { x1, y1, x2, y2 } = piece;
    const [dx, dy] = [x2 - x1, y2 - y1];
    return line(x1 + dx * a, y1 + dy * a, x1 + dx * b, y1 + dy * b);
  }
  const turn = piece.a1 - piece.a0;
  return arc(piece.x, piece.y, piece.r, piece.a0 + turn * a, piece.a0 + turn * b);
}

const total = (pieces: Piece[]) => pieces.reduce((sum, piece) => sum + piece.length, 0);

/** The pieces between two lengths. */
function between(pieces: Piece[], from: number, to: number): Piece[] {
  const out: Piece[] = [];
  let start = 0;
  for (const piece of pieces) {
    const a = Math.max(from - start, 0);
    const b = min(to - start, piece.length);
    if (b - a > EPSILON) out.push(cut(piece, a, b));
    start += piece.length;
  }
  return out;
}

const backwards = (pieces: Piece[]): Piece[] =>
  [...pieces]
    .reverse()
    .map((p) =>
      p.kind === "line" ? line(p.x2, p.y2, p.x1, p.y1) : arc(p.x, p.y, p.r, p.a1, p.a0),
    );

function pointOn(piece: Piece, along: number): Point {
  const f = piece.length ? along / piece.length : 0;
  if (piece.kind === "line") {
    return {
      x: piece.x1 + (piece.x2 - piece.x1) * f,
      y: piece.y1 + (piece.y2 - piece.y1) * f,
      angle: Math.atan2(piece.y2 - piece.y1, piece.x2 - piece.x1),
    };
  }
  const a = piece.a0 + (piece.a1 - piece.a0) * f;
  return {
    x: piece.x + cos(a) * piece.r,
    y: piece.y + sin(a) * piece.r,
    angle: a + (piece.a1 >= piece.a0 ? PI / 2 : -PI / 2),
  };
}

const n = (value: number) => String(Math.round(value * 1000) / 1000);

function draw(pieces: Piece[], join: boolean): string {
  let d = "";
  for (const [i, piece] of pieces.entries()) {
    if (i === 0) {
      const { x, y } = pointOn(piece, 0);
      d += `${join ? "L" : "M"}${n(x)} ${n(y)}`;
    }
    const { x, y } = pointOn(piece, piece.length);
    if (piece.kind === "line") d += `L${n(x)} ${n(y)}`;
    else {
      const large = abs(piece.a1 - piece.a0) > PI ? 1 : 0;
      d += `A${n(piece.r)} ${n(piece.r)} 0 ${large} ${piece.a1 > piece.a0 ? 1 : 0} ${n(x)} ${n(y)}`;
    }
  }
  return d;
}

/** Corners joined by straight sides, given as arcs in order: a closed run. */
function joined(corners: Piece[]): Piece[] {
  return corners.flatMap((corner, i) => {
    const next = corners[(i + 1) % corners.length]!;
    const from = pointOn(corner, corner.length);
    const to = pointOn(next, 0);
    return [corner, line(from.x, from.y, to.x, to.y)];
  });
}

function pieces(path: Path): Piece[] {
  switch (path.shape) {
    case "circle": {
      const { x, y, r } = path;
      // In halves: an arc that ends where it began draws nothing.
      return [arc(x, y, r, -PI / 2, PI / 2), arc(x, y, r, PI / 2, (3 * PI) / 2)];
    }
    case "arc": {
      const half = (path.sweep * PI) / 360;
      const { x, y, r } = path;
      return [arc(x, y, r, -PI / 2 - half, -PI / 2), arc(x, y, r, -PI / 2, -PI / 2 + half)];
    }
    case "segment":
      return [line(path.x1, path.y1, path.x2, path.y2)];
    case "squircle": {
      const sides = 144;
      const points = Array.from({ length: sides + 1 }, (_, i) => {
        const a = (i / sides) * 2 * PI - PI / 2;
        const reach = path.r / (abs(cos(a)) ** path.n + abs(sin(a)) ** path.n) ** (1 / path.n);
        return [path.x + cos(a) * reach, path.y + sin(a) * reach] as const;
      });
      return points
        .slice(1)
        .map(([x, y], i) => line(points[i]![0], points[i]![1], x, y));
    }
    case "polygon": {
      const step = (2 * PI) / path.sides;
      const inward = path.r - path.corner / cos(step / 2);
      const corners = Array.from({ length: path.sides }, (_, i) => {
        const a = -PI / 2 + (path.flat ? step / 2 : 0) + i * step;
        return arc(
          path.x + cos(a) * inward,
          path.y + sin(a) * inward,
          path.corner,
          a - step / 2,
          a + step / 2,
        );
      });
      const run = joined(corners);
      // Back to twelve: the middle of the last side, or of the first corner.
      return shifted(
        run,
        path.flat ? total(run) - run[run.length - 1]!.length / 2 : corners[0]!.length / 2,
      );
    }
    case "stadium": {
      const { x, y, w, h, corner: r } = path;
      const [dx, dy] = [w / 2 - r, h / 2 - r];
      const run = joined([
        arc(x + dx, y - dy, r, -PI / 2, 0),
        arc(x + dx, y + dy, r, 0, PI / 2),
        arc(x - dx, y + dy, r, PI / 2, PI),
        arc(x - dx, y - dy, r, PI, (3 * PI) / 2),
      ]);
      return shifted(run, total(run) - dx);
    }
  }
}

/** A closed run, started somewhere else along itself. */
function shifted(run: Piece[], by: number): Piece[] {
  const length = total(run);
  const at = ((by % length) + length) % length;
  return [...between(run, at, length), ...between(run, 0, at)];
}

export const isOpen = (path: Path) =>
  path.shape === "arc" || path.shape === "segment" || path.span !== undefined;

export function curveOf(path: Path): Curve {
  let run = pieces(path);
  if (path.reverse) run = backwards(run);
  if (path.begin) run = shifted(run, path.begin * total(run));
  if (path.span) {
    const whole = total(run);
    run = between(run, path.span[0] * whole, path.span[1] * whole);
  }
  run = run.filter((piece) => piece.length > EPSILON);

  const length = total(run);
  const closed = !isOpen(path);
  const starts: number[] = [];
  let sum = 0;
  for (const piece of run) {
    starts.push(sum);
    sum += piece.length;
  }

  const at = (u: number): Point => {
    const f = closed ? u - Math.floor(u) : min(1, Math.max(0, u));
    const s = f * length;
    let i = run.length - 1;
    while (i > 0 && starts[i]! > s) i--;
    return pointOn(run[i]!, s - starts[i]!);
  };

  return {
    length,
    closed,
    centre:
      path.shape === "segment"
        ? { x: (path.x1 + path.x2) / 2, y: (path.y1 + path.y2) / 2 }
        : { x: path.x, y: path.y },
    d: draw(run, false) + (closed ? "Z" : ""),
    at,
    slice: (from, to, join = false) => draw(between(run, from * length, to * length), join),
    bounds() {
      const box: Bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      const samples = 240;
      for (let i = 0; i <= samples; i++) {
        // Just short of 1, which on a closed path is the start again.
        const { x, y } = at(min(i / samples, 1 - EPSILON));
        box.x0 = min(box.x0, x);
        box.y0 = min(box.y0, y);
        box.x1 = Math.max(box.x1, x);
        box.y1 = Math.max(box.y1, y);
      }
      return box;
    },
  };
}

/** From the middle out to the nearest point of a closed path, or of an arc. */
export function inradius(path: Path): number {
  switch (path.shape) {
    case "polygon":
      return path.r * cos(PI / path.sides);
    case "stadium":
      return min(path.w, path.h) / 2;
    case "segment":
      return 0;
    default:
      return path.r;
  }
}

/**
 * The same path `by` further in, all the way round: the next lane. Negative goes
 * out. Corners keep their proportion, so a nest of them reads as one shape.
 */
export function inset(path: Path, by: number): Path {
  switch (path.shape) {
    case "polygon": {
      const r = path.r - by / cos(PI / path.sides);
      return { ...path, r, corner: (path.corner * r) / path.r };
    }
    case "stadium": {
      const [w, h] = [path.w - 2 * by, path.h - 2 * by];
      return { ...path, w, h, corner: (path.corner * min(w, h)) / min(path.w, path.h) };
    }
    case "segment":
      return path;
    default:
      return { ...path, r: path.r - by };
  }
}

/** A path moved and scaled so that it just fills a box, and sits in the middle of it. */
export function fitted(path: Path, width: number, height: number, clearance: number): Path {
  if (path.shape === "segment") return path;
  const box = curveOf(path).bounds();
  const k = min(
    (width - 2 * clearance) / (box.x1 - box.x0),
    (height - 2 * clearance) / (box.y1 - box.y0),
  );
  const place = {
    x: width / 2 - ((box.x0 + box.x1) / 2 - path.x) * k,
    y: height / 2 - ((box.y0 + box.y1) / 2 - path.y) * k,
  };
  if (path.shape === "stadium")
    return { ...path, ...place, w: path.w * k, h: path.h * k, corner: path.corner * k };
  if (path.shape === "polygon")
    return { ...path, ...place, r: path.r * k, corner: path.corner * k };
  return { ...path, ...place, r: path.r * k };
}
