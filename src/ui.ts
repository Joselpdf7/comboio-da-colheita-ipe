import Phaser from 'phaser';
import { COLOR, FONT } from './layout';

export function playSfx(scene: Phaser.Scene, key: string, volume = 0.7): void {
  if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume });
}

/** Rounded button drawn in code (no UI sprites needed). */
export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  fill: number,
  textColor: string,
  onClick: () => void,
): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, 18);
  g.fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
  g.lineStyle(3, 0xffffff, 0.25).strokeRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 15);
  const t = scene.add
    .text(0, 0, label, { fontFamily: FONT, fontSize: `${Math.round(h * 0.42)}px`, color: textColor })
    .setOrigin(0.5);
  const c = scene.add.container(x, y, [g, t]);
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => scene.tweens.add({ targets: c, scale: 0.94, duration: 60, yoyo: true }));
  c.on('pointerup', () => {
    playSfx(scene, 'clique', 0.6);
    onClick();
  });
  return c;
}

/** Farm-gate style wooden sign with nails, used for the title and panels. */
export function plank(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(0x000000, 0.4).fillRoundedRect(-w / 2 + 6, -h / 2 + 10, w, h, 14);
  g.fillStyle(COLOR.woodDark, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
  g.fillStyle(COLOR.wood, 1).fillRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 10);
  // wood grain
  g.lineStyle(2, COLOR.woodDark, 0.35);
  for (let i = 1; i < 4; i++) {
    const yy = -h / 2 + (h * i) / 4;
    g.lineBetween(-w / 2 + 14, yy, w / 2 - 14, yy + (i % 2 ? 3 : -3));
  }
  g.fillStyle(0x2b2726, 1);
  for (const [nx, ny] of [
    [-w / 2 + 20, -h / 2 + 20],
    [w / 2 - 20, -h / 2 + 20],
    [-w / 2 + 20, h / 2 - 20],
    [w / 2 - 20, h / 2 - 20],
  ]) {
    g.fillCircle(nx, ny, 5);
  }
  return g;
}

export function title(scene: Phaser.Scene, x: number, y: number, text: string, size: number): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color: COLOR.creamText,
      align: 'center',
      stroke: '#2a120c',
      strokeThickness: Math.max(4, size / 8),
    })
    .setOrigin(0.5)
    .setShadow(0, 4, '#000000', 6, true, true);
}

/** Mirrors a texture into a 2x2 canvas so it repeats without visible seams. */
export function makeSeamless(scene: Phaser.Scene, src: string, dst: string): void {
  if (scene.textures.exists(dst) || !scene.textures.exists(src)) return;
  const img = scene.textures.get(src).getSourceImage() as HTMLImageElement;
  const w = img.width;
  const h = img.height;
  const tex = scene.textures.createCanvas(dst, w * 2, h * 2);
  if (!tex) return;
  const ctx = tex.getContext();
  const draw = (sx: number, sy: number, tx: number, ty: number): void => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(sx, sy);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  };
  draw(1, 1, 0, 0);
  draw(-1, 1, w * 2, 0);
  draw(1, -1, 0, h * 2);
  draw(-1, -1, w * 2, h * 2);
  tex.refresh();
}
