/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useTransition } from 'react';
import { GameState, Player, Enemy, Bullet, Barrier, PowerUp, GameParticle, GameStats, WeaponType, EnemyType } from '../types';
import { sounds } from '../audio';
import { Play, RotateCcw, Volume2, VolumeX, ArrowLeft, Cpu, Settings, ShieldAlert, Award, Star } from 'lucide-react';

interface GameCanvasProps {
  gameState: GameState;
  setGameState: (state: GameState) => void;
  difficulty: 'easy' | 'medium' | 'hard';
  setDifficulty: (diff: 'easy' | 'medium' | 'hard') => void;
  crtFilter: boolean;
  setCrtFilter: (val: boolean) => void;
  autoFire: boolean;
  setAutoFire: (val: boolean) => void;
  soundMuted: boolean;
  setSoundMuted: (val: boolean) => void;
}

// Fixed virtual coordinate system for physics. Renders scaled to fit container.
const GAME_WIDTH = 600;
const GAME_HEIGHT = 700;

export default function GameCanvas({
  gameState,
  setGameState,
  difficulty,
  setDifficulty,
  crtFilter,
  setCrtFilter,
  autoFire,
  setAutoFire,
  soundMuted,
  setSoundMuted,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // States that we want to mirror in React for overlays/UI
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    const saved = localStorage.getItem('egg_invaders_highscore');
    return saved ? parseInt(saved, 10) : 5000;
  });
  const [lives, setLives] = useState(3);
  const [wave, setWave] = useState(1);
  const [activeWeapon, setActiveWeapon] = useState<WeaponType>('normal');
  const [weaponTimerPercent, setWeaponTimerPercent] = useState(100);
  const [bossHp, setBossHp] = useState<number | null>(null);
  const [bossMaxHp, setBossMaxHp] = useState<number | null>(null);
  const [combo, setCombo] = useState(0);
  const [gameStats, setGameStats] = useState<GameStats>({
    eggsPoached: 0,
    bossesDefeated: 0,
    powerupsCollected: 0,
    maxCombo: 0,
    bulletsFired: 0,
  });

  // Hotfix performance: refs for fast loops
  const keysPressed = useRef<{ [key: string]: boolean }>({});
  const mouseX = useRef<number | null>(null);
  const isMouseDown = useRef(false);
  const screenShake = useRef(0);
  const statsRef = useRef<GameStats>({
    eggsPoached: 0,
    bossesDefeated: 0,
    powerupsCollected: 0,
    maxCombo: 0,
    bulletsFired: 0,
  });

  // Game Engine Entities (Refs to prevent React re-renders in 60 FPS loop)
  const playerRef = useRef<Player>({
    x: GAME_WIDTH / 2 - 15,
    y: GAME_HEIGHT - 60,
    width: 30,
    height: 48,
    speed: 6,
    lives: 3,
    maxLives: 5,
    score: 0,
    highScore: 5000,
    combo: 0,
    comboTimer: 0,
    weaponType: 'normal',
    weaponTimer: 0,
    maxWeaponTimer: 1,
    shootCooldown: 0,
  });

  const enemiesRef = useRef<Enemy[]>([]);
  const bulletsRef = useRef<Bullet[]>([]);
  const barriersRef = useRef<Barrier[]>([]);
  const powerUpsRef = useRef<PowerUp[]>([]);
  const particlesRef = useRef<GameParticle[]>([]);
  const waveRef = useRef(1);
  const enemyDirRef = useRef(1); // 1 = right, -1 = left
  const enemySpeedMultiplier = useRef(1);
  const enemyStepDownQueued = useRef(false);
  const invincibilityFrames = useRef(0); // Player temporary immunity

  // Add a pending state transition flag
  const isTransitioningRef = useRef(false);

  // Initialize sound controller state
  useEffect(() => {
    sounds.setMute(soundMuted);
  }, [soundMuted]);

  // Handle highscore update in localStorage
  const updateHighScore = (newScore: number) => {
    if (newScore > highScore) {
      setHighScore(newScore);
      localStorage.setItem('egg_invaders_highscore', newScore.toString());
    }
  };

  // Convert client cursor coords to internal coordinates
  const handleCanvasPointer = (clientX: number, target: HTMLCanvasElement) => {
    const rect = target.getBoundingClientRect();
    const scaleX = GAME_WIDTH / rect.width;
    const internalX = (clientX - rect.left) * scaleX;
    mouseX.current = Math.max(15, Math.min(GAME_WIDTH - 15, internalX));
  };

  // Setup Keyboard and Pointer Listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysPressed.current[e.code] = true;
      if (e.code === 'Space' && gameState === 'playing') {
        e.preventDefault(); // Stop page scrolling
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gameState]);

  // Reset the entire game state
  const initGame = () => {
    isTransitioningRef.current = false;
    playerRef.current = {
      x: GAME_WIDTH / 2 - 20,
      y: GAME_HEIGHT - 65,
      width: 40,
      height: 48,
      speed: difficulty === 'easy' ? 7 : difficulty === 'medium' ? 6 : 5,
      lives: difficulty === 'easy' ? 4 : 3,
      maxLives: 5,
      score: 0,
      highScore: highScore,
      combo: 0,
      comboTimer: 0,
      weaponType: 'normal',
      weaponTimer: 0,
      maxWeaponTimer: 100,
      shootCooldown: 0,
    };

    waveRef.current = 1;
    enemySpeedMultiplier.current = 1;
    enemyDirRef.current = 1;
    invincibilityFrames.current = 0;
    screenShake.current = 0;

    statsRef.current = {
      eggsPoached: 0,
      bossesDefeated: 0,
      powerupsCollected: 0,
      maxCombo: 0,
      bulletsFired: 0,
    };

    enemiesRef.current = [];
    bulletsRef.current = [];
    powerUpsRef.current = [];
    particlesRef.current = [];

    // Initialize destructible Toast boundaries ( barriers )
    initBarriers();

    // Spawn first wave
    spawnWave(1);

    // Sync state
    setScore(0);
    setLives(playerRef.current.lives);
    setWave(1);
    setActiveWeapon('normal');
    setCombo(0);
    setBossHp(null);
    setGameStats({ ...statsRef.current });
  };

  const initBarriers = () => {
    barriersRef.current = [];
  };

  const spawnWave = (currentWave: number) => {
    enemiesRef.current = [];
    setBossHp(null);

    const isBossWave = currentWave % 5 === 0;

    if (isBossWave) {
      // Spawn Giant Fried Egg Boss!
      const bossHpValue = 40 + currentWave * 15;
      enemiesRef.current.push({
        id: `boss-${currentWave}`,
        x: GAME_WIDTH / 2 - 100,
        y: 60,
        width: 200,
        height: 120,
        type: 'boss',
        hp: bossHpValue,
        maxHp: bossHpValue,
        scoreValue: 1500 * currentWave,
        frame: 0,
        animTimer: 0,
        direction: 1,
        shootCooldown: 60,
      });

      setBossHp(bossHpValue);
      setBossMaxHp(bossHpValue);
    } else {
      // Standard grid of mini-eggs invaders - 5 columns and 3 rows (much larger)
      const cols = 5;
      const rowTypes: EnemyType[] = ['half-cooked', 'normal', 'hard-cooked'];
      // If a higher wave, dynamically shift row zero to be the split-capable twin yolks
      if (currentWave > 2) rowTypes[0] = 'twin';

      const rows = 3;
      const startX = 95; // (600 - (5 * 90) + 90 - 54) / 2 approx 100~
      const startY = 100;
      const spacingX = 90;
      const spacingY = 75;

      const difficultySpeedScale = difficulty === 'easy' ? 0.7 : difficulty === 'medium' ? 1.0 : 1.35;
      enemySpeedMultiplier.current = (1.0 + (currentWave - 1) * 0.12) * difficultySpeedScale;

      for (let r = 0; r < rows; r++) {
        const type = rowTypes[r];
        for (let c = 0; c < cols; c++) {
          const x = startX + c * spacingX;
          const y = startY + r * spacingY;

          let hpVal = 1;
          let scoreVal = 50;
          if (type === 'hard-cooked') {
            hpVal = 2; // Extra yolk shield
            scoreVal = 150;
          } else if (type === 'half-cooked') {
            scoreVal = 100;
          } else if (type === 'twin') {
            hpVal = 3; // Splitting target
            scoreVal = 250;
          }

          enemiesRef.current.push({
            id: `enemy-${r}-${c}`,
            x,
            y,
            width: type === 'twin' ? 68 : 54, // Much larger size (previously 44 / 36)
            height: 54,                      // Much larger size (previously 36)
            type,
            hp: hpVal,
            maxHp: hpVal,
            scoreValue: scoreVal,
            frame: Math.floor(Math.random() * 30), // staggered animations!
            animTimer: 0,
            direction: 1,
            shootCooldown: 120 + Math.random() * 200,
          });
        }
      }
    }
  };

  // Shoot bullet from player
  const firePlayerWeapon = () => {
    const player = playerRef.current;
    if (player.shootCooldown > 0) return;

    sounds.playShoot(player.weaponType);
    statsRef.current.bulletsFired += 1;

    const bY = player.y - 12;

    if (player.weaponType === 'normal') {
      bulletsRef.current.push({
        id: `bullet-${Date.now()}-${Math.random()}`,
        x: player.x + player.width / 2 - 3.5,
        y: bY - 24,
        width: 7,
        height: 48, // Vertically elongated unmistakable toothpick shape!
        vx: 0,
        vy: -13, // Fast, swifter bullet velocity
        isPlayerBullet: true,
        weaponType: 'normal',
        damage: 1,
        color: '#f5e0c3', // Pale wood toothpick tip
      });
      player.shootCooldown = 13; // slightly lower cooldown for enhanced playability!
    } else if (player.weaponType === 'salt-pepper') {
      // 3-Way spread shot representing salt shaker sprinkle
      const angles = [-1.5, 0, 1.5];
      angles.forEach((vx, index) => {
        bulletsRef.current.push({
          id: `bullet-salt-${index}-${Date.now()}-${Math.random()}`,
          x: player.x + player.width / 2 - 3,
          y: bY,
          width: 6,
          height: 6,
          vx,
          vy: -8,
          isPlayerBullet: true,
          weaponType: 'salt-pepper',
          damage: 1,
          color: index === 1 ? '#ffffff' : '#d2d2d2', // Alternating pepper gray and salt white particles
        });
      });
      player.shootCooldown = 22;
    } else if (player.weaponType === 'soy-sauce') {
      // Deep, extremely rapid piercing black/brown soy stream beam
      bulletsRef.current.push({
        id: `bullet-soy-${Date.now()}-${Math.random()}`,
        x: player.x + player.width / 2 - 3,
        y: bY,
        width: 6,
        height: 20,
        vx: 0,
        vy: -14,
        isPlayerBullet: true,
        weaponType: 'soy-sauce',
        damage: 1, // Rapid pierce
        color: '#3d1601', // Dark rich soy brown
      });
      player.shootCooldown = 5; // ULTRA FAST continuous stream
    } else if (player.weaponType === 'ketchup') {
      // One heavy piercing massive red droplet of Ketchup thick laser
      bulletsRef.current.push({
        id: `bullet-ketch-${Date.now()}-${Math.random()}`,
        x: player.x + player.width / 2 - 8,
        y: bY,
        width: 16,
        height: 24,
        vx: 0,
        vy: -7,
        isPlayerBullet: true,
        weaponType: 'ketchup',
        damage: 4, // HEAVY DAMAGE pierces through multiple enemies
        color: '#dc2626', // Bright gourmet ketchup red
      });
      player.shootCooldown = 40; // Heavy reload time
    }
  };

  const createExhaustSparks = (x: number, y: number, color: string, count: number = 2) => {
    for (let i = 0; i < count; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 2,
        vy: Math.random() * 2 + 1,
        color,
        size: Math.random() * 2 + 1,
        alpha: 0.9,
        decay: 0.04 + Math.random() * 0.03,
        shape: 'line',
      });
    }
  };

  // Spark explosion particle effects
  const createExplosionParticles = (x: number, y: number, color: string, count: number, shape: 'circle' | 'square' | 'line' = 'circle') => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 5 + 1.5;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        size: Math.random() * 4 + (shape === 'square' ? 2 : 1),
        alpha: 1.0,
        decay: 0.015 + Math.random() * 0.02,
        shape,
      });
    }
  };

  // Golden yolk splash effect when eggs are defeated
  const createYolkSplashEffect = (x: number, y: number, count: number = 22) => {
    // 1. Core thick splats
    for (let i = 0; i < 5; i++) {
      particlesRef.current.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4 + 1.2, // slight down gravity
        color: '#facc15', // delicious yolk gold
        size: Math.random() * 8 + 6, // big gooey yolk droplets!
        alpha: 1.0,
        decay: 0.012 + Math.random() * 0.01,
        shape: 'circle',
      });
    }

    // 2. High velocity tiny yolk and eggwhite splashes
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 6 + 2;
      const splashColors = ['#f59e0b', '#fb923c', '#facc15', '#fffdfa']; // golden yolk orange, yolk yellow, soft eggwhite cream
      const chosenColor = splashColors[Math.floor(Math.random() * splashColors.length)];

      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 0.8, // gravity influence
        color: chosenColor,
        size: Math.random() * 4 + 2,
        alpha: 1.0,
        decay: 0.015 + Math.random() * 0.015,
        shape: 'circle',
      });
    }
  };

  // Main 60 FPS Game Engine Update Loop
  const updateGame = () => {
    if (gameState !== 'playing') return;

    const player = playerRef.current;

    // 1. Invincibility and screen shake decrement
    if (invincibilityFrames.current > 0) invincibilityFrames.current--;
    if (screenShake.current > 0) screenShake.current -= 0.5;

    // 2. Combo Timer Decay
    if (player.comboTimer > 0) {
      player.comboTimer--;
      if (player.comboTimer === 0) {
        player.combo = 0;
        setCombo(0);
      }
    }

    // 3. Player Weapon Timer Decay
    if (player.weaponType !== 'normal') {
      player.weaponTimer--;
      const percent = Math.max(0, (player.weaponTimer / player.maxWeaponTimer) * 100);
      setWeaponTimerPercent(percent);

      if (player.weaponTimer <= 0) {
        player.weaponType = 'normal';
        setActiveWeapon('normal');
      }
    }

    // 4. Update Cooldown
    if (player.shootCooldown > 0) player.shootCooldown--;

    // 5. Read player moves (Keyboard & Mouse)
    let moveDir = 0;
    if (keysPressed.current['ArrowLeft'] || keysPressed.current['KeyA']) {
      moveDir = -1;
    } else if (keysPressed.current['ArrowRight'] || keysPressed.current['KeyD']) {
      moveDir = 1;
    }

    // Process drag or mouse tracking
    if (mouseX.current !== null) {
      const targetX = mouseX.current - player.width / 2;
      const dx = targetX - player.x;
      if (Math.abs(dx) > 1.5) {
        player.x += Math.sign(dx) * Math.min(player.speed * 1.5, Math.abs(dx));
        // Add subtle spark of wood shavings on fast motion
        createExhaustSparks(player.x + player.width / 2, player.y + player.height - 4, '#e1b16c');
      }
    } else if (moveDir !== 0) {
      player.x += moveDir * player.speed;
      createExhaustSparks(player.x + (moveDir > 0 ? 0 : player.width), player.y + player.height - 6, '#deb887');
    }

    // Keep player in bounds
    player.x = Math.max(10, Math.min(GAME_WIDTH - player.width - 10, player.x));

    // Handle Fire
    if (keysPressed.current['Space'] || (autoFire && !isMouseDown.current) || isMouseDown.current) {
      firePlayerWeapon();
    }

    // 6. Update Bullets
    for (let i = bulletsRef.current.length - 1; i >= 0; i--) {
      const b = bulletsRef.current[i];
      b.x += b.vx;
      b.y += b.vy;

      // Filter out-of-screen bullets
      if (b.y < -30 || b.y > GAME_HEIGHT + 30) {
        bulletsRef.current.splice(i, 1);
        continue;
      }

      // Bullets dynamic glow particle
      if (Math.random() < 0.25) {
        particlesRef.current.push({
          x: b.x + b.width / 2,
          y: b.y + (b.vy > 0 ? 0 : b.height),
          vx: (Math.random() - 0.5) * 1,
          vy: b.vy * 0.1,
          color: b.color,
          size: Math.random() * 2 + 1,
          alpha: 0.6,
          decay: 0.05,
          shape: 'circle',
        });
      }
    }

    // 7. Update Power-Ups
    for (let i = powerUpsRef.current.length - 1; i >= 0; i--) {
      const p = powerUpsRef.current[i];
      p.y += p.vy;

      // out of screen
      if (p.y > GAME_HEIGHT + 20) {
        powerUpsRef.current.splice(i, 1);
        continue;
      }

      // Check collision with toothpick player
      if (
        p.x < player.x + player.width &&
        p.x + p.width > player.x &&
        p.y < player.y + player.height &&
        p.y + p.height > player.y
      ) {
        sounds.playPowerup();
        statsRef.current.powerupsCollected += 1;

        if (p.type === 'life') {
          player.lives = Math.min(player.maxLives, player.lives + 1);
          setLives(player.lives);
          // Sparkly green sparkles
          createExplosionParticles(p.x + 8, p.y + 8, '#22c55e', 14);
        } else {
          player.weaponType = p.type;
          player.weaponTimer = p.type === 'soy-sauce' ? 360 : p.type === 'ketchup' ? 450 : 600; // Frame timers
          player.maxWeaponTimer = player.weaponTimer;
          setActiveWeapon(p.type);
          setWeaponTimerPercent(100);

          let color = '#d2d2d2';
          if (p.type === 'soy-sauce') color = '#551a02';
          if (p.type === 'ketchup') color = '#ef4444';
          createExplosionParticles(p.x + 8, p.y + 8, color, 18);
        }

        powerUpsRef.current.splice(i, 1);
      }
    }

    // 8. Update Enemies & Moving Logic
    let reachedWall = false;
    const baseSpeed = difficulty === 'easy' ? 0.75 : difficulty === 'medium' ? 1.0 : 1.35;
    const horizontalStep = baseSpeed * enemySpeedMultiplier.current * enemyDirRef.current;

    // Single step flag check
    const currentEnemies = enemiesRef.current;
    
    // First, determine if any normal invader hits the wall
    for (let i = 0; i < currentEnemies.length; i++) {
      const e = currentEnemies[i];
      if (e.type === 'boss') continue;

      e.x += horizontalStep;

      // Animated frame updates
      e.animTimer++;
      if (e.animTimer > 15) {
        e.animTimer = 0;
        e.frame = (e.frame + 1) % 4;
      }

      // Check boundary walls
      if (e.x < 15 || e.x + e.width > GAME_WIDTH - 15) {
        reachedWall = true;
      }
    }

    // If wall reached in horizontal sweep, reverse direction and step down next frame
    if (reachedWall) {
      enemyDirRef.current = -enemyDirRef.current;
      enemyStepDownQueued.current = true;
    }

    // Handle Boss isolated logic
    const boss = enemiesRef.current.find(e => e.type === 'boss');
    if (boss) {
      boss.animTimer++;
      if (boss.animTimer > 10) {
        boss.animTimer = 0;
        boss.frame = (boss.frame + 1) % 4;
      }

      // Boss floats side-to-side loops
      boss.x += boss.direction * (1.5 + (waveRef.current * 0.1));
      if (boss.x < 20 || boss.x + boss.width > GAME_WIDTH - 20) {
        boss.direction = -boss.direction;
      }

      // Boss Shooting behavior
      boss.shootCooldown--;
      if (boss.shootCooldown <= 0) {
        // Diverse attack pattern!
        const randAttack = Math.random();

        if (randAttack < 0.35) {
          // Double yolk drip bullet
          bulletsRef.current.push({
            id: `bullet-boss-${Date.now()}-1`,
            x: boss.x + 50,
            y: boss.y + boss.height - 20,
            width: 8,
            height: 14,
            vx: -1,
            vy: 4.5,
            isPlayerBullet: false,
            weaponType: 'egg-yolk',
            damage: 1,
            color: '#fbbf24',
          });
          bulletsRef.current.push({
            id: `bullet-boss-${Date.now()}-2`,
            x: boss.x + boss.width - 50,
            y: boss.y + boss.height - 20,
            width: 8,
            height: 14,
            vx: 1,
            vy: 4.5,
            isPlayerBullet: false,
            weaponType: 'egg-yolk',
            damage: 1,
            color: '#fbbf24',
          });
        } else if (randAttack < 0.7) {
          // Soy Sauce drizzles (3 bullets)
          const offsets = [-30, 0, 30];
          offsets.forEach((offset, idx) => {
            bulletsRef.current.push({
              id: `bullet-boss-soy-${idx}-${Date.now()}`,
              x: boss.x + boss.width / 2 + offset,
              y: boss.y + boss.height - 10,
              width: 6,
              height: 12,
              vx: offset / 30,
              vy: 5.5,
              isPlayerBullet: false,
              weaponType: 'boss-sauce',
              damage: 1,
              color: '#3d1601',
            });
          });
        } else {
          // Circular Egg White flake spray
          const bulletAmt = waveRef.current > 5 ? 7 : 5;
          for (let s = 0; s < bulletAmt; s++) {
            const angle = (Math.PI / (bulletAmt - 1)) * s;
            bulletsRef.current.push({
              id: `bullet-boss-flake-${s}-${Date.now()}`,
              x: boss.x + boss.width / 2,
              y: boss.y + boss.height - 25,
              width: 6,
              height: 6,
              vx: Math.cos(angle) * 3,
              vy: Math.sin(angle) * 3 + 1.5,
              isPlayerBullet: false,
              weaponType: 'egg-droplet',
              damage: 1,
              color: '#ffffff',
            });
          }
        }

        boss.shootCooldown = Math.max(35, 110 - waveRef.current * 8);
      }
    }

    // Step down and increase speed slightly when bounds are reached
    if (enemyStepDownQueued.current) {
      enemyStepDownQueued.current = false;
      let bottomReached = false;

      for (let i = 0; i < enemiesRef.current.length; i++) {
        const e = enemiesRef.current[i];
        if (e.type === 'boss') continue;

        e.y += 24; // step down

        // If invaders reach near the player or the barricades
        if (e.y + e.height > player.y - 10) {
          bottomReached = true;
        }
      }

      if (bottomReached) {
        // Trigger game over
        handleCollisionWithPlayer();
      }
    }

    // Normal enemies shoot individual yolk blobs
    const shootChance = (0.005 + waveRef.current * 0.001) * (difficulty === 'easy' ? 0.6 : difficulty === 'medium' ? 1.0 : 1.4);
    for (let i = 0; i < enemiesRef.current.length; i++) {
      const e = enemiesRef.current[i];
      if (e.type === 'boss') continue;

      e.shootCooldown--;
      if (e.shootCooldown <= 0 && Math.random() < shootChance) {
        e.shootCooldown = 150 + Math.random() * 200;

        const isHalfBoiled = e.type === 'half-cooked';
        bulletsRef.current.push({
          id: `bullet-enemy-${e.id}-${Date.now()}`,
          x: e.x + e.width / 2 - 2,
          y: e.y + e.height,
          width: isHalfBoiled ? 6 : 4,
          height: isHalfBoiled ? 12 : 8,
          vx: isHalfBoiled ? (Math.random() - 0.5) * 1.5 : 0,
          vy: isHalfBoiled ? 4.5 : 4.0,
          isPlayerBullet: false,
          weaponType: isHalfBoiled ? 'egg-yolk' : 'egg-droplet',
          damage: 1,
          color: isHalfBoiled ? '#f59e0b' : '#ffffff', // Yellow yolk vs White yolk
        });
      }
    }

    // 9. COLLISION MATRIX DETECTIONS
    // A: Player bullets vs. Enemies
    for (let bIdx = bulletsRef.current.length - 1; bIdx >= 0; bIdx--) {
      const b = bulletsRef.current[bIdx];
      if (!b.isPlayerBullet) continue;

      let bulletDeactivated = false;

      for (let eIdx = enemiesRef.current.length - 1; eIdx >= 0; eIdx--) {
        const e = enemiesRef.current[eIdx];

        if (
          b.x < e.x + e.width &&
          b.x + b.width > e.x &&
          b.y < e.y + e.height &&
          b.y + b.height > e.y
        ) {
          // Bullet Hit!
          e.hp -= b.damage;

          // Split Twin egg mechanics:
          if (e.type === 'twin' && e.hp > 0) {
            // Egg white is damaged, spawn yolk drop particles when wincing
            createExplosionParticles(e.x + e.width / 2, e.y + e.height / 2, '#f6c101', 8);
          } else {
            createExplosionParticles(
              e.x + e.width / 2,
              e.y + e.height / 2,
              e.type === 'hard-cooked' ? '#eaeaea' : '#fab501',
              12
            );
          }

          // Kill enemy or handle double splitting
          if (e.hp <= 0) {
            sounds.playExplosion(e.type);
            statsRef.current.eggsPoached += 1;

            // Trigger beautiful yolk splashing effect!
            createYolkSplashEffect(e.x + e.width / 2, e.y + e.height / 2, e.type === 'boss' ? 55 : 22);

            let finalScoreGain = e.scoreValue;
            // Combo modifier extra score!
            if (player.combo > 0) {
              finalScoreGain += Math.floor(player.combo * 15);
            }

            player.score += finalScoreGain;
            setScore(player.score);
            updateHighScore(player.score);

            // Accumulate combo points!
            player.combo += 1;
            player.comboTimer = 180; // 3 seconds window
            setCombo(player.combo);
            if (player.combo > statsRef.current.maxCombo) {
              statsRef.current.maxCombo = player.combo;
            }

            // Trigger Power-Up drop math (5% chance standard, 25% on twins/hard, 100% on bosses)
            let dropChance = 0.06;
            if (e.type === 'hard-cooked') dropChance = 0.16;
            if (e.type === 'twin') dropChance = 0.22;
            if (e.type === 'boss') dropChance = 1.0;

            if (Math.random() < dropChance || e.type === 'boss') {
              // Only drop salt-pepper and hearts (life) as requested by the user
              const rolls = ['salt-pepper', 'life'];
              const chosenType = rolls[Math.floor(Math.random() * rolls.length)] as any;
              
              powerUpsRef.current.push({
                id: `pw-${e.id}-${Date.now()}`,
                x: e.x + e.width / 2 - 8,
                y: e.y + e.height / 2,
                width: 18,
                height: 24,
                type: chosenType,
                vy: 2.2,
              });
            }

            // EXCLUSIVE Splitting mechanic of 'twin' eggs (Splits into 2 twin-children!)
            if (e.type === 'twin') {
              enemiesRef.current.splice(eIdx, 1);

              // Spawn twin child #1 going diag-left
              enemiesRef.current.push({
                id: `twin-c1-${e.id}`,
                x: e.x - 10,
                y: e.y + 10,
                width: 24,
                height: 24,
                type: 'twin-child',
                hp: 1,
                maxHp: 1,
                scoreValue: 100,
                frame: 0,
                animTimer: 0,
                direction: -1,
                shootCooldown: 100 + Math.random() * 100,
              });

              // Spawn twin child #2 going diag-right
              enemiesRef.current.push({
                id: `twin-c2-${e.id}`,
                x: e.x + 20,
                y: e.y + 10,
                width: 24,
                height: 24,
                type: 'twin-child',
                hp: 1,
                maxHp: 1,
                scoreValue: 100,
                frame: 10,
                animTimer: 0,
                direction: 1,
                shootCooldown: 100 + Math.random() * 100,
              });
            } else {
              // Delete Enemy
              if (e.type === 'boss') {
                statsRef.current.bossesDefeated += 1;
                setBossHp(null);
                // Big satisfying explosion of boss
                createExplosionParticles(e.x + e.width / 2, e.y + e.height / 2, '#ffffff', 40);
                createExplosionParticles(e.x + e.width / 2, e.y + e.height / 2, '#fbbf24', 40);
                enemiesRef.current = []; // Wipe everything out when boss dies!
              } else {
                enemiesRef.current.splice(eIdx, 1);
              }
            }
          }

          // Boss specific hp hook
          if (e.type === 'boss') {
            setBossHp(Math.max(0, e.hp));
          }

          // Let Ketchup laser pierce completely, other weapons consume bullet
          if (b.weaponType !== 'ketchup') {
            bulletDeactivated = true;
          }
          break; // break inner enemy loop for this bullet
        }
      }

      if (bulletDeactivated) {
        bulletsRef.current.splice(bIdx, 1);
      }
    }

    // B: Enemy bullets vs. Player
    for (let bIdx = bulletsRef.current.length - 1; bIdx >= 0; bIdx--) {
      const b = bulletsRef.current[bIdx];
      if (b.isPlayerBullet) continue;

      if (
        b.x < player.x + player.width &&
        b.x + b.width > player.x &&
        b.y < player.y + player.height &&
        b.y + b.height > player.y
      ) {
        // Player hit!
        bulletsRef.current.splice(bIdx, 1);
        handleCollisionWithPlayer();
      }
    }

    // C: Bullets vs Destructible Toast Barriers (Barricades)
    for (let bIdx = bulletsRef.current.length - 1; bIdx >= 0; bIdx--) {
      const b = bulletsRef.current[bIdx];
      let bulletConsumed = false;

      for (let barIdx = 0; barIdx < barriersRef.current.length; barIdx++) {
        const barrier = barriersRef.current[barIdx];

        // Core intersection box check with Toast
        if (
          b.x < barrier.x + barrier.width &&
          b.x + b.width > barrier.x &&
          b.y < barrier.y + barrier.height &&
          b.y + b.height > barrier.y
        ) {
          // Bullet is over the Toast! Let find the precise sub-block grid pixel
          const relativeX = b.x - barrier.x;
          const relativeY = b.y - barrier.y;

          const blockWidth = barrier.width / barrier.cols;
          const blockHeight = barrier.height / barrier.rows;

          const targetCol = Math.floor(relativeX / blockWidth);
          const targetRow = Math.floor(relativeY / blockHeight);

          // Boundaries checking for exact block index
          if (
            targetCol >= 0 &&
            targetCol < barrier.cols &&
            targetRow >= 0 &&
            targetRow < barrier.rows
          ) {
            // Find active cell block. If bullet is player's heading up, look from bottom. If enemy bullet heading down, look from top.
            // But checking the exact hit coordinate yields highly visual precision.
            const cellVal = barrier.blocks[targetRow] ? barrier.blocks[targetRow][targetCol] : 0;

            if (cellVal > 0) {
              // Decrement Toast health! Crumbs disintegrating
              barrier.blocks[targetRow][targetCol] = Math.max(0, cellVal - b.damage);
              createExplosionParticles(b.x + b.width / 2, b.y, '#f5d0a9', 4, 'square'); // toast crumb debris!

              if (b.weaponType !== 'ketchup') {
                bulletConsumed = true;
              }
              break;
            }
          }
        }
      }

      if (bulletConsumed) {
        bulletsRef.current.splice(bIdx, 1);
      }
    }

    // D: Twin-children diagonal rebound bounds check
    for (let i = 0; i < enemiesRef.current.length; i++) {
      const e = enemiesRef.current[i];
      if (e.type === 'twin-child') {
        e.x += e.direction * 1.5;
        if (e.x < 15 || e.x + e.width > GAME_WIDTH - 15) {
          e.direction = -e.direction; // rebound!
        }
      }
    }

    // 10. Win & Defeat check states
    if (enemiesRef.current.length === 0 && !isTransitioningRef.current) {
      isTransitioningRef.current = true;
      // Cleared entire wave!
      setTimeout(() => {
        if (gameState !== 'playing') return;
        sounds.playVictory();
        const nextWave = waveRef.current + 1;
        waveRef.current = nextWave;
        setWave(nextWave);
        spawnWave(nextWave);
        // Regenerate partially eaten Toast barriers on every boss victory!
        if ((nextWave - 1) % 5 === 0) {
          initBarriers();
        }
        isTransitioningRef.current = false;
      }, 1500);
    }

    // 11. Update Particles
    for (let i = particlesRef.current.length - 1; i >= 0; i--) {
      const p = particlesRef.current[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= p.decay;

      if (p.alpha <= 0) {
        particlesRef.current.splice(i, 1);
      }
    }
  };

  const handleCollisionWithPlayer = () => {
    if (invincibilityFrames.current > 0) return; // Immune

    const player = playerRef.current;
    sounds.playPlayerHit();

    player.lives -= 1;
    player.combo = 0;
    player.comboTimer = 0;
    setCombo(0);
    setLives(player.lives);
    screenShake.current = 15; // Tremor

    // Wipe current weapon, reset to toothpick
    player.weaponType = 'normal';
    setActiveWeapon('normal');

    // Shield flash immunity
    invincibilityFrames.current = 100; // ~1.6s

    // Red bloody blast
    createExplosionParticles(player.x + player.width / 2, player.y + 15, '#deb887', 20);

    if (player.lives <= 0) {
      // GAME OVER STATE
      sounds.playGameOver();
      setGameState('gameover');
      setGameStats({ ...statsRef.current });
    }
  };

  // HTML5 Screen render paint
  const renderGame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const player = playerRef.current;

    // Apply screen shake displacement
    ctx.save();
    if (screenShake.current > 0) {
      const dx = (Math.random() - 0.5) * screenShake.current;
      const dy = (Math.random() - 0.5) * screenShake.current;
      ctx.translate(dx, dy);
    }

    // 1. CLEAR CANVAS - Beautiful Clean Pure White background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // 2. RENDER BARRIERS (Destructible Toast slices!)
    barriersRef.current.forEach(barrier => {
      const blockWidth = barrier.width / barrier.cols;
      const blockHeight = barrier.height / barrier.rows;

      ctx.save();
      // Draw outer soft glow of toast
      ctx.shadowColor = 'rgba(120, 53, 4, 0.25)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;

      for (let r = 0; r < barrier.rows; r++) {
        for (let c = 0; c < barrier.cols; c++) {
          const hp = barrier.blocks[r][c];
          if (hp <= 0) continue;

          const bX = barrier.x + c * blockWidth;
          const bY = barrier.y + r * blockHeight;

          // Render crumb block coloring based on health
          let fillStyle = '#f6d5a1'; // Healthy warm dough
          let strokeStyle = '#92400e'; // Crust border brown

          if (hp === 2) {
            fillStyle = '#e8be83'; // slightly chewed crumb color
            strokeStyle = '#78350f';
          } else if (hp === 1) {
            fillStyle = '#d9a25b'; // crumbling toasted cell
            strokeStyle = 'rgba(146, 64, 14, 0.5)';
          }

          // Toast Outer crust rows coloring
          const isCrust = r === 0 || r === barrier.rows - 1 || c === 0 || c === barrier.cols - 1;
          if (isCrust && hp === 3) {
            fillStyle = '#b45309'; // Rich dark baked toast crust
          }

          ctx.fillStyle = fillStyle;
          ctx.fillRect(bX + 0.5, bY + 0.5, blockWidth - 0.7, blockHeight - 0.7);

          // Tiny crispy details inside toast
          if (hp === 3 && Math.sin(r * 5 + c) > 0.4) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.fillRect(bX + 1.5, bY + 1.5, blockWidth / 3, blockHeight / 3);
          }
        }
      }
      ctx.restore();
    });

    // 3. RENDER POWER-UPS (Cute ketchup, soy, salt bottle containers)
    powerUpsRef.current.forEach(p => {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.15)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;

      const px = p.x;
      const py = p.y;
      const w = p.width;
      const h = p.height;

      // Draw cute drop animation hover wiggles
      ctx.translate(px + w / 2, py + h / 2);
      ctx.rotate(Math.sin(Date.now() / 150) * 0.1);
      ctx.translate(-(px + w / 2), -(py + h / 2));

      if (p.type === 'salt-pepper') {
        // Draw Grey Pepper Shaker
        ctx.fillStyle = '#b5b5b5';
        ctx.fillRect(px + 3, py + 8, w - 6, h - 8); // body
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + 4, py + 10, w - 8, h - 14); // glass fill
        ctx.fillStyle = '#4b5563';
        ctx.fillRect(px + 1, py, w - 2, 8); // metal shaker cap with details
        ctx.fillStyle = '#000000';
        ctx.fillRect(px + w / 2 - 2, py + 2, 4, 1); // nozzle holes
      } else if (p.type === 'soy-sauce') {
        // Draw Classic Red cap soy sauce bottle
        ctx.fillStyle = '#1e1b18';
        ctx.fillRect(px + 2, py + 8, w - 4, h - 8); // body container
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(px + w / 2 - 5, py + 8);
        ctx.lineTo(px + w / 2 + 5, py + 8);
        ctx.lineTo(px + w / 2 + 3, py);
        ctx.lineTo(px + w / 2 - 3, py);
        ctx.closePath();
        ctx.fill(); // iconic nozzle cap
        ctx.fillStyle = '#deb887';
        ctx.fillRect(px + 4, py + 12, w - 8, 4); // Label belt
      } else if (p.type === 'ketchup') {
        // Squeeze Ketchup red bottle
        ctx.fillStyle = '#dc2626'; // Red
        ctx.fillRect(px + 2, py + 8, w - 4, h - 8); // squeeze body
        ctx.fillStyle = '#fbbf24'; // Yellow label
        ctx.fillRect(px + 3, py + 11, w - 6, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + w / 2 - 2, py, 4, 8); // nozzle cap
      } else if (p.type === 'life') {
        // Extra heart egg yolk!
        ctx.fillStyle = '#fb923c'; // beautiful yolk orange
        ctx.beginPath();
        ctx.arc(px + w / 2 - 4, py + h / 2 - 1, 6, 0, Math.PI * 2);
        ctx.arc(px + w / 2 + 4, py + h / 2 - 1, 6, 0, Math.PI * 2);
        ctx.arc(px + w / 2, py + h / 2 + 4, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px + w / 2 - 3, py + h / 2 - 3, 2, 0, Math.PI * 2);
        ctx.fill(); // highlight shiny yolk spot!
      }

      ctx.restore();
    });

    // 4. RENDER BULLETS
    bulletsRef.current.forEach(b => {
      ctx.save();
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = b.isPlayerBullet ? 5 : 2;

      if (b.weaponType === 'normal') {
        const bx = b.x;
        const by = b.y;
        const bw = b.width;
        const bh = b.height;

        ctx.save();
        // 1. Shadow for depth
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 2;

        // 2. Linear Wood Gradient body
        const woodGrd = ctx.createLinearGradient(bx, by, bx + bw, by);
        woodGrd.addColorStop(0, '#be9464');
        woodGrd.addColorStop(0.4, '#fdecd5');
        woodGrd.addColorStop(0.7, '#e6be91');
        woodGrd.addColorStop(1, '#9e7345');
        ctx.fillStyle = woodGrd;

        // Needle shape path (tapered top)
        ctx.beginPath();
        ctx.moveTo(bx + bw / 2, by); // sharp point top
        ctx.quadraticCurveTo(bx + bw - 0.2, by + bh / 5, bx + bw, by + bh / 4); // taper
        ctx.lineTo(bx + bw, by + bh - 6); // straight side
        ctx.quadraticCurveTo(bx + bw / 2 + 1, by + bh, bx + bw / 2, by + bh); // slightly tapered bottom tip
        ctx.quadraticCurveTo(bx + 1, by + bh, bx, by + bh - 6); // bottom left
        ctx.lineTo(bx, by + bh / 4); // straight side left
        ctx.quadraticCurveTo(bx + 0.2, by + bh / 5, bx + bw / 2, by); // taper top-left
        ctx.closePath();
        ctx.fill();

        // 3. Crisp wooden outline to make it pop perfectly against white egg whites
        ctx.strokeStyle = '#4e3314';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 4. Iconic green ornamental band near the end (classic for Japanese toothpicks!)
        ctx.fillStyle = '#059669'; // Emerald green
        ctx.fillRect(bx + 0.5, by + bh - 14, bw - 1, 3);

        // 5. Wood concentric groove rings
        ctx.strokeStyle = '#624018';
        ctx.lineWidth = 1;
        // Groove ring 1
        ctx.beginPath();
        ctx.moveTo(bx + 0.5, by + bh - 11);
        ctx.lineTo(bx + bw - 0.5, by + bh - 11);
        ctx.stroke();
        // Groove ring 2
        ctx.beginPath();
        ctx.moveTo(bx + 0.5, by + bh - 8);
        ctx.lineTo(bx + bw - 0.5, by + bh - 8);
        ctx.stroke();

        ctx.restore();
      } else if (b.weaponType === 'salt-pepper') {
        ctx.fillRect(b.x, b.y, b.width, b.height);
      } else if (b.weaponType === 'ketchup') {
        // Thick sausage / ketchup splash teardrop
        ctx.beginPath();
        ctx.arc(b.x + b.width / 2, b.y + b.width / 2, b.width / 2, Math.PI, 0, false);
        ctx.lineTo(b.x + b.width / 2, b.y + b.height);
        ctx.lineTo(b.x, b.y + b.width / 2);
        ctx.closePath();
        ctx.fill();
      } else if (b.weaponType === 'egg-yolk') {
        // Thick yellow yolk drip bullet
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(b.x + b.width / 2, b.y + b.height / 2, b.width / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(b.x + 2, b.y + 2, 2, 2); // gloss
      } else {
        ctx.fillRect(b.x, b.y, b.width, b.height);
      }
      ctx.restore();
    });

    // 5. RENDER ENEMIES
    enemiesRef.current.forEach(e => {
      const ex = e.x;
      const ey = e.y;
      const w = e.width;
      const h = e.height;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.12)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;

      // Squishy organic egg wiggle ratio
      const wiggleAmt = 0.05 * Math.sin((Date.now() / 150) + e.frame);
      const scaleX = 1 + wiggleAmt;
      const scaleY = 1 - wiggleAmt;

      // Anchor translate to enemy center
      ctx.translate(ex + w / 2, ey + h / 2);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-(ex + w / 2), -(ey + h / 2));

      if (e.type === 'boss') {
        // Giant Boss Fried Egg (Mega fried egg!)
        // Egg White
        ctx.fillStyle = '#fbfbfb';
        ctx.beginPath();
        ctx.moveTo(ex + 10, ey + 40);
        ctx.bezierCurveTo(ex - 20, ey + 80, ex + 30, ey + 130, ex + 100, ey + 120);
        ctx.bezierCurveTo(ex + 150, ey + 130, ex + 220, ey + 90, ex + 190, ey + 50);
        ctx.bezierCurveTo(ex + 210, ey + 10, ex + 120, ey - 10, ex + 100, ey + 10);
        ctx.bezierCurveTo(ex + 50, ey - 5, ex + 20, ey + 10, ex + 10, ey + 40);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Giant Double yolk centers
        ctx.shadowColor = 'rgba(217, 119, 6, 0.4)';
        ctx.shadowBlur = 10;

        // Big Yolk Left
        ctx.fillStyle = '#fb923c'; // Rich orange-yellow
        ctx.beginPath();
        ctx.arc(ex + 70 + Math.sin(Date.now() / 200) * 2, ey + 60, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + 62, ey + 52, 7, 0, Math.PI * 2);
        ctx.fill();

        // Big Yolk Right
        ctx.fillStyle = '#f59e0b'; // Slightly varying shade
        ctx.beginPath();
        ctx.arc(ex + 130 + Math.cos(Date.now() / 200) * 2, ey + 60, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + 122, ey + 52, 7, 0, Math.PI * 2);
        ctx.fill();

        // Angry/Funny Boss Eyes on Yolk
        ctx.fillStyle = '#000000';
        ctx.lineWidth = 3;
        // Left eye brows
        ctx.beginPath();
        ctx.moveTo(ex + 58, ey + 42);
        ctx.lineTo(ex + 74, ey + 48);
        ctx.stroke();
        // Right eye brows
        ctx.beginPath();
        ctx.moveTo(ex + 142, ey + 42);
        ctx.lineTo(ex + 126, ey + 48);
        ctx.stroke();

        // Boss Crown (he thinks he's gourmet restaurant quality)
        ctx.fillStyle = '#eab308'; // Gold crown
        ctx.beginPath();
        ctx.moveTo(ex + w / 2 - 25, ey + 5);
        ctx.lineTo(ex + w / 2 - 35, ey - 15);
        ctx.lineTo(ex + w / 2 - 12, ey - 5);
        ctx.lineTo(ex + w / 2, ey - 28); // centerpiece point
        ctx.lineTo(ex + w / 2 + 12, ey - 5);
        ctx.lineTo(ex + w / 2 + 35, ey - 15);
        ctx.lineTo(ex + w / 2 + 25, ey + 5);
        ctx.closePath();
        ctx.fill();

        // Soy sauce drizzle marks on egg white
        ctx.strokeStyle = '#431407'; // Soy sauce color
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ex + 30, ey + 30);
        ctx.quadraticCurveTo(ex + 50, ey + 15, ex + 70, ey + 25);
        ctx.stroke();
      } else if (e.type === 'normal') {
        // Standard Fried Egg - scaled nicely
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.45, 0, Math.PI * 2);
        ctx.arc(ex + w * 0.22, ey + h / 2 - 2, w * 0.3, 0, Math.PI * 2);
        ctx.arc(ex + w - w * 0.22, ey + h / 2 + 2, w * 0.33, 0, Math.PI * 2);
        ctx.fill();

        // Slight border for white backgrounds
        ctx.strokeStyle = '#f1f1f1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.45, 0, Math.PI * 2);
        ctx.stroke();

        // Golden Yolk
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.27, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + w / 2 - w * 0.08, ey + h / 2 - h * 0.08, w * 0.08, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'half-cooked') {
        // Half-cooked runny fried egg - scaled nicely
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h * 0.38, w * 0.4, 0, Math.PI * 2);
        ctx.arc(ex + w * 0.27, ey + h * 0.55, w * 0.27, 0, Math.PI * 2);
        ctx.arc(ex + w - w * 0.27, ey + h * 0.6, w * 0.27, 0, Math.PI * 2);
        ctx.fill();

        // Slight border for white backgrounds
        ctx.strokeStyle = '#f1f1f1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h * 0.38, w * 0.4, 0, Math.PI * 2);
        ctx.stroke();

        // Runny bulb yolk extending downwards
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h * 0.5, w * 0.27, 0, Math.PI * 2);
        ctx.fill();
        // runny drip
        const dripY = ey + h * 0.7 + Math.sin(Date.now() / 100) * 3;
        ctx.fillRect(ex + w / 2 - w * 0.08, ey + h * 0.5, w * 0.16, dripY - (ey + h * 0.5));
        ctx.beginPath();
        ctx.arc(ex + w / 2, dripY, w * 0.11, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + w / 2 - w * 0.05, ey + h * 0.42, w * 0.07, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'hard-cooked') {
        // Hard-cooked solid double plate egg white, yolk has grey ring - scaled nicely
        ctx.fillStyle = '#ededed';
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.44, 0, Math.PI * 2);
        ctx.fill();

        // Tougher grey outer border shell armor
        ctx.strokeStyle = '#d1d5db';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.47, 0, Math.PI * 2);
        ctx.stroke();

        // Greyish yellow yolk characteristic of hard boiled egg
        ctx.fillStyle = '#a1a1aa'; // sulfur ring gray-green
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.28, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#dfb830'; // yellow core
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.22, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + w / 2 - w * 0.05, ey + h / 2 - h * 0.05, w * 0.04, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'twin') {
        // Twin yolk monster - scaled nicely
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + w * 0.25, ey + h / 2, w * 0.22, 0, Math.PI * 2);
        ctx.arc(ex + w * 0.75, ey + h / 2, w * 0.22, 0, Math.PI * 2);
        ctx.fillRect(ex + w * 0.25, ey + h / 2 - w * 0.22, w * 0.5, w * 0.44);
        ctx.fill();

        // Slight border for white backgrounds
        ctx.strokeStyle = '#f1f1f1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ex + w * 0.25, ey + h / 2, w * 0.22, 0, Math.PI * 2);
        ctx.stroke();

        // Yolk Left
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(ex + w * 0.25, ey + h / 2, w * 0.12, 0, Math.PI * 2);
        ctx.fill();

        // Yolk Right
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(ex + w * 0.75, ey + h / 2, w * 0.12, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + w * 0.21, ey + h / 2 - h * 0.05, w * 0.04, 0, Math.PI * 2);
        ctx.arc(ex + w * 0.71, ey + h / 2 - h * 0.05, w * 0.04, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'twin-child') {
        // Small single yolk flying baby egg after twin splits - scaled nicely
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.3, 0, Math.PI * 2);
        ctx.fill();

        // Slight border
        ctx.strokeStyle = '#f1f1f1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.3, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(ex + w / 2, ey + h / 2, w * 0.17, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    });

    // 6. RENDER PARTICLES
    particlesRef.current.forEach(p => {
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;

      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'square') {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.shape === 'line') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 2, p.y + p.vy * 2);
        ctx.stroke();
      }
      ctx.restore();
    });

    // 7. RENDER PLAYER (Toothpick Container - 爪楊枝入れ!)
    ctx.save();
    if (invincibilityFrames.current > 0 && Math.floor(invincibilityFrames.current / 4) % 2 === 0) {
      // Flints / flashes opacity
      ctx.globalAlpha = 0.35;
    }

    const px = player.x;
    const py = player.y;
    const pw = player.width;
    const ph = player.height;

    // Soft drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;

    // Under-the-hood design: Draw the individual toothpicks inside first
    // So they look layered and visible inside the semi-transparent canister
    const bodyY = py + 14;
    const bodyH = ph - 14;

    // Draw 4-5 toothpicks sticking out of the container
    for (let i = 0; i < 5; i++) {
      const tx = px + 6 + i * 6.5;
      const ty = py + 2 + Math.sin(i * 1.6) * 3.5; // slight height variations
      const tw = 4;
      const th = ph - 6 - (ty - py);

      ctx.save();
      // Draw toothpick gradient
      const tGrd = ctx.createLinearGradient(tx, ty, tx + tw, ty);
      tGrd.addColorStop(0, '#c69c6d');
      tGrd.addColorStop(0.5, '#f5e0c3');
      tGrd.addColorStop(1, '#a67c52');
      ctx.fillStyle = tGrd;

      // Draw toothpick path (pointed top)
      ctx.beginPath();
      ctx.moveTo(tx + tw / 2, ty);
      ctx.lineTo(tx + tw, ty + 6);
      ctx.lineTo(tx + tw, ty + th);
      ctx.lineTo(tx, ty + th);
      ctx.lineTo(tx, ty + 6);
      ctx.closePath();
      ctx.fill();

      // Groove styling near top
      ctx.strokeStyle = '#85582a';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty + 10);
      ctx.lineTo(tx + tw, ty + 10);
      ctx.stroke();
      ctx.restore();
    }

    // Now draw the semi-transparent glassy/acrylic container body over the toothpicks
    const containerGrd = ctx.createLinearGradient(px, py, px + pw, py);
    containerGrd.addColorStop(0, 'rgba(3, 105, 161, 0.82)');  // Clear oceanic blue glass
    containerGrd.addColorStop(0.3, 'rgba(56, 189, 248, 0.72)'); // Highlight blue reflection
    containerGrd.addColorStop(0.7, 'rgba(14, 165, 233, 0.82)'); 
    containerGrd.addColorStop(1, 'rgba(2, 132, 199, 0.88)');  // Shaded blue edge

    ctx.fillStyle = containerGrd;
    
    // Draw rounded-corner bottom flask/cup container body
    ctx.beginPath();
    ctx.moveTo(px + 4, bodyY);
    ctx.lineTo(px + pw - 4, bodyY);
    ctx.quadraticCurveTo(px + pw, bodyY, px + pw, bodyY + 4);
    ctx.lineTo(px + pw, py + ph - 6);
    ctx.quadraticCurveTo(px + pw, py + ph, px + pw - 6, py + ph);
    ctx.lineTo(px + 6, py + ph);
    ctx.quadraticCurveTo(px, py + ph, px, py + ph - 6);
    ctx.lineTo(px, bodyY + 4);
    ctx.quadraticCurveTo(px, bodyY, px + 4, bodyY);
    ctx.closePath();
    ctx.fill();

    // Bold classic "詰替・爪楊枝" style red/white banner label on the cylinder
    ctx.fillStyle = '#dc2626'; // Vibrant Red band
    ctx.fillRect(px + 2, bodyY + 10, pw - 4, 10);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('爪楊枝', px + pw / 2, bodyY + 17);

    // Subtle glass reflection highlight streak down the left
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.moveTo(px + 3, bodyY + 2);
    ctx.lineTo(px + 8, bodyY + 2);
    ctx.lineTo(px + 5, py + ph - 4);
    ctx.lineTo(px + 2, py + ph - 4);
    ctx.closePath();
    ctx.fill();

    // Powerup weapon overlay ring aura
    if (activeWeapon !== 'normal') {
      ctx.strokeStyle = activeWeapon === 'ketchup' ? '#ef4444' : activeWeapon === 'soy-sauce' ? '#5c1700' : '#4b5563';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px + pw / 2, py + ph / 2, pw * 0.9, 0, Math.PI * 2);
      ctx.stroke();

      // Dynamic revolving energy orb indicator
      const angle = Date.now() / 150;
      ctx.fillStyle = activeWeapon === 'ketchup' ? '#f87171' : activeWeapon === 'soy-sauce' ? '#f43f5e' : '#ffffff';
      ctx.beginPath();
      ctx.arc(px + pw / 2 + Math.cos(angle) * (pw * 0.9), py + ph / 2 + Math.sin(angle) * (pw * 0.9), 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    ctx.restore(); // final end save-shake displacement
  };

  // Main active interval frame driver
  useEffect(() => {
    let animId: number;

    const gameTick = () => {
      updateGame();
      renderGame();
      animId = requestAnimationFrame(gameTick);
    };

    if (gameState === 'playing') {
      animId = requestAnimationFrame(gameTick);
    } else {
      // Just render the state normally
      renderGame();
    }

    return () => cancelAnimationFrame(animId);
  }, [gameState, difficulty, autoFire]);

  // Handle initialization on mount and level loading
  useEffect(() => {
    initGame();
  }, [difficulty]);

  return (
    <div id="game-container" className="flex flex-col items-center w-full max-w-4xl px-4 mx-auto select-none">
      {/* 2. CHOSEN RETRO GAME CANVAS FRAME */}
      <div id="canvas-card" className="relative w-full max-w-[420px] sm:max-w-[500px] aspect-[6/7] max-h-[48vh] sm:max-h-[52vh] rounded-2xl overflow-hidden shadow-2xl border-4 border-neutral-900 bg-neutral-950 flex items-center justify-center animate-fade-in">
        <canvas
          id="retro-canvas"
          ref={canvasRef}
          width={GAME_WIDTH}
          height={GAME_HEIGHT}
          className={`w-full h-full object-contain transition-all ${crtFilter ? 'brightness-105 saturate-110 [image-rendering:pixelated]' : ''}`}
          style={{
            filter: crtFilter ? 'contrast(1.05) brightness(1.05)' : 'none',
          }}
          onPointerDown={() => {
            sounds.playClick();
            isMouseDown.current = true;
          }}
          onPointerUp={() => {
            isMouseDown.current = false;
          }}
          onPointerLeave={() => {
            mouseX.current = null;
            isMouseDown.current = false;
          }}
          onPointerMove={(e) => handleCanvasPointer(e.clientX, e.currentTarget)}
          onTouchStart={(e) => {
            if (e.touches && e.touches[0]) {
              isMouseDown.current = true;
              handleCanvasPointer(e.touches[0].clientX, e.currentTarget);
            }
          }}
          onTouchMove={(e) => {
            if (e.touches && e.touches[0]) {
              handleCanvasPointer(e.touches[0].clientX, e.currentTarget);
            }
          }}
          onTouchEnd={() => {
            mouseX.current = null;
            isMouseDown.current = false;
          }}
        />

        {/* Floating Player Lives and Score Indicator - Top Right */}
        {gameState === 'playing' && (
          <div id="hud-right-overlay" className="absolute top-3 right-3 bg-neutral-950/90 backdrop-blur-md rounded-xl p-2 border border-neutral-800 flex flex-col items-end gap-1 shadow-lg z-10 transition-all select-none">
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-mono font-bold text-neutral-400 tracking-wider">LIVES</span>
              <div className="flex gap-1 h-3.5 items-center">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`w-1 h-3 rounded-sm transition-all duration-300 ${
                      idx < lives
                        ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 opacity-100 scale-100 drop-shadow-[0_1px_2px_rgba(251,191,36,0.5)]'
                        : 'bg-neutral-800 opacity-20 scale-90'
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs font-mono text-amber-400 font-extrabold ml-0.5">x{lives}</span>
            </div>
            <div className="text-[10px] font-mono text-neutral-500 flex items-center gap-1.5 mt-0.5 leading-none">
              <span className="text-[8px] tracking-wider text-neutral-400 font-bold">SCORE</span>
              <span className="text-xs text-rose-400 font-black">{score.toLocaleString()}</span>
            </div>
          </div>
        )}

        {/* Floating Wave/Stage Indicator - Top Left */}
        {gameState === 'playing' && (
          <div id="hud-left-overlay" className="absolute top-3 left-3 bg-neutral-950/90 backdrop-blur-md rounded-xl px-2.5 py-1.5 border border-neutral-800 flex items-center gap-1.5 shadow-lg z-10 select-none">
            <span className="text-[9px] font-mono font-bold text-neutral-400 tracking-wider">WAVE</span>
            <span className="text-xs font-mono text-teal-400 font-black">{wave}</span>
          </div>
        )}

        {/* Dynamic Scanline Overlay */}
        {crtFilter && (
          <div id="scanline-overlay" className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,_transparent_0%,_rgba(0,0,0,0.25)_100%)] after:content-[''] after:absolute after:inset-0 after:bg-[linear-gradient(rgba(18,16,16,0)_50%,_rgba(0,0,0,0.18)_50%)] after:bg-[size:100%_4px]" />
        )}

        {/* A. Boss Health Bar Overlay */}
        {bossHp !== null && bossMaxHp !== null && gameState === 'playing' && (
          <div id="boss-hp-ring" className="absolute top-4 left-1/2 -translate-x-1/2 w-[80%] bg-neutral-950/80 backdrop-blur-md rounded-full px-4 py-1.5 border border-red-500/30 flex items-center gap-2 animate-bounce">
            <span className="text-[9px] font-mono font-bold text-red-500 uppercase tracking-widest animate-pulse">Boss:</span>
            <div className="flex-1 h-3 bg-neutral-900 rounded-full overflow-hidden border border-red-950">
              <div
                className="h-full bg-gradient-to-r from-red-600 via-orange-500 to-yellow-400 transition-all duration-100"
                style={{ width: `${(bossHp / bossMaxHp) * 100}%` }}
              />
            </div>
            <span className="text-[10px] font-mono text-red-400 font-bold">{bossHp}/{bossMaxHp}</span>
          </div>
        )}

        {/* B. Active Combo Toast Flash */}
        {combo > 1 && gameState === 'playing' && (
          <div
            id="combo-tag"
            className="absolute top-18 right-4 bg-orange-500 text-white font-mono font-black py-1 px-3 text-xs rounded-full shadow-lg flex items-center gap-1.5 animate-pulse"
          >
            <Star className="w-3.5 h-3.5 fill-current text-yellow-300" />
            <span>{combo} COMBO!</span>
          </div>
        )}

        {/* C. START SCREEN OVERLAY */}
        {gameState === 'start' && (
          <div id="start-overlay" className="absolute inset-0 bg-neutral-950/90 backdrop-blur-sm flex flex-col items-center justify-center text-center p-8 text-neutral-100">
            {/* Logo illustration */}
            <div className="relative mb-6 drop-shadow-[0_10px_20px_rgba(251,146,60,0.3)]">
              {/* Giant egg white container */}
              <div className="w-36 h-28 bg-white rounded-[40%_60%_70%_30%] relative rotate-3 shadow-md flex items-center justify-center">
                {/* yolk */}
                <div className="w-14 h-14 bg-orange-400 rounded-full absolute top-6 left-10 flex items-center justify-center animate-wiggle">
                  <div className="w-4 h-4 bg-white rounded-full absolute top-2 left-2 opacity-85" />
                  <div className="flex gap-1.5 mt-2">
                    <span className="text-[10px] font-bold text-black font-sans">⚔️</span>
                  </div>
                </div>
              </div>
              {/* Toothpick slash */}
              <div className="absolute top-10 left-0 w-44 h-2.5 bg-gradient-to-r from-amber-800 via-amber-200 to-amber-700 rounded-full rotate-45 border-r border-amber-900 shadow-md flex items-center justify-end">
                <span className="text-[8px] mr-1 text-black font-bold">▶</span>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-sans text-neutral-100 mb-2">
              目玉焼き <span className="text-orange-400">vs</span> 爪楊枝
              <div className="text-sm font-light tracking-widest text-neutral-400 mt-1 uppercase">Tabletop Egg Invaders</div>
            </h1>

            <p className="text-xs text-neutral-400 mb-8 max-w-md leading-relaxed">
              朝食のテーブルに目玉焼きのインベーダーが襲来！<br />
              キミは<span className="text-amber-300 font-bold">一本の爪楊枝</span>となり、調味料のパワーアップを駆使して立ち向かえ！
            </p>

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                sounds.playClick();
                setGameState('playing');
                initGame();
              }}
              onClick={(e) => {
                e.stopPropagation();
                sounds.playClick();
                setGameState('playing');
                initGame();
              }}
              className="group px-8 py-4 bg-orange-500 hover:bg-orange-600 active:transform active:scale-95 text-white font-bold rounded-2xl shadow-xl transition-all duration-200 hover:shadow-orange-500/20 flex items-center gap-3 text-base cursor-pointer z-50 pointer-events-auto"
            >
              <Play className="w-5 h-5 fill-current" />
              ゲームスタート
            </button>
          </div>
        )}

        {/* D. GAME OVER SCREEN OVERLAY */}
         {gameState === 'gameover' && (
          <div id="gameover-overlay" className="absolute inset-0 bg-neutral-950/95 backdrop-blur-sm flex flex-col items-center justify-center text-center p-4 sm:p-8 text-neutral-100 z-40 overflow-hidden">
            <h2 className="text-xl sm:text-3xl font-black text-rose-500 uppercase tracking-widest mb-1 sm:mb-2 animate-pulse leading-none">
              🍳 GAME OVER 🍳
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400 mb-2 sm:mb-4">爪楊枝が折れてしまった...</p>
 
            <div id="ending-stats" className="w-full max-w-[280px] sm:max-w-sm bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 sm:p-4 mb-3 sm:mb-6 text-left font-mono text-[10px] sm:text-xs text-neutral-300 space-y-1 sm:space-y-1.5 max-h-[160px] sm:max-h-none overflow-y-auto">
              <h3 className="text-center font-bold text-teal-400 mb-1.5 sm:mb-3 border-b border-neutral-800 pb-1 sm:pb-1.5 uppercase tracking-wider text-[9px] sm:text-[11px]">戦績レポート</h3>
              <div className="flex justify-between">
                <span>最終スコア:</span>
                <span className="text-rose-400 font-black">{score.toLocaleString()} 点</span>
              </div>
              <div className="flex justify-between">
                <span>最高ウェーブ:</span>
                <span className="text-teal-400 font-bold">Wave {wave}</span>
              </div>
              <div className="flex justify-between">
                <span>目玉焼き撃破数:</span>
                <span className="text-amber-400 font-bold">{gameStats.eggsPoached} 個</span>
              </div>
              <div className="flex justify-between">
                <span>ボス討伐数:</span>
                <span className="text-red-400 font-bold">{gameStats.bossesDefeated} 体</span>
              </div>
              <div className="flex justify-between">
                <span>調味料回収数:</span>
                <span className="text-green-400 font-bold">{gameStats.powerupsCollected} 回</span>
              </div>
              <div className="flex justify-between">
                <span>最大連続コンボ:</span>
                <span className="text-orange-400 font-bold">{gameStats.maxCombo} Combo</span>
              </div>
              <div className="flex justify-between">
                <span>爪楊枝発射数:</span>
                <span className="text-neutral-400">{gameStats.bulletsFired} 本</span>
              </div>
            </div>
 
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                sounds.playClick();
                setGameState('playing');
                initGame();
              }}
              onClick={(e) => {
                e.stopPropagation();
                sounds.playClick();
                setGameState('playing');
                initGame();
              }}
              className="px-6 py-2.5 sm:px-8 sm:py-3 text-xs sm:text-sm bg-orange-500 hover:bg-orange-600 active:scale-95 text-white font-bold rounded-xl sm:rounded-2xl shadow-lg transition-all flex items-center gap-2 cursor-pointer z-50 pointer-events-auto shrink-0 mb-1"
            >
              <RotateCcw className="w-4 h-4" />
              もう一度挑戦する
            </button>
          </div>
        )}
 
        {/* E. PAUSE SCREEN OVERLAY */}
        {gameState === 'paused' && (
          <div id="paused-overlay" className="absolute inset-0 bg-neutral-950/80 backdrop-blur-sm flex flex-col items-center justify-center text-center text-neutral-100 p-8 z-40">
            <h2 className="text-2xl font-bold uppercase tracking-widest text-teal-400 mb-4">
              PAUSED
            </h2>
            <p className="text-xs text-neutral-400 mb-6">ポーズ中。キーまたはボタンで再開します</p>
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                sounds.playClick();
                setGameState('playing');
              }}
              onClick={(e) => {
                e.stopPropagation();
                sounds.playClick();
                setGameState('playing');
              }}
              className="px-6 py-3 bg-teal-500 hover:bg-teal-600 text-white font-bold rounded-xl transition-all cursor-pointer z-50 pointer-events-auto"
            >
              ゲームを再開
            </button>
          </div>
        )}
      </div>
 
      {/* 3. ACTIVE WEAPON METER FOR SCREEN BOTTOM */}
      <div id="status-panel" className="w-full mt-3 bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-xl">
        <div className="flex flex-col justify-center gap-1 font-mono w-full">
          <div className="flex justify-between items-center text-[10px] text-neutral-500 uppercase tracking-widest">
            <span>装備調味料 (ACTIVE POWERUP)</span>
            {activeWeapon !== 'normal' && (
              <span className="text-teal-400 animate-pulse text-[9px]">BOOST POWER-UP ACTIVE</span>
            )}
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="py-1.5 px-3 min-w-[120px] rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] font-bold text-center capitalize flex items-center justify-center gap-1 text-neutral-200">
              {activeWeapon === 'normal' && <span className="text-amber-100/70">通常爪楊枝</span>}
              {activeWeapon === 'salt-pepper' && <span className="text-slate-300">塩コショウ 🧂</span>}
            </div>
            {/* Countdown energy bar */}
            <div className="flex-1 h-3 bg-neutral-950 rounded-full overflow-hidden border border-neutral-800">
              <div
                className={`h-full transition-all duration-100 ${
                  activeWeapon === 'normal'
                    ? 'w-full bg-neutral-800/40'
                    : 'bg-gradient-to-r from-teal-400 to-emerald-400 font-bold'
                }`}
                style={{ width: `${weaponTimerPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
