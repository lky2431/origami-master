# Implementation Plan

## Phase 1: Geometry Prototype

Goal: prove that folding feels good.

Tasks:

- Create a bounded paper rectangle.
- Render source dots and target dots.
- Let the player draw a fold line.
- Reflect dots across the line.
- Ignore reflected dots outside the paper.
- Render preview dots before confirmation.
- Confirm fold to stamp dots.
- Add undo and reset.

Success criteria:

- A player can understand the fold result visually.
- The preview matches the committed result.
- The game feels usable with mouse or touch input.

## Phase 2: Puzzle State

Goal: make it a complete solvable puzzle.

Tasks:

- Add fold limit.
- Add submit button.
- Add scoring.
- Add win/near-win states.
- Add deterministic daily puzzle seed.
- Store best score locally.

Success criteria:

- A full play session has start, play, submit, and result states.
- Restarting the same daily puzzle gives the same target.

## Phase 3: Puzzle Generation

Goal: produce solvable daily targets.

Tasks:

- Generate a hidden sequence of valid folds.
- Simulate folds from source dots.
- Use the resulting dots as the target.
- Add controlled noise only after the base generator works.
- Save seed, source dots, target dots, and fold limit.

Success criteria:

- Generated puzzles are always solvable.
- Easy puzzles do not require more than 2 to 3 folds.

## Phase 4: Polish

Goal: make the demo compelling in 10 seconds.

Tasks:

- Add smooth fold preview animation.
- Add target-match highlights.
- Add result share text.
- Add daily leaderboard placeholder or integration.
- Improve mobile layout.

Success criteria:

- The first action looks satisfying.
- The player can see whether they are close without reading a manual.

## Suggested Data Model

```ts
type Vec2 = {
  x: number;
  y: number;
};

type Dot = {
  id: string;
  position: Vec2;
  color: string;
  generation: number;
};

type FoldLine = {
  point: Vec2;
  normal: Vec2;
};

type Puzzle = {
  id: string;
  seed: string;
  paperWidth: number;
  paperHeight: number;
  sourceDots: Dot[];
  targetDots: Vec2[];
  foldLimit: number;
};

type FoldResult = {
  foldLine: FoldLine;
  createdDots: Dot[];
  ignoredDots: Dot[];
};
```

## Geometry Notes

Represent the fold line as a point `p` and a normalized direction `d`, or as a point `p` and normalized normal `n`.

Reflect a point `x` across the line:

```text
signedDistance = dot(x - p, n)
reflected = x - 2 * signedDistance * n
```

A reflected dot is valid only if:

```text
0 <= reflected.x <= paperWidth
0 <= reflected.y <= paperHeight
```

