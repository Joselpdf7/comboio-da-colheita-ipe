// Pure game rules for "Comboio da Colheita". No Phaser here, so it can be unit tested.

export type Dir = 'up' | 'down' | 'left' | 'right';

export const DELTA: Readonly<Record<Dir, { dx: number; dy: number }>> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

const OPPOSITE: Readonly<Record<Dir, Dir>> = { up: 'down', down: 'up', left: 'right', right: 'left' };

export const CROP = 0;
export const HARVESTED = 1;
export const OBSTACLE = 2;
export const SILO = 3;
export type Cell = typeof CROP | typeof HARVESTED | typeof OBSTACLE | typeof SILO;

export interface Pos {
  x: number;
  y: number;
}

export type ObstacleKind = 'cupinzeiro' | 'pedra' | 'arvore';

export interface Obstacle extends Pos {
  kind: ObstacleKind;
  variant: number;
}

export type EndReason = 'self' | 'wall' | 'obstacle' | 'rain';

export type GameEvent =
  | { type: 'harvest'; x: number; y: number }
  | { type: 'truck'; trucks: number; multiplier: number }
  | { type: 'deliver'; trucks: number; multiplier: number; points: number }
  | { type: 'rainLoss'; lost: number }
  | { type: 'rainAdvance'; line: number }
  | { type: 'gameOver'; reason: EndReason; obstacle?: ObstacleKind };

export interface Rules {
  cols: number;
  rows: number;
  cellsPerTruck: number;
  sacasPerTruck: number;
  rainRowSeconds: number;
  rainGraceSeconds: number;
  startSpeed: number; // cells per second
  speedGain: number; // multiplier applied after each delivery
}

export const RULES: Rules = {
  cols: 12,
  rows: 20,
  cellsPerTruck: 5,
  sacasPerTruck: 100,
  rainRowSeconds: 4,
  rainGraceSeconds: 2,
  startSpeed: 5,
  speedGain: 1.1,
};

// Fixed layout pieces (match the approved master image: silo bottom-left, reserve bottom-right).
export const SILO_CELLS: readonly Pos[] = [
  { x: 1, y: 19 },
  { x: 2, y: 19 },
];
export const START: Readonly<Pos> = { x: 1, y: 14 };
export const START_DIR: Dir = 'right';

export function multiplier(trucks: number): number {
  if (trucks >= 8) return 3;
  if (trucks >= 4) return 2;
  return 1;
}

/** Deterministic PRNG (mulberry32) so the daily field is the same for everyone. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dailySeed(date: Date): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

/** Places the legal reserve trees plus random termite mounds and rocks, away from start and silo. */
export function makeObstacles(seed: number, rules: Rules = RULES): Obstacle[] {
  const rand = rng(seed);
  const out: Obstacle[] = [];
  // Legal reserve: 2x3 block of native trees in the bottom-right corner.
  for (let y = rules.rows - 3; y < rules.rows; y++) {
    for (let x = rules.cols - 2; x < rules.cols; x++) {
      out.push({ x, y, kind: 'arvore', variant: out.length % 3 });
    }
  }
  const blocked = (x: number, y: number): boolean =>
    // keep the start lane and the area around the silo free
    (y >= START.y - 1 && y <= START.y + 1 && x <= 6) ||
    (y >= rules.rows - 3 && x <= 4) ||
    out.some((o) => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1);

  const kinds: ObstacleKind[] = ['cupinzeiro', 'cupinzeiro', 'cupinzeiro', 'pedra', 'pedra', 'pedra'];
  kinds.forEach((kind, i) => {
    for (let attempt = 0; attempt < 200; attempt++) {
      const x = Math.floor(rand() * rules.cols);
      const y = 3 + Math.floor(rand() * (rules.rows - 6));
      if (!blocked(x, y)) {
        out.push({ x, y, kind, variant: i % 3 });
        return;
      }
    }
  });
  return out;
}

