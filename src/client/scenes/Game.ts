import { Scene, GameObjects } from 'phaser';
import * as Phaser from 'phaser';
import type { LeaderboardEntry, LevelResponse, ScoreSubmitResponse } from '../../shared/api';
import type { OrigamiPuzzle } from '../../shared/origamiPuzzle';

type Vec2 = {
  x: number;
  y: number;
};

type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type FoldLine = {
  a: Vec2;
  b: Vec2;
  normal: Vec2;
};

type Puzzle = OrigamiPuzzle;

type ScoreResult = {
  score: number;
  matched: number;
  extra: number;
};

type TargetOverlayMode = 'auto' | 'hold' | 'drag' | 'result';

export type OrigamiUiState = {
  active: boolean;
  title: string;
  timer: string;
  foldsLeft: number;
  foldLimit: number;
  hint: string;
  targetDots: Vec2[];
  confirmVisible: boolean;
  canUndo: boolean;
  canRedo: boolean;
  resultMode: boolean;
  result: string | null;
  score: ScoreResult | null;
  leaderboard: LeaderboardEntry[];
  submittingScore: boolean;
};

const COLORS = {
  ink: 0x19120e,
  red: 0xa8281f,
  paper: 0xf2f2f2,
  creaseDark: 0x5f625b,
  creaseSoft: 0x9c9a8f,
  creaseWarm: 0xd7d0bf,
  creaseLight: 0xfffbef,
};

const FOLD_SECONDS = 90;
const TARGET_TOLERANCE = 0.052;
const FINAL_REVIEW_MS = 2200;
const FOLD_TRAVEL_MS = 760;
const FOLD_HOLD_MS = 180;
const UI_EVENT = 'origami-ui-state';

export class Game extends Scene {
  private background: GameObjects.Image | null = null;
  private paperImage: GameObjects.Image | null = null;
  private boardLayer: GameObjects.Graphics | null = null;
  private foldLayer: GameObjects.Graphics | null = null;

  private puzzle: Puzzle = { seed: 0, source: { x: 0.5, y: 0.5 }, targetDots: [], foldLimit: 0 };
  private playerDots: Vec2[] = [];
  private paperRect: Rect = { x: 0, y: 0, width: 1, height: 1 };

  private dragging = false;
  private dragStart: Vec2 | null = null;
  private dragEnd: Vec2 | null = null;
  private pendingFold: FoldLine | null = null;
  private previewDots: Vec2[] = [];
  private foldHistory: Vec2[][] = [];
  private redoHistory: Vec2[][] = [];
  private foldsUsed = 0;
  private remainingSeconds = FOLD_SECONDS;
  private resultMode = false;
  private animating = false;
  private scoreSubmitted = false;
  private leaderboard: LeaderboardEntry[] = [];
  private puzzleId = '';
  private levelTitle = 'Loading challenge';
  private hintMessage = 'Preparing today\'s locked challenge...';
  private resultMessage: string | null = null;
  private scoreResult: ScoreResult | null = null;
  private confirmVisible = false;
  private submittingScore = false;
  private levelLoaded = false;
  private finalReviewing = false;

  private targetOverlayVisible = false;
  private targetOverlayMode: TargetOverlayMode = 'auto';
  private hasShownIntroOverlay = false;
  private overlayTimer: Phaser.Time.TimerEvent | null = null;

  private readonly handleBack = () => {
    this.scene.start('MainMenu');
  };

  private readonly handleTargetPeekStart = () => {
    if (!this.levelLoaded || this.resultMode) {
      return;
    }

    this.showTargetOverlay('hold');
    this.setHint('Target overlay is on. Release to return to folding.');
  };

  private readonly handleTargetPeekEnd = () => {
    if (!this.levelLoaded || this.resultMode) {
      return;
    }

    this.hideTargetOverlay('hold');
    this.setHint('Drag across the paper to choose a fold.');
  };

  private readonly handleConfirmFold = () => {
    if (!this.levelLoaded) {
      return;
    }

    this.confirmFold();
  };

  private readonly handleCancelFold = () => {
    if (!this.levelLoaded) {
      return;
    }

    this.cancelPendingFold();
  };

  private readonly handleUndoFold = () => {
    this.undoFold();
  };

  private readonly handleRedoFold = () => {
    this.redoFold();
  };

