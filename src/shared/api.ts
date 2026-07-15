import type { OrigamiPuzzle } from "./origamiPuzzle";

export type InitResponse = {
  type: "init";
  postId: string;
  count: number;
  username: string;
};

export type IncrementResponse = {
  type: "increment";
  postId: string;
  count: number;
};

export type DecrementResponse = {
  type: "decrement";
  postId: string;
  count: number;
};

export type LevelResponse = OrigamiPuzzle & {
  type: "level";
  levelSource: "moderator" | "daily";
  puzzleId: string;
  dateLabel: string;
  title: string;
};

export type LeaderboardEntry = {
  username: string;
  score: number;
  folds: number;
  extra: number;
  matched: number;
  targetCount: number;
  completedAt: number;
};

export type ScoreSubmitRequest = {
  puzzleId: string;
  seed: number;
  score: number;
  folds: number;
  extra: number;
  matched: number;
  targetCount: number;
};

export type ScoreSubmitResponse = {
  type: "score";
  entry: LeaderboardEntry;
  leaderboard: LeaderboardEntry[];
};

export type LeaderboardResponse = {
  type: "leaderboard";
  puzzleId: string;
  leaderboard: LeaderboardEntry[];
};
