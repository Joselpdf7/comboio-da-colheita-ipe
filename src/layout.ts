import { RULES } from './logic';

// Logical canvas (portrait 9:16); Phaser scales it to fit the device.
export const W = 720;
export const H = 1280;
export const CELL = 54;
export const FIELD_W = CELL * RULES.cols;
export const FIELD_H = CELL * RULES.rows;
export const FX = (W - FIELD_W) / 2;
export const FY = 170;

export const FONT = '"Bree Serif", Georgia, serif';

export const COLOR = {
  ipe: 0xc2185b,
  ipeLight: 0xd8527c,
  cream: 0xf6ead2,
  creamText: '#f6ead2',
  graphite: 0x2b2726,
  earth: 0x5a2416,
  earthDark: 0x2a120c,
  wood: 0x7a4a2a,
  woodDark: 0x4a2a16,
  gold: '#f2c14e',
  rain: 0x3d5a80,
};

/** Cell (column/row, may be fractional) to canvas pixel at the cell centre. */
export function cellToPx(x: number, y: number): { px: number; py: number } {
  return { px: FX + (x + 0.5) * CELL, py: FY + (y + 0.5) * CELL };
}

export const DIR_ANGLE = { up: 0, right: 90, down: 180, left: -90 } as const;
