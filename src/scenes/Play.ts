import Phaser from 'phaser';
import { CELL, COLOR, DIR_ANGLE, FIELD_H, FIELD_W, FONT, FX, FY, H, W, cellToPx } from '../layout';
import { Harvest, RULES, SILO_CELLS, type Dir, type GameEvent } from '../logic';
import { Music } from '../music';
import { getBest } from '../storage';
import { playSfx, title } from '../ui';

interface PlayData {
  daily: number | null;
}

type Img = Phaser.GameObjects.Image;

const COMBINE_SIZE = CELL * 1.55;
const TRUCK_SIZE = CELL * 1.45;
const SHADOW = { dx: 7, dy: 5, alpha: 0.38 };
const MAX_TRUCKS_DRAWN = 40;

export class Play extends Phaser.Scene {
  private harvest!: Harvest;
  private daily: number | null = null;
  private music!: Music;
  private started = false;

  private crop!: Phaser.GameObjects.RenderTexture;
  private eraser!: Phaser.GameObjects.Graphics;
  private wet!: Phaser.GameObjects.TileSprite;
  private wetTint!: Phaser.GameObjects.Rectangle;
  private clouds: Img[] = [];
  private rain!: Phaser.GameObjects.Particles.ParticleEmitter;
  private grains!: Phaser.GameObjects.Particles.ParticleEmitter;
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;

  private combine!: Img;
  private combineShadow!: Img;
  private trucks: Img[] = [];
  private truckShadows: Img[] = [];

  private hudScore!: Phaser.GameObjects.Text;
  private hudTrucks!: Phaser.GameObjects.Text;
  private hudBar!: Phaser.GameObjects.Graphics;

  private swipeFrom: Phaser.Math.Vector2 | null = null;
  private floating?: Phaser.GameObjects.Text;

  constructor() {
    super('Play');
  }

  init(data: PlayData): void {
    this.daily = data.daily ?? null;
    this.started = false;
    this.clouds = [];
    this.trucks = [];
    this.truckShadows = [];
  }

  create(): void {
    const seed = this.daily ?? Math.floor(Math.random() * 1e9);
    this.harvest = new Harvest(seed);

    this.buildField();
    this.buildObstacles();
    this.buildMachines();
    this.buildRain();
    this.buildHud();
    this.buildInput();

    this.music = new Music(this);
    this.music.start();
    this.countdown();
  }

  // ---------- scene building ----------

  private buildField(): void {
    this.add.tileSprite(0, 0, W, H, 'estrada_tile').setOrigin(0).setTileScale(0.45);
    // field border (terraced edge)
    const border = this.add.graphics();
    border.fillStyle(0x000000, 0.35).fillRect(FX - 6, FY - 6, FIELD_W + 12, FIELD_H + 12);

    this.add.tileSprite(FX, FY, FIELD_W, FIELD_H, 'palhada_tile').setOrigin(0).setTileScale(0.32);

    const cropSrc = this.make.tileSprite({ x: 0, y: 0, width: FIELD_W, height: FIELD_H, key: 'soja_tile' }, false);
    cropSrc.setOrigin(0).setTileScale(0.3);
    this.crop = this.add.renderTexture(FX, FY, FIELD_W, FIELD_H).setOrigin(0);
    this.crop.draw(cropSrc);
    cropSrc.destroy();

    this.eraser = this.make.graphics({}, false);
    this.eraser.fillStyle(0xffffff, 1).fillRect(0, 0, CELL, CELL);

    // Harvested start cell and the silo yard.
    this.eraseCell(this.harvest.head.x, this.harvest.head.y);
    for (const s of SILO_CELLS) this.eraseCell(s.x, s.y);

    // Silo spans its two cells, sitting on the bottom edge.
    const a = cellToPx(SILO_CELLS[0].x, SILO_CELLS[0].y);
    const b = cellToPx(SILO_CELLS[1].x, SILO_CELLS[1].y);
    this.shadowed('silo', (a.px + b.px) / 2, a.py - CELL * 0.35, CELL * 2.3);
    this.add
      .text((a.px + b.px) / 2, FY + FIELD_H + 2, 'SILO', { fontFamily: FONT, fontSize: '18px', color: COLOR.creamText })
      .setOrigin(0.5, 0)
      .setDepth(5);
  }

