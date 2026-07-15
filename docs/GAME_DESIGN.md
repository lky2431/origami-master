# Game Design

## Player Fantasy

The player feels like they are solving a visual origami puzzle. Each fold is simple, but the chain reaction of mirrored dots creates strategy.

## Main Game Loop

1. Inspect the start dot and target pattern.
2. Draw a fold line.
3. Preview the mirrored dot positions.
4. Confirm or adjust the fold.
5. Repeat until the fold limit is reached or the player submits.
6. Receive a score and compare with the daily leaderboard.

## Board Elements

### Paper

A bounded rectangle. Dots outside this rectangle do not count and are not stamped.

### Source Dots

Existing ink dots on the paper. In the simplest version, all existing dots can be reflected by future folds. This creates exponential growth and makes the puzzle interesting.

### Target Dots

The desired final pattern. Target dots should be rendered as rings or ghost dots so they do not get confused with created ink.

### Fold Line

A line drawn by the player. It can be any angle and position. The line should have a handle-based editor or drag gesture so it can be adjusted before confirmation.

## Recommended Constraints

Freeform folding is part of the identity, but the game still needs fairness:

- Limit each puzzle to 3 to 6 folds.
- Use generous target tolerance.
- Show live preview dots before commit.
- Allow undo.
- Avoid exact-match-only scoring.

## Difficulty Curve

### Tutorial

- One dot.
- One fold.
- Two target dots.
- Large tolerance.

### Easy

- One dot.
- Two or three folds.
- Four to six target dots.

### Medium

- One or two source dots.
- Three to five folds.
- Some reflected dots fall outside the paper.

### Hard

- Smaller tolerance.
- More target dots.
- Extra dot penalty matters.
- Hidden optimal fold count.

## Daily Challenge Format

Each daily puzzle should use a fixed seed so every player receives the same target. The result can be shared as:

```text
Fold Master #12
94% match
4 folds
1 extra dot
Streak: 5
```

## What To Avoid

- Do not require pixel-perfect placement.
- Do not hide the fold result until after confirmation.
- Do not make the first puzzle require geometry knowledge.
- Do not add complex story or upgrades before the core fold interaction feels good.