export class Harvest {
  readonly rules: Rules;
  readonly grid: Cell[];
  readonly obstacles: Obstacle[];
  /** history[0] is the combine; trucks occupy history[1..trucks]. */
  history: Pos[];
  prevHistory: Pos[];
  dir: Dir = START_DIR;
  private queue: Dir[] = [];
  trucks = 0;
  maxTrucks = 0;
  tank = 0;
  score = 0;
  deliveries = 0;
  speed: number;
  /** Fraction (0..1) of the way to the next cell, used for smooth rendering. */
  progress = 0;
  rainLine = 0; // rows [0, rainLine) are wet
  rainClock = 0;
  underRain = 0;
  over = false;
  reason: EndReason | null = null;
  lastHarvestAt = -1;
  elapsed = 0;

  constructor(seed: number, rules: Rules = RULES) {
    this.rules = rules;
    this.speed = rules.startSpeed;
    this.obstacles = makeObstacles(seed, rules);
    this.grid = new Array<Cell>(rules.cols * rules.rows).fill(CROP);
    for (const o of this.obstacles) this.grid[this.idx(o.x, o.y)] = OBSTACLE;
    for (const s of SILO_CELLS) this.grid[this.idx(s.x, s.y)] = SILO;
    this.grid[this.idx(START.x, START.y)] = HARVESTED;
    this.history = [{ ...START }];
    this.prevHistory = [{ ...START }];
  }

  idx(x: number, y: number): number {
    return y * this.rules.cols + x;
  }

  cell(x: number, y: number): Cell {
    return this.grid[this.idx(x, y)];
  }

  get head(): Pos {
    return this.history[0];
  }

  get multiplier(): number {
    return multiplier(this.trucks);
  }

  isWet(y: number): boolean {
    return y < this.rainLine;
  }

  /** Queues a turn. 90-degree turns only; reversing onto the convoy is ignored. */
  turn(dir: Dir): void {
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
    if (dir === last || dir === OPPOSITE[last] || this.queue.length >= 2) return;
    this.queue.push(dir);
  }

  /** Advances the simulation by dt seconds and returns what happened. */
  update(dt: number): GameEvent[] {
    const events: GameEvent[] = [];
    if (this.over) return events;
    this.elapsed += dt;
    this.updateRain(dt, events);
    if (this.over) return events;

    this.progress += dt * this.speed;
    while (this.progress >= 1 && !this.over) {
      this.progress -= 1;
      this.step(events);
    }
    if (this.over) this.progress = 0;
    return events;
  }

  private updateRain(dt: number, events: GameEvent[]): void {
    this.rainClock += dt;
    while (this.rainClock >= this.rules.rainRowSeconds) {
      this.rainClock -= this.rules.rainRowSeconds;
      this.rainLine++;
      events.push({ type: 'rainAdvance', line: this.rainLine });
      if (this.rainLine >= this.rules.rows) {
        this.end('rain', events);
        return;
      }
    }
    if (this.isWet(this.head.y)) {
      this.underRain += dt;
      if (this.underRain >= this.rules.rainGraceSeconds) {
        this.underRain = 0;
        if (this.trucks > 0 || this.tank > 0) {
          events.push({ type: 'rainLoss', lost: this.trucks });
          this.trucks = 0;
          this.tank = 0;
        }
      }
    } else {
      this.underRain = 0;
    }
  }