  private readonly handleResize = (): void => {
    this.refreshLayout();
  };

  constructor() {
    super('Game');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0xf2ead7);
    this.background = this.add.image(0, 0, 'background').setOrigin(0.5);
    this.paperImage = this.add.image(0, 0, 'paper-texture').setOrigin(0.5);
    this.boardLayer = this.add.graphics();
    this.foldLayer = this.add.graphics();

    this.attachUiEvents();
    this.refreshLayout();
    this.bindInput();
    void this.loadServerLevel();

    this.scale.on('resize', this.handleResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.detachUiEvents());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.detachUiEvents());

    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (!this.levelLoaded || this.resultMode || this.finalReviewing) {
          return;
        }

        this.remainingSeconds = Math.max(0, this.remainingSeconds - 1);
        if (this.remainingSeconds === 0) {
          this.finishPuzzle();
          return;
        }
        this.emitUiState();
      },
    });
  }

  private attachUiEvents(): void {
    window.addEventListener('origami:back', this.handleBack);
    window.addEventListener('origami:target-peek-start', this.handleTargetPeekStart);
    window.addEventListener('origami:target-peek-end', this.handleTargetPeekEnd);
    window.addEventListener('origami:confirm-fold', this.handleConfirmFold);
    window.addEventListener('origami:cancel-fold', this.handleCancelFold);
    window.addEventListener('origami:undo-fold', this.handleUndoFold);
    window.addEventListener('origami:redo-fold', this.handleRedoFold);
  }

  private detachUiEvents(): void {
    this.scale.off('resize', this.handleResize);
    window.removeEventListener('origami:back', this.handleBack);
    window.removeEventListener('origami:target-peek-start', this.handleTargetPeekStart);
    window.removeEventListener('origami:target-peek-end', this.handleTargetPeekEnd);
    window.removeEventListener('origami:confirm-fold', this.handleConfirmFold);
    window.removeEventListener('origami:cancel-fold', this.handleCancelFold);
    window.removeEventListener('origami:undo-fold', this.handleUndoFold);
    window.removeEventListener('origami:redo-fold', this.handleRedoFold);
    window.dispatchEvent(new CustomEvent<OrigamiUiState>(UI_EVENT, { detail: this.buildInactiveUiState() }));
  }

  private bindInput(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.levelLoaded || this.resultMode || this.finalReviewing || this.animating || this.confirmVisible || !this.isInsidePaper(pointer.x, pointer.y)) {
        return;
      }

      this.hideTargetOverlay('hold');
      this.dragging = true;
      this.dragStart = this.screenToPaper({ x: pointer.x, y: pointer.y }, this.paperRect);
      this.dragEnd = this.dragStart;
      this.pendingFold = null;
      this.previewDots = [];
      this.showTargetOverlay('drag');
      this.setHint('Target marks are shown. Drag across the paper to choose a fold.');
      this.render();
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.dragging || !this.dragStart) {
        return;
      }

      this.dragEnd = this.clampToPaper(this.screenToPaper({ x: pointer.x, y: pointer.y }, this.paperRect));
      this.pendingFold = this.createFoldLine(this.dragStart, this.dragEnd);
      this.previewDots = this.pendingFold ? this.createdDotsForFold(this.pendingFold, this.playerDots) : [];
      this.render();
    });

    this.input.on('pointerup', () => {
      if (!this.dragging) {
        return;
      }

      this.dragging = false;
      if (!this.pendingFold || this.previewDots.length === 0) {
        this.pendingFold = null;
        this.previewDots = [];
        this.hideTargetOverlay('drag');
        this.setHint('That fold would not stamp a new dot. Try an axis that mirrors ink inside the sheet.');
        this.render();
        return;
      }

      this.showConfirmPanel();
    });
  }

  private refreshLayout(): void {
    const { width, height } = this.scale;
    this.cameras.resize(width, height);

    if (this.background) {
      this.coverImage(this.background, width, height);
    }

    const marginX = Math.max(20, Math.min(56, width * 0.055));
    const headerHeight = Math.max(94, Math.min(132, height * 0.16));
    const bottomBand = Math.max(146, Math.min(190, height * 0.23));
    const availableHeight = height - headerHeight - bottomBand;
    const paperSize = Math.max(230, Math.min(width - marginX * 2, availableHeight, 590));
    const paperX = (width - paperSize) / 2;
    const paperY = headerHeight + Math.max(0, (availableHeight - paperSize) * 0.44);

    this.paperRect = { x: paperX, y: paperY, width: paperSize, height: paperSize };
    this.render();
    this.emitUiState();
  }

  private render(): void {
    this.boardLayer?.clear();
    this.foldLayer?.clear();

    if (!this.levelLoaded) {
      this.paperImage?.setVisible(false);
      return;
    }

    this.paperImage?.setVisible(true);
    this.drawPaper(this.paperRect, this.paperImage, this.resultMode ? 0.82 : 1);
    this.drawDots(this.paperRect, this.playerDots, COLORS.ink, 1, 1);

    if (this.targetOverlayVisible || this.resultMode) {
      this.drawTargetDots(this.paperRect, this.puzzle.targetDots, this.resultMode ? 0.82 : 0.5, 1.12);
    }

    if (this.pendingFold) {
      this.drawFoldAxis(this.pendingFold);
    }
  }

  private drawPaper(rect: Rect, image: GameObjects.Image | null, alpha: number): void {
    if (!image) {
      return;
    }

    const source = image.texture.getSourceImage() as { width?: number; height?: number };
    const sourceWidth = source.width ?? image.width;
    const sourceHeight = source.height ?? image.height;
    const cropInset = Math.max(2, Math.floor(Math.min(sourceWidth, sourceHeight) * 0.018));

    image
      .setCrop(cropInset, cropInset, sourceWidth - cropInset * 2, sourceHeight - cropInset * 2)
      .setPosition(rect.x + rect.width / 2, rect.y + rect.height / 2)
      .setDisplaySize(rect.width, rect.height)
      .setAlpha(0.98 * alpha);
  }

  private drawDots(rect: Rect, dots: Vec2[], color: number, alpha: number, scale = 1): void {
    const graphics = this.boardLayer;
    if (!graphics) {
      return;
    }

    const radius = Math.max(5, Math.min(10, rect.width * 0.014)) * scale;
    dots.forEach((dot) => {
      const point = this.paperToScreen(dot, rect);
      graphics.fillStyle(color, alpha);
      graphics.fillCircle(point.x, point.y, radius);
    });
  }

  private drawTargetDots(rect: Rect, dots: Vec2[], alpha: number, scale = 1): void {
    const graphics = this.boardLayer;
    if (!graphics) {
      return;
    }

    const radius = Math.max(6, Math.min(12, rect.width * 0.017)) * scale;
    dots.forEach((dot) => {
      const point = this.paperToScreen(dot, rect);
      graphics.fillStyle(COLORS.red, alpha);
      graphics.fillCircle(point.x, point.y, radius);
    });
  }

  private drawFoldAxis(line: FoldLine): void {
    const graphics = this.boardLayer;
    if (!graphics) {
      return;
    }

    this.drawCreaseLine(graphics, line, 1);
  }

  private drawCreaseLine(graphics: GameObjects.Graphics, line: FoldLine, intensity: number): void {
    const paperToLineOffset = (pixels: number) => pixels / this.paperRect.width;
    const drawOffsetLine = (pixelOffset: number, width: number, color: number, alpha: number) => {
      const paperOffset = paperToLineOffset(pixelOffset);
      const shiftedLine = {
        a: {
          x: line.a.x + line.normal.x * paperOffset,
          y: line.a.y + line.normal.y * paperOffset,
        },
        b: {
          x: line.b.x + line.normal.x * paperOffset,
          y: line.b.y + line.normal.y * paperOffset,
        },
        normal: line.normal,
      };
      const endpoints = this.lineBoardIntersections(shiftedLine);
      const first = endpoints[0];
      const second = endpoints[1];
      if (!first || !second) {
        return;
      }

      const a = this.paperToScreen(first, this.paperRect);
      const b = this.paperToScreen(second, this.paperRect);
      graphics.lineStyle(width, color, alpha * intensity);
      graphics.lineBetween(a.x, a.y, b.x, b.y);
    };

    const radius = 30;
    for (let offset = -radius; offset <= radius; offset += 2) {
      const distance = Math.abs(offset);
      const falloff = 1 - distance / radius;
      const width = 1.2 + falloff * 4.8;
      const alpha = 0.018 + falloff * falloff * 0.13;
      const color = distance < 7 ? COLORS.creaseDark : COLORS.creaseSoft;
      drawOffsetLine(offset, width, color, alpha);
    }

    drawOffsetLine(-10, 2.4, COLORS.creaseLight, 0.08);
    drawOffsetLine(10, 2.4, COLORS.creaseLight, 0.08);
    drawOffsetLine(0, 2.2, COLORS.creaseDark, 0.36);
    drawOffsetLine(0, 1, 0x393a35, 0.26);
  }

  private drawFoldEdge(line: FoldLine): void {
    const graphics = this.foldLayer;
    if (!graphics) {
      return;
    }

    const endpoints = this.lineBoardIntersections(line);
    const first = endpoints[0];
    const second = endpoints[1];
    if (!first || !second) {
      return;
    }

    const a = this.paperToScreen(first, this.paperRect);
    const b = this.paperToScreen(second, this.paperRect);
    graphics.lineStyle(8, COLORS.creaseLight, 0.12);
    graphics.lineBetween(a.x, a.y, b.x, b.y);
    graphics.lineStyle(2, COLORS.creaseDark, 0.3);
    graphics.lineBetween(a.x, a.y, b.x, b.y);
  }

  private showConfirmPanel(): void {
    if (!this.pendingFold) {
      return;
    }

    this.confirmVisible = true;
    this.setHint('Confirm this axis to fold. Target marks stay visible for comparison.');
  }

  private cancelPendingFold(): void {
    this.confirmVisible = false;
    this.pendingFold = null;
    this.previewDots = [];
    this.hideTargetOverlay('drag');
    this.setHint('Try another drag. Any dot can mirror across either side of the axis.');
    this.render();
    this.emitUiState();
  }

  private confirmFold(): void {
    if (!this.pendingFold || this.previewDots.length === 0 || this.animating) {
      return;
    }

    this.confirmVisible = false;
    this.hideTargetOverlay();
    this.animating = true;
    this.emitUiState();
    const line = this.pendingFold;
    const createdDots = [...this.previewDots];
    this.foldHistory.push([...this.playerDots]);
    this.redoHistory = [];

    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: FOLD_TRAVEL_MS,
      ease: 'Sine.easeInOut',
      hold: FOLD_HOLD_MS,
      yoyo: true,
      onUpdate: (tween) => {
        const value = tween.getValue();
        this.drawFoldAnimation(line, typeof value === 'number' ? value : 0);
      },
      onComplete: () => {
        this.foldLayer?.clear();
        this.playerDots = this.mergeDots([...this.playerDots, ...createdDots]);
        this.foldsUsed += 1;
        this.pendingFold = null;
        this.previewDots = [];
        this.animating = false;

        if (this.foldsUsed >= this.puzzle.foldLimit) {
          this.finishPuzzle();
          return;
        }

        this.setHint('Good fold. Hold Target to compare before the next fold.');
        this.flashTargetOverlay();
        this.render();
        this.emitUiState();
      },
    });
  }

  private undoFold(): void {
    if (!this.levelLoaded || this.resultMode || this.finalReviewing || this.animating || this.confirmVisible) {
      return;
    }

    const previousDots = this.foldHistory.pop();
    if (!previousDots) {
      return;
    }

    this.redoHistory.push([...this.playerDots]);
    this.playerDots = previousDots;
    this.foldsUsed = Math.max(0, this.foldsUsed - 1);
    this.pendingFold = null;
    this.previewDots = [];
    this.hideTargetOverlay();
    this.setHint('Fold undone. Redo it, or draw a new fold.');
    this.render();
  }

  private redoFold(): void {
    if (!this.levelLoaded || this.resultMode || this.finalReviewing || this.animating || this.confirmVisible) {
      return;
    }

    const nextDots = this.redoHistory.pop();
    if (!nextDots) {
      return;
    }

    this.foldHistory.push([...this.playerDots]);
    this.playerDots = nextDots;
    this.foldsUsed = Math.min(this.puzzle.foldLimit, this.foldsUsed + 1);
    this.pendingFold = null;
    this.previewDots = [];
    this.hideTargetOverlay();
    this.setHint('Fold restored. Hold Target to compare the marks.');
    this.flashTargetOverlay();
    this.render();
  }

  private drawFoldAnimation(line: FoldLine, progress: number): void {
    const graphics = this.foldLayer;
    if (!graphics) {
      return;
    }

    this.boardLayer?.clear();
    graphics.clear();
    this.paperImage?.setVisible(false);

    const polygon = this.foldSidePolygon(line);
    const stationaryPolygon = this.paperSidePolygon(line, false);
    if (polygon.length < 3 || stationaryPolygon.length < 3) {
      this.paperImage?.setVisible(true);
      this.drawPaper(this.paperRect, this.paperImage, this.resultMode ? 0.82 : 1);
      return;
    }

    this.drawStationaryPaper(stationaryPolygon);

    const baseDots = this.playerDots.filter((dot) => this.signedDistance(dot, line) < 0);
    const flapDots = this.playerDots.filter((dot) => this.signedDistance(dot, line) >= 0);
    this.drawDots(this.paperRect, baseDots, COLORS.ink, 1, 1);

    const lift = Math.sin(progress * Math.PI);
    const turned = polygon.map((point) => this.rotatePointAcrossLine(point, line, progress));

    this.drawFoldShadow(turned, lift);
    this.drawFoldFlap(turned);
    this.drawFoldedDots(flapDots, line, progress);
    this.drawCreaseLine(graphics, line, 0.42 + lift * 0.28);
    this.drawFoldEdge(line);
  }

  private drawFoldShadow(polygon: Vec2[], lift: number): void {
    const graphics = this.foldLayer;
    if (!graphics || lift <= 0.02) {
      return;
    }

    const shadowOffset = 0.018 * lift;
    const shadowPolygon = polygon.map((point) => ({
      x: point.x + shadowOffset * 0.65,
      y: point.y + shadowOffset,
    }));

    graphics.fillStyle(0x31251b, 0.13 * lift);
    this.drawPaperPolygon(graphics, shadowPolygon);
  }

  private drawStationaryPaper(polygon: Vec2[]): void {
    const graphics = this.boardLayer;
    if (!graphics) {
      return;
    }

    graphics.fillStyle(COLORS.paper, 1);
    this.drawPaperPolygon(graphics, polygon);

    graphics.lineStyle(1.4, 0x8d8377, 0.2);
    this.strokePaperPolygon(graphics, polygon);
  }

  private drawFoldFlap(polygon: Vec2[]): void {
    const graphics = this.foldLayer;
    if (!graphics) {
      return;
    }

    graphics.fillStyle(COLORS.paper, 1);
    this.drawPaperPolygon(graphics, polygon);

    graphics.lineStyle(1.4, 0x7b6b58, 0.22);
    this.strokePaperPolygon(graphics, polygon);
  }

  private strokePaperPolygon(graphics: GameObjects.Graphics, polygon: Vec2[]): void {
    graphics.beginPath();
    polygon.forEach((point, index) => {
      const screen = this.paperToScreen(point, this.paperRect);
      if (index === 0) {
        graphics.moveTo(screen.x, screen.y);
        return;
      }
      graphics.lineTo(screen.x, screen.y);
    });
    graphics.closePath();
    graphics.strokePath();
  }

  private drawPaperPolygon(graphics: GameObjects.Graphics, polygon: Vec2[]): void {
    graphics.beginPath();
    polygon.forEach((point, index) => {
      const screen = this.paperToScreen(point, this.paperRect);
      if (index === 0) {
        graphics.moveTo(screen.x, screen.y);
        return;
      }
      graphics.lineTo(screen.x, screen.y);
    });
    graphics.closePath();
    graphics.fillPath();
  }

  private drawFoldedDots(dots: Vec2[], line: FoldLine, progress: number): void {
    const graphics = this.foldLayer;
    if (!graphics) {
      return;
    }

    const radius = Math.max(5, Math.min(10, this.paperRect.width * 0.014));
    dots.forEach((dot) => {
      const folded = this.rotatePointAcrossLine(dot, line, progress);
      const screen = this.paperToScreen(folded, this.paperRect);
      graphics.fillStyle(COLORS.ink, 1);
      graphics.fillCircle(screen.x, screen.y, radius);
    });
  }

  private finishPuzzle(): void {
    this.pendingFold = null;
    this.previewDots = [];
    this.confirmVisible = false;
    this.showTargetOverlay('result');
    const score = this.scorePuzzle();
    this.scoreResult = score;
    this.resultMessage = `Mark ${score.score}% | ${score.matched}/${this.puzzle.targetDots.length} matched | ${score.extra} extra`;
    this.submittingScore = true;
    this.finalReviewing = true;
    this.setHint('Final fold complete. Compare your paper with the target marks.');
    this.render();
    this.emitUiState();
    void this.submitScore(score);

    this.time.delayedCall(FINAL_REVIEW_MS, () => {
      if (!this.finalReviewing) {
        return;
      }

      this.finalReviewing = false;
      this.resultMode = true;
      this.setHint(this.submittingScore ? 'Submitting score...' : 'Target overlay stays on for scoring.');
      this.render();
      this.emitUiState();
    });
  }

  private showIntroOverlay(): void {
    if (this.hasShownIntroOverlay) {
      return;
    }

    this.hasShownIntroOverlay = true;
    this.showTargetOverlay('auto', 1500);
    this.setHint('Match the red marks. Drag across the paper to choose a fold.');
  }

  private flashTargetOverlay(): void {
    this.showTargetOverlay('auto', 900);
  }

  private showTargetOverlay(mode: TargetOverlayMode, durationMs?: number): void {
    this.overlayTimer?.remove(false);
    this.targetOverlayVisible = true;
    this.targetOverlayMode = mode;
    this.render();
    this.emitUiState();

    if (durationMs && mode !== 'result') {
      this.overlayTimer = this.time.delayedCall(durationMs, () => {
        if (this.targetOverlayMode === mode) {
          this.hideTargetOverlay(mode);
        }
      });
    }
  }

  private hideTargetOverlay(mode?: TargetOverlayMode): void {
    if ((this.resultMode || this.finalReviewing) && this.targetOverlayMode === 'result') {
      return;
    }

    if (mode && this.targetOverlayMode !== mode) {
      return;
    }

    this.overlayTimer?.remove(false);
    this.overlayTimer = null;
    this.targetOverlayVisible = false;
    this.render();
    this.emitUiState();
  }

  private setHint(message: string): void {
    this.hintMessage = message;
    this.emitUiState();
  }

  private scorePuzzle(): ScoreResult {
    const usedPlayers = new Set<number>();
    let matched = 0;

    this.puzzle.targetDots.forEach((target) => {
      let bestIndex = -1;
      let bestDistance = Number.POSITIVE_INFINITY;

      this.playerDots.forEach((dot, index) => {
        if (usedPlayers.has(index)) {
          return;
        }

        const distance = this.distance(dot, target);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      });

      if (bestIndex >= 0 && bestDistance <= TARGET_TOLERANCE) {
        usedPlayers.add(bestIndex);
        matched += 1;
      }
    });

    const extra = Math.max(0, this.playerDots.length - usedPlayers.size);
    const coverage = matched / this.puzzle.targetDots.length;
    const extraPenalty = Math.min(0.35, extra * 0.045);
    const score = Math.max(0, Math.round((coverage - extraPenalty) * 100));
    return { score, matched, extra };
  }

  private async loadServerLevel(): Promise<void> {
    try {
      const response = await fetch('/api/level');
      if (!response.ok) {
        return;
      }

      const level = (await response.json()) as LevelResponse;
      this.applyLevelMeta(level);
      this.resetWithPuzzle(level);
      this.setHint(level.levelSource === 'moderator' ? 'Moderator level loaded. Hold Target to inspect the goal.' : 'Daily level loaded. Hold Target to inspect the goal.');
      this.refreshLayout();
      this.showIntroOverlay();
    } catch (error) {
      console.error('Failed to load level seed:', error);
      this.setHint('Could not load today\'s challenge. Try again in a moment.');
    }
  }

  private applyLevelMeta(level: LevelResponse): void {
    this.puzzleId = level.puzzleId;
    this.levelTitle = `${level.dateLabel} Daily Challenge`;
    this.emitUiState();
  }

  private async submitScore(score: ScoreResult): Promise<void> {
    if (this.scoreSubmitted) {
      return;
    }

    this.scoreSubmitted = true;
    try {
      const response = await fetch('/api/score', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          puzzleId: this.puzzleId,
          seed: this.puzzle.seed,
          score: score.score,
          folds: this.foldsUsed,
          extra: score.extra,
          matched: score.matched,
          targetCount: this.puzzle.targetDots.length,
        }),
      });

      if (!response.ok) {
        this.submittingScore = false;
        this.setHint('Score calculated locally. Leaderboard unavailable.');
        return;
      }

      const data = (await response.json()) as ScoreSubmitResponse;
      this.leaderboard = data.leaderboard;
      this.submittingScore = false;
      this.setHint('Target overlay stays on for scoring.');
      this.emitUiState();
    } catch (error) {
      console.error('Failed to submit score:', error);
      this.submittingScore = false;
      this.setHint('Score calculated locally. Leaderboard unavailable.');
    }
  }

  private resetWithPuzzle(puzzle: Puzzle): void {
    this.puzzle = puzzle;
    this.playerDots = [this.puzzle.source];
    this.foldHistory = [];
    this.redoHistory = [];
    this.foldsUsed = 0;
    this.remainingSeconds = FOLD_SECONDS;
    this.resultMode = false;
    this.finalReviewing = false;
    this.animating = false;
    this.pendingFold = null;
    this.previewDots = [];
    this.targetOverlayVisible = false;
    this.targetOverlayMode = 'auto';
    this.hasShownIntroOverlay = false;
    this.scoreSubmitted = false;
    this.leaderboard = [];
    this.resultMessage = null;
    this.scoreResult = null;
    this.confirmVisible = false;
    this.submittingScore = false;
    this.levelLoaded = true;
    this.hintMessage = 'Match the red marks. Drag across the paper to choose a fold.';
  }

  private emitUiState(): void {
    window.dispatchEvent(new CustomEvent<OrigamiUiState>(UI_EVENT, { detail: this.buildUiState() }));
  }

  private buildUiState(): OrigamiUiState {
    const minutes = Math.floor(this.remainingSeconds / 60);
    const seconds = String(this.remainingSeconds % 60).padStart(2, '0');

    return {
      active: true,
      title: this.levelTitle,
      timer: `${minutes}:${seconds}`,
      foldsLeft: Math.max(0, this.puzzle.foldLimit - this.foldsUsed),
      foldLimit: this.puzzle.foldLimit,
      hint: this.hintMessage,
      targetDots: this.puzzle.targetDots,
      confirmVisible: this.confirmVisible,
      canUndo: this.foldHistory.length > 0 && !this.animating && !this.confirmVisible && !this.finalReviewing,
      canRedo: this.redoHistory.length > 0 && !this.animating && !this.confirmVisible && !this.finalReviewing,
      resultMode: this.resultMode,
      result: this.resultMessage,
      score: this.scoreResult,
      leaderboard: this.leaderboard,
      submittingScore: this.submittingScore,
    };
  }

  private buildInactiveUiState(): OrigamiUiState {
    return {
      active: false,
      title: '',
      timer: '0:00',
      foldsLeft: 0,
      foldLimit: 0,
      hint: '',
      targetDots: [],
      confirmVisible: false,
      canUndo: false,
      canRedo: false,
      resultMode: false,
      result: null,
      score: null,
      leaderboard: [],
      submittingScore: false,
    };
  }

  private createFoldLine(a: Vec2, b: Vec2): FoldLine | null {
    if (this.distance(a, b) < 0.05) {
      return null;
    }

    return { a, b, normal: this.normalForLine(a, b) };
  }

  private createdDotsForFold(line: FoldLine, dots: Vec2[]): Vec2[] {
    const created: Vec2[] = [];

    dots.forEach((dot) => {
      const signed = this.signedDistance(dot, line);
      if (Math.abs(signed) <= 0.004) {
        return;
      }

      const reflected = {
        x: dot.x - 2 * signed * line.normal.x,
        y: dot.y - 2 * signed * line.normal.y,
      };

      if (this.isPaperPoint(reflected) && !this.hasNearDot([...dots, ...created], reflected, 0.018)) {
        created.push(reflected);
      }
    });

    return created;
  }

  private rotatePointAcrossLine(point: Vec2, line: FoldLine, progress: number): Vec2 {
    const dir = this.normalized({ x: line.b.x - line.a.x, y: line.b.y - line.a.y });
    const vx = point.x - line.a.x;
    const vy = point.y - line.a.y;
    const along = vx * dir.x + vy * dir.y;
    const signed = this.signedDistance(point, line);
    const foldedDistance = signed * Math.cos(progress * Math.PI);
    return {
      x: line.a.x + dir.x * along + line.normal.x * foldedDistance,
      y: line.a.y + dir.y * along + line.normal.y * foldedDistance,
    };
  }

  private foldSidePolygon(line: FoldLine): Vec2[] {
    return this.paperSidePolygon(line, true);
  }

  private paperSidePolygon(line: FoldLine, keepPositive: boolean): Vec2[] {
    const rect: Vec2[] = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    const output: Vec2[] = [];

    rect.forEach((current, index) => {
      const previous = rect[(index + rect.length - 1) % rect.length];
      if (!previous) {
        return;
      }
      const currentInside = keepPositive ? this.signedDistance(current, line) >= 0 : this.signedDistance(current, line) <= 0;
      const previousInside = keepPositive ? this.signedDistance(previous, line) >= 0 : this.signedDistance(previous, line) <= 0;

      if (currentInside !== previousInside) {
        const intersection = this.segmentLineIntersection(previous, current, line);
        if (intersection) {
          output.push(intersection);
        }
      }

      if (currentInside) {
        output.push(current);
      }
    });

    return output;
  }

  private lineBoardIntersections(line: FoldLine): Vec2[] {
    const edges: Array<[Vec2, Vec2]> = [
      [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      [{ x: 1, y: 0 }, { x: 1, y: 1 }],
      [{ x: 1, y: 1 }, { x: 0, y: 1 }],
      [{ x: 0, y: 1 }, { x: 0, y: 0 }],
    ];
    const points: Vec2[] = [];

    edges.forEach(([a, b]) => {
      const point = this.segmentLineIntersection(a, b, line);
      if (point && !this.hasNearDot(points, point, 0.001)) {
        points.push(point);
      }
    });

    return points;
  }

  private segmentLineIntersection(a: Vec2, b: Vec2, line: FoldLine): Vec2 | null {
    const da = this.signedDistance(a, line);
    const db = this.signedDistance(b, line);
    const denom = da - db;

    if (Math.abs(denom) < 0.00001) {
      return null;
    }

    const t = da / denom;
    if (t < -0.0001 || t > 1.0001) {
      return null;
    }

    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    };
  }

  private signedDistance(point: Vec2, line: FoldLine): number {
    return (point.x - line.a.x) * line.normal.x + (point.y - line.a.y) * line.normal.y;
  }

  private normalForLine(a: Vec2, b: Vec2): Vec2 {
    const dir = this.normalized({ x: b.x - a.x, y: b.y - a.y });
    return { x: -dir.y, y: dir.x };
  }

  private normalized(vector: Vec2): Vec2 {
    const length = Math.max(0.00001, Math.hypot(vector.x, vector.y));
    return { x: vector.x / length, y: vector.y / length };
  }

  private mergeDots(dots: Vec2[]): Vec2[] {
    const merged: Vec2[] = [];
    dots.forEach((dot) => {
      if (!this.hasNearDot(merged, dot, 0.016)) {
        merged.push(dot);
      }
    });
    return merged;
  }

  private hasNearDot(dots: Vec2[], dot: Vec2, tolerance: number): boolean {
    return dots.some((other) => this.distance(other, dot) <= tolerance);
  }

  private distance(a: Vec2, b: Vec2): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private isPaperPoint(point: Vec2): boolean {
    return point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
  }

  private clampToPaper(point: Vec2): Vec2 {
    return {
      x: Math.max(0, Math.min(1, point.x)),
      y: Math.max(0, Math.min(1, point.y)),
    };
  }

  private isInsidePaper(x: number, y: number): boolean {
    return x >= this.paperRect.x && x <= this.paperRect.x + this.paperRect.width && y >= this.paperRect.y && y <= this.paperRect.y + this.paperRect.height;
  }

  private paperToScreen(point: Vec2, rect: Rect): Vec2 {
    return {
      x: rect.x + point.x * rect.width,
      y: rect.y + point.y * rect.height,
    };
  }

  private screenToPaper(point: Vec2, rect: Rect): Vec2 {
    return {
      x: (point.x - rect.x) / rect.width,
      y: (point.y - rect.y) / rect.height,
    };
  }

  private coverImage(image: GameObjects.Image, width: number, height: number): void {
    image.setPosition(width / 2, height / 2);
    if (!image.width || !image.height) {
      return;
    }
    image.setScale(Math.max(width / image.width, height / image.height));
  }

}
