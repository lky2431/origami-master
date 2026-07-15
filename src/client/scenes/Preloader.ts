import { Scene, GameObjects } from 'phaser';

export class Preloader extends Scene {
  private background: GameObjects.Image | null = null;
  private progressTrack: GameObjects.Rectangle | null = null;
  private progressBar: GameObjects.Rectangle | null = null;
  private progress = 0;

  constructor() {
    super('Preloader');
  }

  private readonly handleResize = (): void => {
    this.refreshLayout(this.scale.width, this.scale.height);
  };

  init() {
    const { width, height } = this.scale;

    // We loaded this image in Boot; keep its aspect ratio so the pattern does not stretch.
    this.background = this.add.image(0, 0, 'background').setOrigin(0.5).setAlpha(0.96);

    this.progressTrack = this.add
      .rectangle(0, 0, 468, 32, 0xfff4dd, 0.55)
      .setStrokeStyle(2, 0x9a2b22, 0.7);
    this.progressBar = this.add.rectangle(0, 0, 4, 28, 0xa8281f, 0.92).setOrigin(0, 0.5);

    this.refreshLayout(width, height);
    this.scale.on('resize', this.handleResize);
    this.events.once('shutdown', () => this.scale.off('resize', this.handleResize));

    //  Use the 'progress' event emitted by the LoaderPlugin to update the loading bar
    this.load.on('progress', (progress: number) => {
      this.progress = progress;
      this.refreshLayout(this.scale.width, this.scale.height);
    });
  }

  preload() {
    //  Load the assets for the game - Replace with your own assets
    this.load.setPath('../assets/images');

    this.load.image('hero', 'main_character_anime.png');
    this.load.image('button', 'ui_button_red.png');
    this.load.image('decorator', 'icon_decorator.png');
    this.load.image('paper-texture', 'paper_texture.jpg');
  }

  create() {
    //  When all the assets have loaded, it's often worth creating global objects here that the rest of the game can use.
    //  For example, you can define global animations here, so we can use them in other scenes.

    //  Move to the MainMenu. You could also swap this for a Scene Transition, such as a camera fade.
    this.scene.start('MainMenu');
  }

  private refreshLayout(width: number, height: number): void {
    this.cameras.resize(width, height);

    if (this.background) {
      this.coverImage(this.background, width, height);
    }

    const trackWidth = Math.min(468, width - 56);
    const trackHeight = 32;

    if (this.progressTrack) {
      this.progressTrack.setPosition(width / 2, height / 2).setSize(trackWidth, trackHeight);
    }

    if (this.progressBar) {
      const barWidth = 4 + (trackWidth - 8) * this.progress;
      this.progressBar.setPosition(width / 2 - trackWidth / 2 + 2, height / 2);
      this.progressBar.setSize(barWidth, trackHeight - 4);
    }
  }

  private coverImage(image: GameObjects.Image, width: number, height: number): void {
    image.setPosition(width / 2, height / 2);

    if (!image.width || !image.height) {
      return;
    }

    image.setScale(Math.max(width / image.width, height / image.height));
  }
}