  private buildObstacles(): void {
    for (const o of this.harvest.obstacles) {
      const { px, py } = cellToPx(o.x, o.y);
      const size = o.kind === 'arvore' ? CELL * 1.7 : CELL * 1.15;
      const jitter = o.kind === 'arvore' ? Phaser.Math.Between(-6, 6) : 0;
      if (o.kind === 'arvore') this.eraseCell(o.x, o.y);
      this.shadowed(`${o.kind}_${o.variant}`, px + jitter, py + jitter, size, Phaser.Math.Between(0, 3) * 90);
    }
  }

  private buildMachines(): void {
    for (let i = 0; i < MAX_TRUCKS_DRAWN; i++) {
      const sh = this.add.image(0, 0, 'caminhao').setDisplaySize(TRUCK_SIZE, TRUCK_SIZE).setTintFill(0x000000);
      sh.setAlpha(SHADOW.alpha).setVisible(false).setDepth(9);
      const t = this.add.image(0, 0, 'caminhao').setDisplaySize(TRUCK_SIZE, TRUCK_SIZE).setVisible(false).setDepth(10);
      this.truckShadows.push(sh);
      this.trucks.push(t);
    }
    this.dust = this.add.particles(0, 0, 'poeira', {
      lifespan: 900,
      speed: { min: 10, max: 40 },
      scale: { start: 1.2, end: 3 },
      alpha: { start: 0.5, end: 0 },
      frequency: 60,
      emitting: false,
    });
    this.dust.setDepth(11);
    this.combineShadow = this.add
      .image(0, 0, 'colheitadeira')
      .setDisplaySize(COMBINE_SIZE, COMBINE_SIZE)
      .setTintFill(0x000000)
      .setAlpha(SHADOW.alpha)
      .setDepth(11);
    this.combine = this.add.image(0, 0, 'colheitadeira').setDisplaySize(COMBINE_SIZE, COMBINE_SIZE).setDepth(12);
    this.grains = this.add.particles(0, 0, 'grao', {
      lifespan: 450,
      speed: { min: 60, max: 160 },
      scale: { start: 0.45, end: 0.15 },
      rotate: { min: 0, max: 360 },
      emitting: false,
    });
    this.grains.setDepth(13);
    const start = Phaser.Math.DegToRad(DIR_ANGLE[this.harvest.dir]);
    this.combine.setRotation(start);
    this.combineShadow.setRotation(start);
    this.placeMachines();
  }

