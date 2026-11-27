import { describe, expect, it } from 'vitest';
import {
  CROP,
  HARVESTED,
  Harvest,
  OBSTACLE,
  RULES,
  SILO,
  START,
  dailySeed,
  makeObstacles,
  multiplier,
  shareText,
  type GameEvent,
  type Rules,
} from './logic';

// Rules without rain pressure so movement tests are deterministic.
const CALM: Rules = { ...RULES, rainRowSeconds: 1e9 };

function stepOnce(g: Harvest): GameEvent[] {
  return g.update(1 / g.speed + 1e-9);
}

/** Field with every obstacle removed, for movement tests. */
function clearField(g: Harvest): void {
  for (let i = 0; i < g.grid.length; i++) if (g.grid[i] === OBSTACLE) g.grid[i] = CROP;
  g.obstacles.length = 0;
}

describe('multiplier', () => {
  it('follows the 1x / 2x / 3x bands', () => {
    expect([1, 3, 4, 7, 8, 12].map(multiplier)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});

describe('daily field', () => {
  it('is identical for the same date and differs across dates', () => {
    const a = makeObstacles(dailySeed(new Date(2026, 10, 27)));
    const b = makeObstacles(dailySeed(new Date(2026, 10, 27)));
    const c = makeObstacles(dailySeed(new Date(2026, 10, 28)));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('keeps start lane and silo free', () => {
    for (let seed = 1; seed < 200; seed++) {
      const g = new Harvest(seed);
      expect(g.cell(START.x, START.y)).toBe(HARVESTED);
      for (let x = START.x; x <= 6; x++) expect(g.cell(x, START.y)).not.toBe(OBSTACLE);
      expect(g.cell(1, 19)).toBe(SILO);
      expect(g.cell(2, 19)).toBe(SILO);
    }
  });
});

describe('harvest and trucks', () => {
  it('adds one truck every 5 harvested cells', () => {
    const g = new Harvest(1, CALM);
    clearField(g);
    const events: GameEvent[] = [];
    for (let i = 0; i < 5; i++) events.push(...stepOnce(g));
    expect(events.filter((e) => e.type === 'harvest')).toHaveLength(5);
    expect(g.trucks).toBe(1);
    expect(g.tank).toBe(0);
    expect(g.cell(START.x + 1, START.y)).toBe(HARVESTED);
  });

  it('delivers at the silo with multiplier and speeds up', () => {
    const g = new Harvest(1, CALM);
    clearField(g);
    g.trucks = 4;
    g.history = [{ x: 1, y: 17 }];
    g.dir = 'down';
    stepOnce(g); // y=18
    const events = stepOnce(g); // y=19 -> silo
    const deliver = events.find((e) => e.type === 'deliver');
    expect(deliver).toEqual({ type: 'deliver', trucks: 4, multiplier: 2, points: 800 });
    expect(g.score).toBe(800);
    expect(g.trucks).toBe(0);
    expect(g.speed).toBeCloseTo(RULES.startSpeed * RULES.speedGain);
  });
});

describe('game over', () => {
  it('ends when leaving the field', () => {
    const g = new Harvest(1, CALM);
    g.dir = 'left';
    stepOnce(g); // x=0
    const events = stepOnce(g); // x=-1
    expect(events.at(-1)).toMatchObject({ type: 'gameOver', reason: 'wall' });
    expect(g.over).toBe(true);
  });

  it('ends when hitting an obstacle', () => {
    const g = new Harvest(1, CALM);
    clearField(g);
    g.grid[g.idx(START.x + 1, START.y)] = OBSTACLE;
    g.obstacles.push({ x: START.x + 1, y: START.y, kind: 'pedra', variant: 0 });
    expect(stepOnce(g).at(-1)).toMatchObject({ type: 'gameOver', reason: 'obstacle', obstacle: 'pedra' });
  });

  it('ends when the combine runs into its own convoy', () => {
    const g = new Harvest(1, CALM);
    clearField(g);
    g.history = [
      { x: 5, y: 5 },
      { x: 4, y: 5 },
      { x: 4, y: 6 },
      { x: 5, y: 6 },
      { x: 6, y: 6 },
    ];
    g.trucks = 4;
    g.dir = 'right';
    g.turn('down'); // (5,6) is a truck
    expect(stepOnce(g).at(-1)).toMatchObject({ type: 'gameOver', reason: 'self' });
  });

  it('ignores reversing straight into the convoy', () => {
    const g = new Harvest(1, CALM);
    g.turn('left');
    expect(g.dir).toBe('right');
    stepOnce(g);
    expect(g.head).toEqual({ x: START.x + 1, y: START.y });
  });
});

describe('rain', () => {
  it('covers one row every 4 s and ends the round when it covers the field', () => {
    const g = new Harvest(1, { ...RULES, startSpeed: 0.0001 });
    g.update(4.01);
    expect(g.rainLine).toBe(1);
    for (let i = 0; i < 100 && !g.over; i++) g.update(1);
    expect(g.reason).toBe('rain');
    expect(g.elapsed).toBeCloseTo(80, 0);
  });

  it('wet crop is not harvested and 2 s under rain loses the convoy', () => {
    const g = new Harvest(1, { ...CALM, startSpeed: 0.0001 });
    clearField(g);
    g.rainLine = 10;
    g.history = [{ x: 5, y: 3 }];
    g.trucks = 3;
    const events = g.update(2.01);
    expect(events).toContainEqual({ type: 'rainLoss', lost: 3 });
    expect(g.trucks).toBe(0);

    const g2 = new Harvest(1, CALM);
    clearField(g2);
    g2.rainLine = 20;
    g2.underRain = -1e9; // ignore loss timer, check harvesting only
    expect(stepOnce(g2).some((e) => e.type === 'harvest')).toBe(false);
  });
});

describe('shareText', () => {
  it('produces a 6x5 grid and the score line', () => {
    const g = new Harvest(1, CALM);
    g.score = 1200;
    const text = shareText(g, 'Talhão do Dia 27/11', 'https://exemplo');
    const lines = text.split('\n');
    expect(lines[0]).toBe('Comboio da Colheita · Talhão do Dia 27/11');
    expect(lines.slice(1, 6).every((l) => [...l].length === 6)).toBe(true);
    expect(lines[6]).toContain('1.200 sacas');
  });
});
