/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type GameState = 'start' | 'playing' | 'paused' | 'gameover' | 'victory';

export type WeaponType = 'normal' | 'salt-pepper' | 'soy-sauce' | 'ketchup';

export interface Player {
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  lives: number;
  maxLives: number;
  score: number;
  highScore: number;
  combo: number;
  comboTimer: number; // in frames
  weaponType: WeaponType;
  weaponTimer: number; // in frames or milliseconds remaining
  maxWeaponTimer: number;
  shootCooldown: number;
}

export type EnemyType = 'normal' | 'half-cooked' | 'hard-cooked' | 'twin' | 'twin-child' | 'boss';

export interface Enemy {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: EnemyType;
  hp: number;
  maxHp: number;
  scoreValue: number;
  frame: number;
  animTimer: number;
  direction: number; // 1 or -1
  shootCooldown: number;
}

export interface Bullet {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  isPlayerBullet: boolean;
  weaponType: WeaponType | 'egg-yolk' | 'egg-droplet' | 'boss-sauce';
  damage: number;
  color: string;
}

export interface Barrier {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  // A grid pattern of health for retro destructible blocks (e.g. 8x8 blocks of toast)
  blocks: number[][]; // 0 = empty, 1-3 = hp state of block
  rows: number;
  cols: number;
}

export interface PowerUp {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'salt-pepper' | 'soy-sauce' | 'ketchup' | 'life';
  vy: number;
}

export interface GameParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  decay: number;
  shape: 'circle' | 'square' | 'line';
}

export interface GameStats {
  eggsPoached: number;
  bossesDefeated: number;
  powerupsCollected: number;
  maxCombo: number;
  bulletsFired: number;
}
