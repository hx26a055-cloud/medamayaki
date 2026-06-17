/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { WeaponType, EnemyType } from './types';

class SoundController {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  private init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setMute(mute: boolean) {
    this.muted = mute;
  }

  isMuted() {
    return this.muted;
  }

  private createNoiseBuffer(): AudioBuffer {
    if (!this.ctx) return {} as AudioBuffer;
    const bufferSize = this.ctx.sampleRate * 1.5; // 1.5 seconds budget
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  playShoot(type: WeaponType) {
    this.init();
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;

    if (type === 'normal') {
      // Short wooden tooth-pick snap ("tink")
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(1400, now + 0.05);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === 'salt-pepper') {
      // Wide noise burst - sound of spice dispenser ("sh-sh-tink")
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.exponentialRampToValueAtTime(100, now + 0.1);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2500, now);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.13);
    } else if (type === 'soy-sauce') {
      // Laser / splash beam whoosh
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.18);

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(160, now);
      osc2.frequency.exponentialRampToValueAtTime(610, now + 0.18);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.2);
      osc2.stop(now + 0.2);
    } else if (type === 'ketchup') {
      // Squeezed wet gloop laser ("squish-shwep")
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.25);

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.26);
    }
  }

  playExplosion(type: EnemyType) {
    this.init();
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer();

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (type === 'boss') {
      // Mighty splash-explosion of yolk and glass sauces!
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(300, now);
      filter.frequency.exponentialRampToValueAtTime(800, now + 0.3);
      filter.frequency.exponentialRampToValueAtTime(50, now + 1.2);

      gain.gain.setValueAtTime(0.4, now);
      gain.gain.linearRampToValueAtTime(0.3, now + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 1.3);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      // Add a shaking retro rumble oscillator
      const rumble = this.ctx.createOscillator();
      const rumbleGain = this.ctx.createGain();
      rumble.type = 'triangle';
      rumble.frequency.setValueAtTime(60, now);
      rumble.frequency.linearRampToValueAtTime(30, now + 0.8);
      rumbleGain.gain.setValueAtTime(0.3, now);
      rumbleGain.gain.exponentialRampToValueAtTime(0.01, now + 0.9);

      rumble.connect(rumbleGain);
      rumbleGain.connect(this.ctx.destination);

      rumble.start(now);
      rumble.stop(now + 0.9);
      noise.start(now);
      noise.stop(now + 1.3);
    } else {
      // Classic yolk pop and frying sizzling sound
      filter.type = 'bandpass';
      const centerFreq = type === 'half-cooked' ? 500 : 1200;
      filter.frequency.setValueAtTime(centerFreq, now);
      filter.frequency.exponentialRampToValueAtTime(type === 'half-cooked' ? 100 : 300, now + 0.4);

      const duration = type === 'twin' ? 0.5 : 0.35;
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      const pop = this.ctx.createOscillator();
      const popGain = this.ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(type === 'half-cooked' ? 150 : 250, now);
      pop.frequency.exponentialRampToValueAtTime(50, now + 0.15);
      popGain.gain.setValueAtTime(0.15, now);
      popGain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

      pop.connect(popGain);
      popGain.connect(this.ctx.destination);

      pop.start(now);
      pop.stop(now + 0.15);
      noise.start(now);
      noise.stop(now + duration);
    }
  }

  playPowerup() {
    this.init();
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    // Triumphant cooking ding! Upward scale notes: C5 -> E5 -> G5 -> C6
    const notes = [523.25, 659.25, 783.99, 1046.50];
    const itemDur = 0.08;

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * itemDur;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + itemDur * 1.5);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + itemDur * 2);
    });
  }

  playPlayerHit() {
    this.init();
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    // Sad breaking splinter sounds
    const osc = this.ctx.createOscillator();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer();

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.3);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);

    osc.connect(gain);
    noise.connect(filter);
    filter.connect(gain);

    gain.connect(this.ctx.destination);

    osc.start(now);
    noise.start(now);
    osc.stop(now + 0.45);
    noise.stop(now + 0.45);
  }

  playGameOver() {
    this.init();
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    // Downward sad minor melody
    const freqs = [392.00, 349.23, 311.13, 293.66, 261.63]; // G4, F4, Eb4, D4, C4
    const tempo = 0.2;

    freqs.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * tempo;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + tempo * 1.4);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + tempo * 1.5);
    });
  }

  playVictory() {
    this.init();
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    // Triumphant major scale melody: C5 -> E5 -> G5 -> C6 -> E6 -> G6
    const freqs = [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98];
    const tempo = 0.12;

    freqs.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * tempo;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + tempo * 1.8);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + tempo * 2);
    });
  }

  playClick() {
    this.init();
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.05);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.06);
  }
}

export const sounds = new SoundController();
