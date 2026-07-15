import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  DecrementResponse,
  IncrementResponse,
  InitResponse,
  LeaderboardEntry,
  LeaderboardResponse,
  LevelResponse,
  ScoreSubmitRequest,
  ScoreSubmitResponse,
} from '../../shared/api';
import { createOrigamiPuzzle } from '../../shared/origamiPuzzle';
import type { OrigamiPuzzle } from '../../shared/origamiPuzzle';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

const LEVEL_SEED_KEY = 'origami-master:level-seed';
const LEVEL_META_KEY = 'origami-master:level-meta';
const LEADERBOARD_INDEX_KEY = 'origami-master:leaderboard-index';
const LEADERBOARD_LIMIT = 10;

type LevelMeta = OrigamiPuzzle & {
  dateKey?: string;
  puzzleId: string;
  dateLabel: string;
  title: string;
  createdAt: number;
};

const pad2 = (value: number) => String(value).padStart(2, '0');

const buildDateParts = (date: Date) => {
  const dateKey = `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
  const seed = date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
  const dateLabel = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return { dateKey, seed, dateLabel };
};

const createLevelMeta = (seed: number, date = new Date()): LevelMeta => {
  const { dateKey, dateLabel } = buildDateParts(date);
  const puzzle = createOrigamiPuzzle(seed);
  return {
    ...puzzle,
    dateKey,
    puzzleId: `daily:${dateKey}:${seed}`,
    dateLabel,
    title: `Origami Master - ${dateKey} Daily Challenge`,
    createdAt: Date.now(),
  };
};

const getLeaderboardKey = (puzzleId: string) => `origami-master:leaderboard:${puzzleId}`;

const parseStringList = (value: string | undefined | null): string[] => {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as string[];
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
};

const isLevelMeta = (value: Partial<LevelMeta>): value is LevelMeta => {
  return (
    Number.isFinite(value.seed) &&
    typeof value.puzzleId === 'string' &&
    value.puzzleId.length > 0 &&
    typeof value.dateLabel === 'string' &&
    typeof value.title === 'string' &&
    Number.isFinite(value.createdAt) &&
    typeof value.source === 'object' &&
    Number.isFinite(value.source.x) &&
    Number.isFinite(value.source.y) &&
    Array.isArray(value.targetDots) &&
    value.targetDots.every((dot) => Number.isFinite(dot.x) && Number.isFinite(dot.y)) &&
    Number.isFinite(value.foldLimit)
  );
};

const parseLeaderboard = (value: string | undefined | null): LeaderboardEntry[] => {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as LeaderboardEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const sortLeaderboard = (entries: LeaderboardEntry[]) => {
  return entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.folds !== b.folds) return a.folds - b.folds;
    if (a.extra !== b.extra) return a.extra - b.extra;
    return a.completedAt - b.completedAt;
  });
};

const isBetterEntry = (next: LeaderboardEntry, previous: LeaderboardEntry) => {
  if (next.score !== previous.score) return next.score > previous.score;
  if (next.folds !== previous.folds) return next.folds < previous.folds;
  if (next.extra !== previous.extra) return next.extra < previous.extra;
  return next.completedAt < previous.completedAt;
};

api.get('/init', async (c) => {
  const { postId } = context;

  if (!postId) {
    console.error('API Init Error: postId not found in devvit context');
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required but missing from context',
      },
      400
    );
  }

  try {
    const [count, username] = await Promise.all([
      redis.get('count'),
      reddit.getCurrentUsername(),
    ]);

    return c.json<InitResponse>({
      type: 'init',
      postId: postId,
      count: count ? parseInt(count) : 0,
      username: username ?? 'anonymous',
    });
  } catch (error) {
    console.error(`API Init Error for post ${postId}:`, error);
    let errorMessage = 'Unknown error during initialization';
    if (error instanceof Error) {
      errorMessage = `Initialization failed: ${error.message}`;
    }
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage },
      400
    );
  }
});

api.post('/increment', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', 1);
  return c.json<IncrementResponse>({
    count,
    postId,
    type: 'increment',
  });
});

api.post('/decrement', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', -1);
  return c.json<DecrementResponse>({
    count,
    postId,
    type: 'decrement',
  });
});

api.get('/level', async (c) => {
  const savedMeta = await redis.get(LEVEL_META_KEY);
  if (savedMeta) {
    try {
      const meta = JSON.parse(savedMeta) as Partial<LevelMeta>;
      if (isLevelMeta(meta)) {
        return c.json<LevelResponse>({
          ...meta,
          type: 'level',
          levelSource: 'moderator',
          puzzleId: meta.puzzleId,
          dateLabel: meta.dateLabel,
          title: meta.title,
        });
      }
    } catch {
      await redis.del(LEVEL_META_KEY);
    }
  }

  const savedSeed = await redis.get(LEVEL_SEED_KEY);
  if (savedSeed) {
    const seed = parseInt(savedSeed);
    if (Number.isFinite(seed)) {
      const meta = createLevelMeta(seed);
      return c.json<LevelResponse>({
        ...meta,
        type: 'level',
        levelSource: 'moderator',
        puzzleId: meta.puzzleId,
        dateLabel: meta.dateLabel,
        title: meta.title,
      });
    }
  }

  const today = createLevelMeta(buildDateParts(new Date()).seed);
  return c.json<LevelResponse>({
    ...today,
    type: 'level',
    levelSource: 'daily',
    puzzleId: today.puzzleId,
    dateLabel: today.dateLabel,
    title: today.title,
  });
});

api.get('/leaderboard', async (c) => {
  const puzzleId = c.req.query('puzzleId');
  if (!puzzleId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'puzzleId is required' }, 400);
  }

  const leaderboard = sortLeaderboard(parseLeaderboard(await redis.get(getLeaderboardKey(puzzleId)))).slice(0, LEADERBOARD_LIMIT);
  return c.json<LeaderboardResponse>({
    type: 'leaderboard',
    puzzleId,
    leaderboard,
  });
});

api.post('/score', async (c) => {
  const body = await c.req.json<ScoreSubmitRequest>();
  const seed = Number(body.seed);
  const score = Number(body.score);
  const folds = Number(body.folds);
  const extra = Number(body.extra);
  const matched = Number(body.matched);
  const targetCount = Number(body.targetCount);

  if (
    typeof body.puzzleId !== 'string' ||
    body.puzzleId.length === 0 ||
    body.puzzleId.length > 140 ||
    ![seed, score, folds, extra, matched, targetCount].every(Number.isFinite)
  ) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Invalid score payload' }, 400);
  }

  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  const entry: LeaderboardEntry = {
    username,
    score: Math.max(0, Math.min(100, Math.round(score))),
    folds: Math.max(0, Math.round(folds)),
    extra: Math.max(0, Math.round(extra)),
    matched: Math.max(0, Math.round(matched)),
    targetCount: Math.max(0, Math.round(targetCount)),
    completedAt: Date.now(),
  };

  const key = getLeaderboardKey(body.puzzleId);
  const existing = parseLeaderboard(await redis.get(key));
  const previousIndex = existing.findIndex((item) => item.username === username);

  if (previousIndex >= 0) {
    const previous = existing[previousIndex];
    if (previous && isBetterEntry(entry, previous)) {
      existing[previousIndex] = entry;
    }
  } else {
    existing.push(entry);
  }

  const leaderboard = sortLeaderboard(existing).slice(0, LEADERBOARD_LIMIT);
  await redis.set(key, JSON.stringify(leaderboard));
  const leaderboardKeys = new Set(parseStringList(await redis.get(LEADERBOARD_INDEX_KEY)));
  leaderboardKeys.add(key);
  await redis.set(LEADERBOARD_INDEX_KEY, JSON.stringify([...leaderboardKeys]));

  const savedEntry = leaderboard.find((item) => item.username === username) ?? entry;
  return c.json<ScoreSubmitResponse>({
    type: 'score',
    entry: savedEntry,
    leaderboard,
  });
});
