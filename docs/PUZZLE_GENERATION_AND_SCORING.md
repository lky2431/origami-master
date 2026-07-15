# Puzzle Generation And Scoring

## Generator Principle

Generate the solution first, then hide it.

Random targets are risky because they may be impossible or unfun. Instead:

1. Start with one or more source dots.
2. Generate a hidden sequence of folds.
3. Simulate those folds.
4. Use the final dot set as the target.
5. Give the player the source dots, target dots, and fold limit.

This guarantees the puzzle has at least one solution.

## Fold Generation Rules

For early puzzles:

- Use 1 source dot.
- Use 1 to 4 hidden folds.
- Keep target dot count between 2 and 10.
- Reject folds that create no new dots.
- Reject results where too many dots overlap.
- Reject results where most dots land near the paper edge.

## Difficulty Controls

Difficulty can be controlled by:

- Number of hidden folds.
- Target tolerance radius.
- Paper aspect ratio.
- Source dot count.
- Whether folds are axis-aligned, diagonal, or fully arbitrary.
- Whether extra dots are penalized strongly.

## Recommended Scoring

The score should reward close attempts without requiring exact geometry.

```text
score = targetScore - extraDotPenalty - foldPenalty
```

### Target Score

For each target dot:

- Full points if a player dot is within radius `r`.
- Partial points if within `2r`.
- Zero if farther than `2r`.

Each player dot should match at most one target dot.

### Extra Dot Penalty

Extra dots should hurt, but not destroy the score:

- No penalty if an extra dot is near an already matched target.
- Small penalty if it is near any target.
- Larger penalty if it is far from all targets.

### Fold Penalty

Use fold count as a tie-breaker first. Only add a small score penalty for extra folds, otherwise players may be afraid to experiment.

## Result Ranking

Leaderboard order:

1. Higher score.
2. Fewer folds.
3. Fewer extra dots.
4. Faster completion time.

## Feedback To Player

After submit:

- Highlight matched target dots.
- Show unmatched target dots.
- Show extra dots.
- Show score percentage.
- Show best possible fold count only after the puzzle is solved, if known.

## Share Text

```text
Fold Master #12
94% match
4 folds
1 extra dot
Best streak: 5
```

