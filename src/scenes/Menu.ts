import Phaser from 'phaser';
import { COLOR, FONT, H, W } from '../layout';
import { dailySeed } from '../logic';
import { Music } from '../music';
import { getBest, getMuted, setMuted } from '../storage';
import { button, plank, title } from '../ui';

export class Menu extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    // Approved master image as backdrop, slowly drifting for life.
    const bg = this.add.image(W / 2, H / 2, 'mestre');
    bg.setScale(Math.max(W / bg.width, H / bg.height) * 1.08);
    this.tweens.add({ targets: bg, y: H / 2 - 30, duration: 9000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.55, 0.55, 0.15, 0.15).fillRect(0, 0, W, H * 0.45);
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.1, 0.1, 0.75, 0.75).fillRect(0, H * 0.55, W, H * 0.45);

    plank(this, W / 2, 230, 600, 230);
    title(this, W / 2, 195, 'COMBOIO', 78);
    title(this, W / 2, 275, 'DA COLHEITA', 54).setColor(COLOR.gold);

    const machine = this.add.image(W / 2, 520, 'colheitadeira_poeira').setDisplaySize(190, 190);
    this.tweens.add({ targets: machine, y: 505, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    const today = new Date();
    const seed = dailySeed(today);
    const best = getBest(null);
    this.add
      .text(W / 2, 700, best > 0 ? `Recorde: ${best.toLocaleString('pt-BR')} sacas` : 'Colha a soja, encha o comboio\ne entregue no silo antes da chuva.', {
        fontFamily: FONT,
        fontSize: '28px',
        color: COLOR.creamText,
        align: 'center',
        lineSpacing: 6,
      })
      .setOrigin(0.5)
      .setShadow(0, 2, '#000', 4, true, true);

    const go = (daily: number | null): void => {
      this.scene.start('Play', { daily });
    };
    button(this, W / 2, 830, 460, 104, 'Colher', COLOR.ipe, COLOR.creamText, () => go(null));
    const dd = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}`;
    button(this, W / 2, 960, 460, 92, `Talhão do Dia · ${dd}`, COLOR.cream, '#4a2a16', () => go(seed));

    this.add
      .text(W / 2, 1100, 'Deslize o dedo (ou use as setas) para virar.\nComboio longo vale mais: até 3x as sacas.', {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#e8dcc4',
        align: 'center',
        lineSpacing: 6,
      })
      .setOrigin(0.5)
      .setAlpha(0.9);

    // Mute toggle.
    const mute = this.add
      .text(W - 30, 40, getMuted() ? 'Som: não' : 'Som: sim', { fontFamily: FONT, fontSize: '24px', color: COLOR.creamText })
      .setOrigin(1, 0.5)
      .setInteractive({ useHandCursor: true });
    mute.on('pointerup', () => {
      const m = !getMuted();
      setMuted(m);
      this.sound.mute = m;
      mute.setText(m ? 'Som: não' : 'Som: sim');
    });

    this.add
      .text(W / 2, H - 40, 'Ipê é uma marca fictícia.', { fontFamily: FONT, fontSize: '18px', color: '#bfae92' })
      .setOrigin(0.5);

    // Music needs a user gesture on mobile; Phaser unlocks audio on the first tap.
    Music.preload(this, () => new Music(this).start());
  }
}
