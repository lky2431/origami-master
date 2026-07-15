export type OrigamiVec2 = {
  x: number;
  y: number;
};

export type OrigamiPuzzle = {
  seed: number;
  source: OrigamiVec2;
  targetDots: OrigamiVec2[];
  foldLimit: number;
};

type FoldLine = {
  a: OrigamiVec2;
  b: OrigamiVec2;
  normal: OrigamiVec2;
};

export const createOrigamiPuzzle = (seed: number): OrigamiPuzzle => {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const random = randomFromSeed(seed + attempt * 977);
    const source = { x: 0.25 + random() * 0.5, y: 0.25 + random() * 0.5 };
    const foldLimit = 3;
    let dots = [source];

    for (let foldIndex = 0; foldIndex < foldLimit; foldIndex += 1) {
      const line = randomFoldLine(random);
      const created = createdDotsForFold(line, dots);
      if (created.length === 0) {
        continue;
      }
      dots = mergeDots([...dots, ...created]);
    }

    if (dots.length >= 5 && dots.length <= 11) {
      return { seed, source, targetDots: dots, foldLimit };
    }
  }

  return {
    seed,
    source: { x: 0.37, y: 0.55 },
    targetDots: [
      { x: 0.37, y: 0.55 },
      { x: 0.63, y: 0.55 },
      { x: 0.37, y: 0.28 },
      { x: 0.63, y: 0.28 },
      { x: 0.5, y: 0.74 },
    ],
    foldLimit: 3,
  };
};

const randomFoldLine = (random: () => number): FoldLine => {
  const center = { x: 0.18 + random() * 0.64, y: 0.18 + random() * 0.64 };
  const angle = random() * Math.PI;
  const length = 0.82;
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const a = { x: center.x - dir.x * length, y: center.y - dir.y * length };
  const b = { x: center.x + dir.x * length, y: center.y + dir.y * length };
  return { a, b, normal: normalForLine(a, b) };
};

const createdDotsForFold = (line: FoldLine, dots: OrigamiVec2[]): OrigamiVec2[] => {
  const created: OrigamiVec2[] = [];

  dots.forEach((dot) => {
    const signed = signedDistance(dot, line);
    if (Math.abs(signed) <= 0.004) {
      return;
    }

    const reflected = {
      x: dot.x - 2 * signed * line.normal.x,
      y: dot.y - 2 * signed * line.normal.y,
    };

    if (isPaperPoint(reflected) && !hasNearDot([...dots, ...created], reflected, 0.018)) {
      created.push(reflected);
    }
  });

  return created;
};

const signedDistance = (point: OrigamiVec2, line: FoldLine): number => {
  return (point.x - line.a.x) * line.normal.x + (point.y - line.a.y) * line.normal.y;
};

const normalForLine = (a: OrigamiVec2, b: OrigamiVec2): OrigamiVec2 => {
  const dir = normalized({ x: b.x - a.x, y: b.y - a.y });
  return { x: -dir.y, y: dir.x };
};

const normalized = (vector: OrigamiVec2): OrigamiVec2 => {
  const length = Math.max(0.00001, Math.hypot(vector.x, vector.y));
  return { x: vector.x / length, y: vector.y / length };
};

const mergeDots = (dots: OrigamiVec2[]): OrigamiVec2[] => {
  const merged: OrigamiVec2[] = [];
  dots.forEach((dot) => {
    if (!hasNearDot(merged, dot, 0.016)) {
      merged.push(dot);
    }
  });
  return merged;
};

const hasNearDot = (dots: OrigamiVec2[], dot: OrigamiVec2, tolerance: number): boolean => {
  return dots.some((other) => Math.hypot(other.x - dot.x, other.y - dot.y) <= tolerance);
};

const isPaperPoint = (point: OrigamiVec2): boolean => {
  return point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
};

const randomFromSeed = (seed: number): () => number => {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};
