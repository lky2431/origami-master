import { reddit } from '@devvit/web/server';

export const createPost = async () => {
  const now = new Date();
  const dateKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;

  return await reddit.submitCustomPost({
    title: `Origami Master - ${dateKey} Daily Challenge`,
  });
};
