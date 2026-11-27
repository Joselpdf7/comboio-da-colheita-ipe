import Phaser from 'phaser';
import { getMuted } from './storage';

// Two looping tracks kept in sync; we crossfade between the calm theme and the tense one.
const VOLUME = 0.5;

export class Music {
  private calm?: Phaser.Sound.BaseSound;
  private tense?: Phaser.Sound.BaseSound;
  private tenseOn = false;
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /** Loads the music after the menu is visible so the first paint stays fast. */
  static preload(scene: Phaser.Scene, onReady: () => void): void {
    if (scene.cache.audio.exists('tema') && scene.cache.audio.exists('tensao')) {
      onReady();
      return;
    }
    scene.load.setPath('assets/');
    scene.load.audio('tema', 'audio/tema.mp3');
    scene.load.audio('tensao', 'audio/tensao.mp3');
    scene.load.once('complete', onReady);
    scene.load.start();
  }

  start(): void {
    const sm = this.scene.sound;
    sm.mute = getMuted();
    if (!this.scene.cache.audio.exists('tema')) return;
    this.calm = sm.get('tema') ?? sm.add('tema', { loop: true, volume: VOLUME });
    if (!this.calm.isPlaying) this.calm.play();
    if (this.scene.cache.audio.exists('tensao')) {
      this.tense = sm.get('tensao') ?? sm.add('tensao', { loop: true, volume: 0 });
    }
  }

  setTense(on: boolean): void {
    if (on === this.tenseOn || !this.calm || !this.tense) return;
    this.tenseOn = on;
    if (on && !this.tense.isPlaying) this.tense.play({ volume: 0 });
    this.scene.tweens.add({ targets: this.calm, volume: on ? 0.12 : VOLUME, duration: 900 });
    this.scene.tweens.add({ targets: this.tense, volume: on ? VOLUME : 0, duration: 900 });
  }

  calmDown(): void {
    this.setTense(false);
  }
}
