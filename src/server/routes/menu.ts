import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, redis } from '@devvit/web/server';
import { createPost } from '../core/post';
import { createOrigamiPuzzle } from '../../shared/origamiPuzzle';
import type { OrigamiPuzzle } from '../../shared/origamiPuzzle';

export const menu = new Hono();

const LEVEL_SEED_KEY = 'origami-master:level-seed';
const LEVEL_META_KEY = 'origami-master:level-meta';
const LEADERBOARD_INDEX_KEY = 'origami-master:leaderboard-index';

type LevelMeta = OrigamiPuzzle & {
  dateKey: string;
  puzzleId: string;
  dateLabel: string;
  title: string;
  createdAt: number;
};

const pad2 = (value: number) => String(value).padStart(2, '0');

const getDateKey = (date = new Date()) => {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
};

const createLevelMeta = (seed: number, date = new Date()): LevelMeta => {
  const dateKey = getDateKey(date);
  const dateLabel = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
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

const getMetaDateKey = (meta: Partial<LevelMeta>) => {
  if (typeof meta.dateKey === 'string' && meta.dateKey.length > 0) {
    return meta.dateKey;
  }

  if (typeof meta.puzzleId === 'string') {
    const match = /^daily:(\d{4}-\d{2}-\d{2}):/.exec(meta.puzzleId);
    return match?.[1] ?? null;
  }

  return null;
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

menu.post('/post-create', async (c) => {
  try {
    const post = await createPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create post',
      },
      400
    );
  }
});

menu.post('/level-create', async (c) => {
  const todayKey = getDateKey();
  const savedMeta = await redis.get(LEVEL_META_KEY);
  if (savedMeta) {
    try {
      const meta = JSON.parse(savedMeta) as Partial<LevelMeta>;
      if (getMetaDateKey(meta) === todayKey) {
        return c.json<UiResponse>(
          {
            showToast: `Today's challenge already exists: ${meta.title ?? todayKey}`,
          },
          200
        );
      }
    } catch {
      // Invalid metadata should not block moderators from creating today's challenge.
    }
  }

  const seed = Math.floor((Date.now() + Math.random() * 0x7fffffff) % 0x7fffffff);
  const meta = createLevelMeta(seed);
  await redis.set(LEVEL_SEED_KEY, String(seed));
  await redis.set(LEVEL_META_KEY, JSON.stringify(meta));
  const post = await createPost();

  return c.json<UiResponse>(
    {
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
    },
    200
  );
});

menu.post('/level-reset', async (c) => {
  const keys = new Set<string>([
    LEVEL_SEED_KEY,
    LEVEL_META_KEY,
    LEADERBOARD_INDEX_KEY,
  ]);

  const savedMeta = await redis.get(LEVEL_META_KEY);
  if (savedMeta) {
    try {
      const meta = JSON.parse(savedMeta) as Partial<LevelMeta>;
      if (typeof meta.puzzleId === 'string' && meta.puzzleId.length > 0) {
        keys.add(getLeaderboardKey(meta.puzzleId));
      }
    } catch {
      // Invalid metadata is still cleared by deleting LEVEL_META_KEY.
    }
  }

  parseStringList(await redis.get(LEADERBOARD_INDEX_KEY)).forEach((key) => keys.add(key));
  await redis.del(...keys);

  return c.json<UiResponse>(
    {
      showToast: 'Origami Master challenge data was reset',
    },
    200
  );
});
