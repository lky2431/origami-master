import { Scene, GameObjects } from 'phaser';

export class MainMenu extends Scene {
  background: GameObjects.Image | null = null;
  hero: GameObjects.Image | null = null;
  sunDisc: GameObjects.Arc | null = null;
  actionStripe: GameObjects.Rectangle | null = null;
  decoratorLeft: GameObjects.Image | null = null;
  decoratorRight: GameObjects.Image | null = null;
  title: GameObjects.Text | null = null;
  startButton: GameObjects.Image | null = null;
  startText: GameObjects.Text | null = null;

  constructor() {
    super('MainMenu');
  }

  private readonly handleResize = (): void => {
    this.refreshLayout();
  };

  init(): void {
    this.background = null;
    this.hero = null;
    this.sunDisc = null;
    this.actionStripe = null;
    this.decoratorLeft = null;
    this.decoratorRight = null;
    this.title = null;
    this.startButton = null;
    this.startText = null;
  }

  create(): void {
    this.refreshLayout();
    this.scale.on('resize', this.handleResize);
    this.events.once('shutdown', () => this.scale.off('resize', this.handleResize));
  }

  private refreshLayout(): void {
    const { width, height } = this.scale;
    this.cameras.resize(width, height);

    if (!this.background) {
      this.background = this.add.image(0, 0, 'background').setOrigin(0.5);
    }
    this.coverImage(this.background, width, height);

    const compact = width < 760 || height < 700;
    const scaleFactor = Math.min(Math.min(width / 1180, height / 820), 1);
    const titleX = compact ? width * 0.07 : width * 0.08;
    const heroX = compact ? width * 0.72 : width * 0.69;

    if (!this.sunDisc) {
      this.sunDisc = this.add.circle(0, 0, 112, 0xbe241e, 0.9);
    }
    const sunRadius = Math.max(68, Math.min(136, width * 0.13));
    this.sunDisc
      .setPosition(compact ? width * 0.72 : width * 0.61, compact ? height * 0.3 : height * 0.26)
      .setRadius(sunRadius)
      .setAlpha(0.9);

    if (!this.actionStripe) {
      this.actionStripe = this.add.rectangle(0, 0, 780, 78, 0x247484, 0.18).setRotation(-0.13);
    }
    this.actionStripe
      .setPosition(width * 0.64, compact ? height * 0.5 : height * 0.48)
      .setSize(Math.max(420, width * 0.72), Math.max(52, height * 0.08))
      .setAlpha(compact ? 0.14 : 0.18);

    if (!this.decoratorLeft) {
      this.decoratorLeft = this.add.image(0, 0, 'decorator').setAlpha(0.22);
    }
    this.decoratorLeft.setPosition(width * 0.04, height * 0.58).setScale(0.5 * scaleFactor);

    if (!this.decoratorRight) {
      this.decoratorRight = this.add.image(0, 0, 'decorator').setAlpha(0.16).setFlipX(true);
    }
    this.decoratorRight.setPosition(width * 0.98, height * 0.22).setScale(0.34 * scaleFactor);

    if (!this.hero) {
      this.hero = this.add.image(0, 0, 'hero').setOrigin(0.5, 1);
    }

    const heroTopMargin = Math.max(20, Math.min(36, height * 0.025));
    const heroBottomOverscan = Math.max(12, Math.min(36, height * 0.03));
    const heroScaleByHeight = (height + heroBottomOverscan - heroTopMargin) / this.hero.height;
    const portrait = height > width;
    const heroWidthBasis = portrait ? 600 : compact ? 760 : 1180;
    const heroScaleByWidth = width / heroWidthBasis;
    const heroScale = Math.min(heroScaleByHeight, heroScaleByWidth);
    const heroY = heroTopMargin + this.hero.height * heroScale;

    this.hero.setPosition(heroX, heroY);
    this.hero.setScale(Math.max(0.28, heroScale));

    if (!this.title) {
      this.title = this.add
        .text(0, 0, 'ORIGAMI\nMASTER', {
          fontFamily: 'HawkeyeFront, Hawkeye, KaoriGelBold, serif',
          fontSize: '92px',
          color: '#15100c',
          stroke: '#fff7e3',
          strokeThickness: 8,
          align: 'left',
          lineSpacing: -18,
        })
        .setOrigin(0, 0.5);
    }
    const titleScale = compact ? Math.max(0.42, scaleFactor * 0.62) : scaleFactor;
    this.title.setPosition(titleX, compact ? height * 0.18 : height * 0.25).setScale(titleScale);

    if (!this.startButton) {
      this.startButton = this.add
        .image(0, 0, 'button')
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => this.startButton?.setTint(0xfff1c1))
        .on('pointerout', () => this.startButton?.clearTint())
        .on('pointerdown', () => this.scene.start('Game'));
    }
    const buttonWidth = Math.min(210, Math.max(164, width * 0.25));
    const buttonHeight = Math.min(70, Math.max(54, buttonWidth * 0.34));
    const buttonY = height - Math.max(64, Math.min(112, height * 0.09));
    this.startButton
      .setPosition(width / 2, buttonY)
      .setDisplaySize(buttonWidth, buttonHeight);

    if (!this.startText) {
      this.startText = this.add
        .text(0, 0, 'START', {
          fontFamily: 'KaoriGelBold, Arial Black, sans-serif',
          fontSize: '32px',
          color: '#fff9eb',
        })
        .setOrigin(0.5);
    }
    this.startText
      .setPosition(this.startButton.x, this.startButton.y - 1 * Math.max(0.72, scaleFactor))
      .setScale(Math.max(0.72, scaleFactor));
  }

  private coverImage(image: GameObjects.Image, width: number, height: number): void {
    image.setPosition(width / 2, height / 2);
    if (!image.width || !image.height) {
      return;
    }
    image.setScale(Math.max(width / image.width, height / image.height));
  }
}
