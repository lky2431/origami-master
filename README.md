# Origami Master

Origami Master is a daily spatial puzzle built to play directly inside Reddit. Players fold a virtual sheet of paper to reproduce a target arrangement of ink marks, using only three folds before the timer expires.

The game combines a Japanese-inspired visual style with short, replayable challenges, animated paper folding, and a daily community leaderboard.

## How to Play

1. Open the Origami Master post and press **Start**.
2. Hold **Target** to preview the red marks you need to reproduce.
3. Drag across the paper to place a fold axis.
4. Review the crease and confirm the fold.
5. Match as many target marks as possible within three folds and 90 seconds.

Each fold mirrors the existing ink marks across the selected axis. Correct matches increase the final score, while unnecessary extra marks reduce it. Players can undo or redo folds before completing the challenge.

## Features

- A deterministic daily origami puzzle
- Three-fold, 90-second challenges
- Responsive mobile and desktop layouts inside Reddit
- Continuous forward and reverse paper-fold animations
- Hold-to-preview target overlay
- Fold confirmation, undo, and redo controls
- Match scoring with penalties for extra marks
- Daily top-10 leaderboard using Reddit usernames
- Fast inline splash view and an expanded gameplay view
- Moderator tools for creating or resetting daily challenges

## Reddit Integration

Origami Master is a Devvit Web application. The inline entry point provides a lightweight preview in the Reddit feed, while the expanded entry point loads the complete Phaser game and React interface.

The backend uses Devvit's server environment to:

- Read the current Reddit username for leaderboard entries
- Store daily challenge data and scores in Redis
- Create the initial game post when the app is installed
- Provide moderator-only challenge management actions

No external account or separate sign-in is required.

### Moderator Actions

After installation, subreddit moderators can use the app menu to:

- **Create today's challenge** - generates and posts the day's challenge once
- **Reset Origami Master data** - clears the saved challenge and leaderboard data

## Technology

- [Devvit Web](https://developers.reddit.com/) for Reddit hosting and platform APIs
- [Phaser](https://phaser.io/) for the game canvas and fold animation
- [React](https://react.dev/) for the gameplay HUD and result screens
- [Vite](https://vite.dev/) for client and server builds
- [Hono](https://hono.dev/) for backend routes
- TypeScript for shared client/server types
- Devvit Redis for challenge and leaderboard persistence