  private buildRain(): void {
    this.wet = this.add.tileSprite(FX, FY, FIELD_W, 0, 'molhado_tile').setOrigin(0).setTileScale(0.35).setAlpha(0.6);
    this.wet.setDepth(14);
    this.wetTint = this.add.rectangle(FX, FY, FIELD_W, 0, COLOR.rain, 0.28).setOrigin(0).setDepth(14);
    this.rain = this.add.particles(0, 0, 'gota', {
      x: { min: FX, max: FX + FIELD_W },
      y: FY - 20,
      lifespan: 500,
      speedY: { min: 900, max: 1200 },
      speedX: { min: -120, max: -80 },
      alpha: { start: 0.55, end: 0.1 },
      quantity: 2,
      frequency: 16,
      rotate: 10,
    });
    this.rain.setDepth(15);
    for (let i = 0; i < 5; i++) {
      const c = this.add
        .image(FX + (i / 4) * FIELD_W, FY - 40, 'nuvem')
        .setDisplaySize(CELL * 5.2, CELL * 5.2)
        .setAlpha(0.95)
        .setDepth(16);
      this.tweens.add({
        targets: c,
        x: c.x + Phaser.Math.Between(-30, 30),
        duration: Phaser.Math.Between(2500, 4000),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
      this.clouds.push(c);
    }
    this.updateRain(true);
  }

  private buildHud(): void {
    const g = this.add.graphics().setDepth(20);
    g.fillGradientStyle(COLOR.earthDark, COLOR.earthDark, COLOR.earth, COLOR.earth, 0.96, 0.96, 0.9, 0.9);
    g.fillRect(0, 0, W, FY - 26);
    const label = (x: number, text: string): void => {
      this.add
        .text(x, 26, text, { fontFamily: FONT, fontSize: '20px', color: '#d9b98c' })
        .setOrigin(0.5, 0)
        .setDepth(21);
    };
    const value = (x: number): Phaser.GameObjects.Text =>
      this.add
        .text(x, 54, '0', { fontFamily: FONT, fontSize: '40px', color: COLOR.creamText })
        .setOrigin(0.5, 0)
        .setDepth(21);
    label(130, 'SACAS');
    label(W / 2, this.daily === null ? 'RECORDE' : 'RECORDE DO DIA');
    label(W - 130, 'COMBOIO');
    this.hudScore = value(130);
    value(W / 2).setText(getBest(this.daily).toLocaleString('pt-BR'));
    this.hudTrucks = value(W - 130).setText('0');
    this.hudBar = this.add.graphics().setDepth(21);
    this.updateHud();
  }

  private buildInput(): void {
    const keys: Record<string, Dir> = {
      UP: 'up',
      DOWN: 'down',
      LEFT: 'left',
      RIGHT: 'right',
      W: 'up',
      S: 'down',
      A: 'left',
      D: 'right',
    };
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      const k = e.key.replace('Arrow', '').toUpperCase();
      const dir = keys[k];
      if (dir) {
        e.preventDefault();
        this.harvest.turn(dir);
      }
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.swipeFrom = new Phaser.Math.Vector2(p.x, p.y);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.swipeFrom || !p.isDown) return;
      const dx = p.x - this.swipeFrom.x;
      const dy = p.y - this.swipeFrom.y;
      if (Math.hypot(dx, dy) < 26) return;
      this.harvest.turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
      this.swipeFrom.set(p.x, p.y);
    });
    this.input.on('pointerup', () => {
      this.swipeFrom = null;
    });
  }

  private countdown(): void {
    const t = title(this, W / 2, H / 2, '3', 140).setDepth(30);
    let n = 3;
    this.time.addEvent({
      delay: 550,
      repeat: 3,
      callback: () => {
        n--;
        if (n > 0) {
          t.setText(String(n));
        } else if (n === 0) {
          t.setText('Colher!').setFontSize(96);
          this.started = true;
        } else {
          t.destroy();
        }
      },
    });
  }

  // ---------- frame update ----------

  update(_time: number, deltaMs: number): void {
    if (!this.started || this.harvest.over) return;
    const events = this.harvest.update(Math.min(deltaMs, 100) / 1000);
    for (const e of events) this.handle(e);
    this.placeMachines();
    this.updateRain(false);
    const head = this.harvest.head;
    this.music.setTense(head.y < this.harvest.rainLine + 3 || this.harvest.rainLine >= RULES.rows - 4);
  }

  private handle(e: GameEvent): void {
    switch (e.type) {
      case 'harvest': {
        this.eraseCell(e.x, e.y);
        const { px, py } = cellToPx(e.x, e.y);
        this.grains.explode(3, px, py);
        if (Math.random() < 0.35) playSfx(this, 'grao', 0.25);
        this.updateHud();
        break;
      }
      case 'truck': {
        playSfx(this, multiplierJumped(e.trucks) ? 'combo' : 'buzina', 0.55);
        if (multiplierJumped(e.trucks)) this.float(`Comboio ×${e.multiplier}!`, COLOR.gold);
        this.updateHud();
        break;
      }
      case 'deliver': {
        playSfx(this, 'silo', 0.8);
        this.unloadTrucks(e.trucks);
        this.float(`Comboio entregue!\n+${e.points.toLocaleString('pt-BR')} sacas`, COLOR.creamText);
        this.cameras.main.shake(120, 0.004);
        this.updateHud();
        break;
      }
      case 'rainLoss': {
        playSfx(this, 'trovao', 0.8);
        if (e.lost > 0) this.float('Safra perdida na chuva!', '#9ec5ff');
        this.updateHud();
        break;
      }
      case 'rainAdvance': {
        if (e.line % 4 === 0) playSfx(this, 'trovao', 0.35);
        break;
      }
      case 'gameOver': {
        if (e.reason !== 'rain') {
          playSfx(this, 'batida', 0.9);
          this.cameras.main.shake(260, 0.012);
        } else {
          playSfx(this, 'trovao', 0.9);
        }
        this.music.calmDown();
        this.dust.stop();
        this.time.delayedCall(700, () => {
          this.scene.pause();
          this.scene.launch('Over', { game: this.harvest, daily: this.daily, obstacle: e.obstacle });
        });
        break;
      }
    }
  }

  // ---------- helpers ----------

  private shadowed(key: string, x: number, y: number, size: number, angle = 0): Img {
    this.add
      .image(x + SHADOW.dx, y + SHADOW.dy, key)
      .setDisplaySize(size, size)
      .setAngle(angle)
      .setTintFill(0x000000)
      .setAlpha(SHADOW.alpha);
    return this.add.image(x, y, key).setDisplaySize(size, size).setAngle(angle);
  }

  private eraseCell(x: number, y: number): void {
    this.crop.erase(this.eraser, x * CELL, y * CELL);
  }

  private placeMachines(): void {
    const g = this.harvest;
    const head = g.segment(0);
    const { px, py } = cellToPx(head.x, head.y);
    const angle = DIR_ANGLE[head.dir];
    const rot = Phaser.Math.Angle.RotateTo(this.combine.rotation, Phaser.Math.DegToRad(angle), 0.35);
    this.combine.setPosition(px, py).setRotation(rot);
    this.combineShadow.setPosition(px + SHADOW.dx, py + SHADOW.dy).setRotation(rot);
    const harvesting = g.elapsed - g.lastHarvestAt < 0.35;
    this.combine.setTexture(harvesting ? 'colheitadeira_poeira' : 'colheitadeira');
    this.combine.setDisplaySize(COMBINE_SIZE, COMBINE_SIZE);
    if (harvesting && !this.dust.emitting) this.dust.start();
    if (!harvesting && this.dust.emitting) this.dust.stop();
    const back = Phaser.Math.DegToRad(angle + 90);
    this.dust.setPosition(px + Math.cos(back) * CELL * 0.5, py + Math.sin(back) * CELL * 0.5);

    for (let i = 0; i < MAX_TRUCKS_DRAWN; i++) {
      const t = this.trucks[i];
      const sh = this.truckShadows[i];
      const visible = i < g.trucks;
      t.setVisible(visible);
      sh.setVisible(visible);
      if (!visible) continue;
      const s = g.segment(i + 1);
      const p = cellToPx(s.x, s.y);
      const r = Phaser.Math.Angle.RotateTo(t.rotation, Phaser.Math.DegToRad(DIR_ANGLE[s.dir]), 0.3);
      t.setPosition(p.px, p.py).setRotation(r);
      sh.setPosition(p.px + SHADOW.dx, p.py + SHADOW.dy).setRotation(r);
    }
  }

  private unloadTrucks(count: number): void {
    const a = cellToPx(SILO_CELLS[0].x + 0.5, SILO_CELLS[0].y);
    for (let i = 0; i < Math.min(count, MAX_TRUCKS_DRAWN); i++) {
      const src = this.trucks[i];
      const ghost = this.add.image(src.x, src.y, 'caminhao').setDisplaySize(TRUCK_SIZE, TRUCK_SIZE);
      ghost.setRotation(src.rotation).setDepth(10);
      this.tweens.add({
        targets: ghost,
        x: a.px,
        y: a.py,
        alpha: 0,
        scale: ghost.scale * 0.4,
        delay: i * 40,
        duration: 420,
        ease: 'Quad.in',
        onComplete: () => ghost.destroy(),
      });
    }
    this.grains.explode(18, a.px, a.py - CELL * 0.4);
  }

  private updateRain(force: boolean): void {
    const g = this.harvest;
    // Smoothly creep the front toward the next row.
    const front = Math.min(g.rainLine + g.rainClock / RULES.rainRowSeconds, RULES.rows);
    const h = Math.max(0, Math.min(front * CELL, FIELD_H));
    this.wet.height = h;
    this.wetTint.height = h;
    this.rain.updateConfig({ lifespan: Math.max(60, (h / 1050) * 1000) });
    this.rain.emitting = h > 4;
    const cy = FY + h - CELL * 0.6;
    this.clouds.forEach((c, i) => {
      c.y = cy + (i % 2 ? -14 : 10);
    });
    if (force) this.rain.emitting = false;
  }

  private updateHud(): void {
    const g = this.harvest;
    this.hudScore.setText(g.score.toLocaleString('pt-BR'));
    this.hudTrucks.setText(g.trucks > 0 ? `${g.trucks} · ×${g.multiplier}` : '0');
    this.hudTrucks.setColor(g.multiplier > 1 ? COLOR.gold : COLOR.creamText);
    // Tank fill: 5 dots under the convoy counter.
    const b = this.hudBar.clear();
    for (let i = 0; i < RULES.cellsPerTruck; i++) {
      b.fillStyle(i < g.tank ? COLOR.ipeLight : 0x000000, i < g.tank ? 1 : 0.35);
      b.fillCircle(W - 130 - 40 + i * 20, 116, 6);
    }
  }

  private float(text: string, color: string): void {
    // One message at a time: a new one replaces the previous.
    this.floating?.destroy();
    const t = title(this, W / 2, H / 2 - 90, text, 40).setColor(color).setDepth(25).setAlpha(0);
    this.floating = t;
    this.tweens.add({
      targets: t,
      alpha: 1,
      y: H / 2 - 120,
      duration: 180,
      yoyo: true,
      hold: 900,
      onComplete: () => t.destroy(),
    });
  }
}

function multiplierJumped(trucks: number): boolean {
  return trucks === 4 || trucks === 8;
}
