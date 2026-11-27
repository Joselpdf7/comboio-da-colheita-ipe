import Phaser from 'phaser';
import './style.css';
import { H, W } from './layout';
import { Boot } from './scenes/Boot';
import { Menu } from './scenes/Menu';
import { Over } from './scenes/Over';
import { Play } from './scenes/Play';

async function start(): Promise<void> {
  // Wait briefly for the title font so canvas text does not render in the fallback face.
  try {
    await Promise.race([document.fonts.load('40px "Bree Serif"'), new Promise((r) => setTimeout(r, 1500))]);
  } catch {
    // fallback font is fine
  }
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'app',
    backgroundColor: '#2a120c',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: W, height: H },
    render: { antialias: true, roundPixels: false },
    input: { activePointers: 2 },
    scene: [Boot, Menu, Play, Over],
  });
  // Dev-only handle for debugging in the browser console.
  if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
}

void start();
