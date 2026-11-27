import Phaser from 'phaser';
import { COLOR, FONT, H, W } from '../layout';
import { shareText, type Harvest, type ObstacleKind } from '../logic';
import { getBest, submitScore } from '../storage';
import { button, plank, title } from '../ui';

interface OverData {
  game: Harvest;
  daily: number | null;
  obstacle?: ObstacleKind;
}

const OBSTACLE_NAME: Record<ObstacleKind, string> = {
  cupinzeiro: 'no cupinzeiro',
  pedra: 'na pedra',
  arvore: 'na reserva legal',
};

export class Over extends Phaser.Scene {
  constructor() {
    super('Over');
  }

  create(data: OverData): void {
    const g = data.game;
    const record = submitScore(data.daily, g.score);
    const best = getBest(data.daily);

    const headline =
      g.reason === 'rain' ? 'Fim da safra!' : g.reason === 'self' ? 'Engavetou o comboio!' : 'Safra perdida!';
    const detail =
      g.reason === 'rain'
        ? 'A chuva fechou o talhão.'
        : g.reason === 'wall'
          ? 'A colheitadeira saiu do talhão.'
          : g.reason === 'obstacle'
            ? `Bateu ${OBSTACLE_NAME[data.obstacle ?? 'pedra']}.`
            : 'A colheitadeira bateu nos caminhões.';

    this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0).setInteractive();
    plank(this, W / 2, H / 2 - 40, 620, 720);
    title(this, W / 2, H / 2 - 330, headline, 54);
    this.add
      .text(W / 2, H / 2 - 268, detail, { fontFamily: FONT, fontSize: '26px', color: '#ecd9b8' })
      .setOrigin(0.5);

    this.add
      .text(W / 2, H / 2 - 200, 'SACAS ENTREGUES', { fontFamily: FONT, fontSize: '22px', color: '#d9b98c' })
      .setOrigin(0.5);
    title(this, W / 2, H / 2 - 140, g.score.toLocaleString('pt-BR'), 88).setColor(COLOR.gold);
    this.add
      .text(
        W / 2,
        H / 2 - 60,
        `${g.deliveries} entregas · maior comboio: ${g.maxTrucks} caminhões\n${record ? 'Novo recorde!' : `Recorde: ${best.toLocaleString('pt-BR')} sacas`}`,
        { fontFamily: FONT, fontSize: '24px', color: COLOR.creamText, align: 'center', lineSpacing: 8 },
      )
      .setOrigin(0.5);

    button(this, W / 2, H / 2 + 60, 440, 96, 'Colher de novo', COLOR.ipe, COLOR.creamText, () => {
      this.scene.stop('Play');
      this.scene.start('Play', { daily: data.daily });
    });
    const shareBtn = button(this, W / 2, H / 2 + 175, 440, 86, 'Compartilhar', COLOR.cream, '#4a2a16', () => {
      void this.share(g, data.daily, shareBtn);
    });
    const menu = this.add
      .text(W / 2, H / 2 + 270, 'Menu', { fontFamily: FONT, fontSize: '28px', color: COLOR.creamText })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    menu.on('pointerup', () => {
      this.scene.stop('Play');
      this.scene.start('Menu');
    });
  }

  private async share(g: Harvest, daily: number | null, btn: Phaser.GameObjects.Container): Promise<void> {
    const label =
      daily === null
        ? 'safra livre'
        : `Talhão do Dia ${String(daily % 100).padStart(2, '0')}/${String(Math.floor(daily / 100) % 100).padStart(2, '0')}`;
    const url = location.origin + location.pathname;
    const text = shareText(g, label, url);
    const say = (msg: string): void => {
      const t = btn.getAt(1) as Phaser.GameObjects.Text;
      t.setText(msg);
      this.time.delayedCall(1800, () => t.setText('Compartilhar'));
    };
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      say('Copiado!');
    } catch {
      say('Não deu para copiar');
    }
  }
}
