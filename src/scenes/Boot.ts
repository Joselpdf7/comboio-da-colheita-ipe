import Phaser from 'phaser';
import { COLOR, FONT, H, W } from '../layout';
import { makeSeamless } from '../ui';

const SPRITES = [
  'colheitadeira',
  'colheitadeira_poeira',
  'caminhao',
  'silo',
  'nuvem',
  'grao',
  'cupinzeiro_0',
  'cupinzeiro_1',
  'cupinzeiro_2',
  'pedra_0',
  'pedra_1',
  'pedra_2',
  'arvore_0',
  'arvore_1',
  'arvore_2',
];
const SFX = ['grao', 'buzina', 'combo', 'silo', 'trovao', 'batida', 'clique'];

export class Boot extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const bar = this.add.graphics();
    const label = this.add
      .text(W / 2, H / 2 - 50, 'Preparando a safra…', { fontFamily: FONT, fontSize: '34px', color: COLOR.creamText })
      .setOrigin(0.5);
    this.load.on('progress', (p: number) => {
      bar.clear();
      bar.fillStyle(0x000000, 0.4).fillRoundedRect(W / 2 - 200, H / 2, 400, 22, 11);
      bar.fillStyle(COLOR.ipe, 1).fillRoundedRect(W / 2 - 200, H / 2, 400 * p, 22, 11);
    });
    this.load.on('complete', () => label.destroy());

    this.load.setPath('assets/');
    for (const k of SPRITES) this.load.image(k, `sprites/${k}.png`);
    this.load.image('mestre', 'sprites/mestre.jpg');
    this.load.image('soja', 'tiles/soja.png');
    this.load.image('palhada', 'tiles/palhada.jpg');
    this.load.image('molhado', 'tiles/molhado.jpg');
    this.load.image('estrada', 'tiles/estrada.jpg');
    for (const k of SFX) this.load.audio(k, `audio/${k}.mp3`);
  }

  create(): void {
    for (const k of ['soja', 'palhada', 'molhado', 'estrada']) makeSeamless(this, k, `${k}_tile`);

    // Thin streak for rain particles.
    const g = this.make.graphics({}, false);
    g.fillStyle(0xdbe7f5, 1).fillRect(0, 0, 3, 22);
    g.generateTexture('gota', 3, 22);
    // Soft dust puff.
    g.clear();
    for (let r = 16; r > 0; r -= 2) g.fillStyle(0xe9c99a, 0.08).fillCircle(16, 16, r);
    g.generateTexture('poeira', 32, 32);
    g.destroy();

    this.scene.start('Menu');
  }
}