  private step(events: GameEvent[]): void {
    const next = this.queue.shift();
    if (next) this.dir = next;
    const { dx, dy } = DELTA[this.dir];
    const nx = this.head.x + dx;
    const ny = this.head.y + dy;

    if (nx < 0 || ny < 0 || nx >= this.rules.cols || ny >= this.rules.rows) {
      this.end('wall', events);
      return;
    }
    const target = this.cell(nx, ny);
    if (target === OBSTACLE) {
      const ob = this.obstacles.find((o) => o.x === nx && o.y === ny);
      this.end('obstacle', events, ob?.kind);
      return;
    }
    // After moving, trucks will sit on history[0..trucks-1]; the last one moves away.
    for (let i = 0; i < this.trucks && i < this.history.length; i++) {
      const p = this.history[i];
      if (i > 0 && p.x === nx && p.y === ny) {
        this.end('self', events);
        return;
      }
    }

    this.prevHistory = this.history.slice(0, this.trucks + 2);
    this.history.unshift({ x: nx, y: ny });
    const keep = Math.max(this.trucks + 2, 2);
    if (this.history.length > keep + 16) this.history.length = keep + 16;

    if (target === CROP && !this.isWet(ny)) {
      this.grid[this.idx(nx, ny)] = HARVESTED;
      this.lastHarvestAt = this.elapsed;
      events.push({ type: 'harvest', x: nx, y: ny });
      this.tank++;
      if (this.tank >= this.rules.cellsPerTruck) {
        this.tank = 0;
        this.trucks++;
        this.maxTrucks = Math.max(this.maxTrucks, this.trucks);
        events.push({ type: 'truck', trucks: this.trucks, multiplier: this.multiplier });
      }
    } else if (target === SILO && this.trucks > 0) {
      const mult = this.multiplier;
      const points = this.trucks * this.rules.sacasPerTruck * mult;
      events.push({ type: 'deliver', trucks: this.trucks, multiplier: mult, points });
      this.score += points;
      this.deliveries++;
      this.speed *= this.rules.speedGain;
      this.trucks = 0;
    }
  }

  private end(reason: EndReason, events: GameEvent[], obstacle?: ObstacleKind): void {
    this.over = true;
    this.reason = reason;
    events.push({ type: 'gameOver', reason, obstacle });
  }

  /** Position of segment i (0 = combine) interpolated between ticks. */
  segment(i: number): { x: number; y: number; dir: Dir } {
    const cur = this.history[Math.min(i, this.history.length - 1)];
    const prev = this.prevHistory[Math.min(i, this.prevHistory.length - 1)] ?? cur;
    const t = this.over ? 1 : Math.min(this.progress, 1);
    // Rendering lags one cell: we draw from prev -> cur during the current tick.
    const x = prev.x + (cur.x - prev.x) * t;
    const y = prev.y + (cur.y - prev.y) * t;
    let dir: Dir = this.dir;
    if (cur.x > prev.x) dir = 'right';
    else if (cur.x < prev.x) dir = 'left';
    else if (cur.y > prev.y) dir = 'down';
    else if (cur.y < prev.y) dir = 'up';
    else if (i > 0) {
      const ahead = this.history[i - 1];
      if (ahead) {
        if (ahead.x > cur.x) dir = 'right';
        else if (ahead.x < cur.x) dir = 'left';
        else if (ahead.y > cur.y) dir = 'down';
        else if (ahead.y < cur.y) dir = 'up';
      }
    }
    return { x, y, dir };
  }
}

/** WhatsApp-friendly result: 6x5 emoji grid summarising the field plus the score. */
export function shareText(game: Harvest, label: string, url: string): string {
  const { cols, rows } = game.rules;
  const bw = 2;
  const bh = 4;
  const lines: string[] = [];
  for (let by = 0; by < rows; by += bh) {
    let line = '';
    for (let bx = 0; bx < cols; bx += bw) {
      let harvested = 0;
      let crop = 0;
      let wet = 0;
      for (let y = by; y < by + bh; y++) {
        for (let x = bx; x < bx + bw; x++) {
          const c = game.cell(x, y);
          if (c === HARVESTED) harvested++;
          else if (c === CROP) {
            if (game.isWet(y)) wet++;
            else crop++;
          }
        }
      }
      if (wet > harvested && wet >= crop) line += '🟦';
      else if (harvested >= crop) line += '🟫';
      else line += '🟨';
    }
    lines.push(line);
  }
  const sacas = game.score.toLocaleString('pt-BR');
  return [
    `Comboio da Colheita · ${label}`,
    ...lines,
    `${sacas} sacas · ${game.deliveries} entregas · comboio de ${game.maxTrucks} caminhões`,
    url,
  ].join('\n');
}
