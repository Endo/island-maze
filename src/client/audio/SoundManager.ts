import { AnimalSpecies } from '../types';

export type MusicTrack = 'menu' | 'game' | 'ruins' | 'tribal';

type CustomAudioKey =
  | 'music-menu'
  | 'music-game'
  | 'music-ruins'
  | 'music-tribal'
  | 'fox'
  | 'cat'
  | 'capybara'
  | 'gem'
  | 'level-enter'
  | 'delete-swoosh'
  | 'victory'
  | 'splash'
  | 'click';

const CUSTOM_AUDIO_URLS: Record<CustomAudioKey, string> = {
  'music-menu': '/audio/music-menu.mp3',
  'music-game': '/audio/music-game.mp3',
  'music-ruins': '/audio/music-ruins.mp3',
  'music-tribal': '/audio/music-tribal.mp3',
  fox: '/audio/fox.mp3',
  cat: '/audio/cat.mp3',
  capybara: '/audio/capybara.mp3',
  gem: '/audio/gem.mp3',
  'level-enter': '/audio/level-enter.mp3',
  'delete-swoosh': '/audio/delete-swoosh.mp3',
  victory: '/audio/victory.mp3',
  splash: '/audio/splash.mp3',
  click: '/audio/click.mp3',
};

const PENTATONIC_WARM = [329.63, 349.23, 370.0, 392.0, 440.0] as const;
const BGM_VOLUME = 0.3;
const CUSTOM_SFX_VOLUME = 0.45;

export class SoundManager {
  sfxEnabled = true;
  musicEnabled = true;

  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unlocked = false;

  private availableOverrides = new Set<CustomAudioKey>();
  private probeStarted = false;

  private currentMusicTrack: MusicTrack = 'menu';
  private activeMusicUrl: string | null = null;
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmCache = new Map<string, HTMLAudioElement>();
  private fadeTimerId: number | null = null;
  private isPageHidden = false;

  constructor(initialSfx = true, initialMusic = true) {
    this.sfxEnabled = initialSfx;
    this.musicEnabled = initialMusic;
    if (typeof document !== 'undefined') {
      this.isPageHidden = document.hidden || document.visibilityState !== 'visible';
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      document.addEventListener('freeze', this.handlePageHide);
      document.addEventListener('resume', this.handlePageShow);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.handlePageHide);
      window.addEventListener('pageshow', this.handlePageShow);
    }
    this.probeCustomAudio();
  }

  private handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden || document.visibilityState !== 'visible') {
      this.pauseForBackground();
    } else {
      this.resumeFromBackground();
    }
  };

  private handlePageHide = (): void => {
    this.pauseForBackground();
  };

  private handlePageShow = (): void => {
    if (typeof document !== 'undefined' && (document.hidden || document.visibilityState !== 'visible')) {
      return;
    }
    this.resumeFromBackground();
  };

  private pauseForBackground(): void {
    this.isPageHidden = true;
    if (this.fadeTimerId !== null) {
      window.clearInterval(this.fadeTimerId);
      this.fadeTimerId = null;
    }
    for (const audio of this.bgmCache.values()) {
      if (!audio.paused) {
        audio.pause();
      }
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  private resumeFromBackground(): void {
    this.isPageHidden = false;
    if (this.unlocked && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicEnabled && this.unlocked) {
      if (this.bgmAudio) {
        this.bgmAudio.volume = BGM_VOLUME;
        if (this.bgmAudio.paused) {
          this.bgmAudio.play().catch(() => {});
        }
      } else {
        this.syncBgmTrack();
      }
    }
  }

  setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!this.bgmAudio) {
      if (enabled) {
        this.syncBgmTrack();
      }
      return;
    }
    if (enabled) {
      this.bgmAudio.volume = BGM_VOLUME;
      if (!this.isPageHidden) {
        this.bgmAudio.play().catch(() => {
          // Autoplay policy will resume on next user unlock()
        });
      }
    } else {
      this.bgmAudio.pause();
    }
  }

  setMusicTrack(track: MusicTrack): void {
    this.currentMusicTrack = track;
    this.syncBgmTrack();
  }

  unlock(): void {
    this.unlocked = true;
    if (this.isPageHidden) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.syncBgmTrack();
    if (this.musicEnabled && this.bgmAudio && this.bgmAudio.paused) {
      this.bgmAudio.play().catch(() => {});
    }
  }

  dispose(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      document.removeEventListener('freeze', this.handlePageHide);
      document.removeEventListener('resume', this.handlePageShow);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.handlePageHide);
      window.removeEventListener('pageshow', this.handlePageShow);
    }
    if (this.fadeTimerId !== null) {
      window.clearInterval(this.fadeTimerId);
      this.fadeTimerId = null;
    }
    for (const audio of this.bgmCache.values()) {
      audio.pause();
      audio.src = '';
    }
    this.bgmCache.clear();
    this.bgmAudio = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }

  // =========================================================
  // CUSTOM DROP-IN AUDIO PROBING & PLAYBACK
  // =========================================================

  private probeCustomAudio(): void {
    if (this.probeStarted || typeof fetch === 'undefined') return;
    this.probeStarted = true;

    const entries = Object.entries(CUSTOM_AUDIO_URLS) as [CustomAudioKey, string][];
    void Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url, { method: 'HEAD' });
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (res.ok && ct.startsWith('audio/')) {
            this.availableOverrides.add(key);
          }
        } catch {
          // Silently fall back to Web Audio synthesis
        }
      }),
    ).then(() => {
      this.syncBgmTrack();
    });
  }

  private resolveBgmUrl(track: MusicTrack): string | null {
    const order: CustomAudioKey[] =
      track === 'menu'
        ? ['music-menu', 'music-game', 'music-ruins', 'music-tribal']
        : track === 'tribal'
          ? ['music-tribal', 'music-ruins', 'music-game', 'music-menu']
          : track === 'ruins'
            ? ['music-ruins', 'music-game', 'music-menu', 'music-tribal']
            : ['music-game', 'music-menu', 'music-ruins', 'music-tribal'];

    for (const key of order) {
      if (this.availableOverrides.has(key)) {
        return CUSTOM_AUDIO_URLS[key];
      }
    }
    return null;
  }

  private syncBgmTrack(): void {
    if (typeof Audio === 'undefined') return;
    const targetUrl = this.resolveBgmUrl(this.currentMusicTrack);
    if (!targetUrl) return;

    let nextAudio = this.bgmCache.get(targetUrl) ?? null;
    if (!nextAudio) {
      nextAudio = new Audio(targetUrl);
      nextAudio.loop = true;
      nextAudio.volume = 0;
      nextAudio.preload = 'auto';
      this.bgmCache.set(targetUrl, nextAudio);
    }

    const prevAudio = this.bgmAudio && this.activeMusicUrl !== targetUrl ? this.bgmAudio : null;
    this.bgmAudio = nextAudio;
    this.activeMusicUrl = targetUrl;

    if (!this.musicEnabled || !this.unlocked || this.isPageHidden) {
      if (prevAudio) prevAudio.pause();
      nextAudio.volume = BGM_VOLUME;
      return;
    }

    if (prevAudio) {
      this.crossfadeBgm(prevAudio, nextAudio);
    } else if (nextAudio.paused) {
      nextAudio.volume = BGM_VOLUME;
      nextAudio.play().catch(() => {});
    }
  }

  private crossfadeBgm(fromAudio: HTMLAudioElement, toAudio: HTMLAudioElement): void {
    if (this.fadeTimerId !== null) {
      window.clearInterval(this.fadeTimerId);
      this.fadeTimerId = null;
    }

    const startFromVol = fromAudio.volume;
    toAudio.volume = 0;
    toAudio.play().catch(() => {});

    let step = 0;
    const totalSteps = 44; // ~1100ms silky-smooth cosine S-curve crossfade
    this.fadeTimerId = window.setInterval(() => {
      step++;
      const lin = Math.min(1, step / totalSteps);
      // Smooth cosine ease-in-out curve
      const eased = 0.5 - 0.5 * Math.cos(lin * Math.PI);
      fromAudio.volume = Math.max(0, startFromVol * (1 - eased));
      if (this.musicEnabled) {
        toAudio.volume = BGM_VOLUME * eased;
      }
      if (step >= totalSteps) {
        fromAudio.pause();
        if (this.fadeTimerId !== null) {
          window.clearInterval(this.fadeTimerId);
          this.fadeTimerId = null;
        }
      }
    }, 25);
  }

  private tryPlayOverride(key: CustomAudioKey, volume = CUSTOM_SFX_VOLUME): boolean {
    if (!this.availableOverrides.has(key) || typeof Audio === 'undefined') {
      return false;
    }
    try {
      const audio = new Audio(CUSTOM_AUDIO_URLS[key]);
      audio.volume = volume;
      audio.play().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  // =========================================================
  // WEB AUDIO CONTEXT & SYNTHESIS HELPERS
  // =========================================================

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const win = window as Window & {
        webkitAudioContext?: typeof AudioContext;
      };
      const Ctor = window.AudioContext ?? win.webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playTone(
    ctx: AudioContext,
    options: {
      type: OscillatorType;
      startFreq: number;
      endFreq?: number;
      startTime: number;
      duration: number;
      peakGain: number;
      attack?: number;
      filterFreq?: number;
    },
  ): void {
    const {
      type,
      startFreq,
      endFreq,
      startTime,
      duration,
      peakGain,
      attack = 0.006,
      filterFreq,
    } = options;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== undefined && endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(attack, duration * 0.35));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (filterFreq !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  // =========================================================
  // TACTILE SOUND EFFECTS
  // =========================================================

  playMenuClick(): void {
    if (!this.sfxEnabled) return;
    if (this.tryPlayOverride('click', 0.4)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const jitter = 1 + (Math.random() * 0.06 - 0.03);
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 280 * jitter,
      endFreq: 170 * jitter,
      startTime: now,
      duration: 0.032,
      peakGain: 0.06,
      attack: 0.002,
      filterFreq: 850,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 280 * jitter,
      endFreq: 170 * jitter,
      startTime: now,
      duration: 0.032,
      peakGain: 0.03,
      attack: 0.002,
    });
  }

  playSlotSelect(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 240,
      endFreq: 160,
      startTime: now,
      duration: 0.025,
      peakGain: 0.05,
      attack: 0.002,
      filterFreq: 750,
    });
  }

  playActionInsert(slotIndex = 0): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const baseFreq = PENTATONIC_WARM[Math.max(0, slotIndex) % PENTATONIC_WARM.length];

    this.playTone(ctx, {
      type: 'triangle',
      startFreq: baseFreq,
      endFreq: baseFreq * 0.88,
      startTime: now,
      duration: 0.046,
      peakGain: 0.065,
      attack: 0.003,
      filterFreq: 1050,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: baseFreq,
      endFreq: baseFreq * 0.88,
      startTime: now,
      duration: 0.046,
      peakGain: 0.03,
      attack: 0.003,
    });
  }

  playRuneToggle(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 440,
      endFreq: 420,
      startTime: now,
      duration: 0.075,
      peakGain: 0.075,
      attack: 0.003,
      filterFreq: 1300,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 880,
      startTime: now,
      duration: 0.055,
      peakGain: 0.02,
      attack: 0.003,
    });
  }

  playDeleteSwoosh(isClearAll = false): void {
    if (!this.sfxEnabled) return;
    if (this.tryPlayOverride('delete-swoosh', 0.42)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = isClearAll ? 0.23 : 0.17;
    const startFreq = isClearAll ? 1800 : 1500;
    const endFreq = isClearAll ? 180 : 240;

    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.2, now);
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isClearAll ? 0.22 : 0.18, now + 0.028);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start(now);
    source.stop(now + duration + 0.01);
  }

  playLevelEnter(): void {
    if (!this.sfxEnabled) return;
    if (this.tryPlayOverride('level-enter', 0.45)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // D5 -> F#5 -> A5 -> D6
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((freq, i) => {
      const start = now + i * 0.055;
      const isLast = i === notes.length - 1;
      const dur = isLast ? 0.26 : 0.17;
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        startTime: start,
        duration: dur,
        peakGain: 0.12,
        attack: 0.007,
        filterFreq: 2600,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq,
        startTime: start,
        duration: dur,
        peakGain: 0.07,
        attack: 0.007,
      });
    });
  }

  playRunStart(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // G4 -> D5
    const notes = [392.0, 587.33];
    notes.forEach((freq, i) => {
      const start = now + i * 0.05;
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        startTime: start,
        duration: 0.12,
        peakGain: 0.14,
        attack: 0.005,
        filterFreq: 2200,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq * 2,
        startTime: start,
        duration: 0.08,
        peakGain: 0.035,
        attack: 0.005,
      });
    });
  }

  playStepMove(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 165,
      endFreq: 95,
      startTime: now,
      duration: 0.025,
      peakGain: 0.045,
      attack: 0.002,
      filterFreq: 380,
    });
  }

  playWallBump(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 140,
      endFreq: 65,
      startTime: now,
      duration: 0.095,
      peakGain: 0.18,
      attack: 0.004,
      filterFreq: 420,
    });
  }

  playSwitchClick(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // 1. Crisp mechanical latch click
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 1480,
      endFreq: 560,
      startTime: now,
      duration: 0.028,
      peakGain: 0.14,
      attack: 0.002,
      filterFreq: 2400,
    });
    // 2. Weighted stone/metal plunger clunk
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 250,
      endFreq: 96,
      startTime: now + 0.018,
      duration: 0.085,
      peakGain: 0.18,
      attack: 0.004,
      filterFreq: 520,
    });
    // 3. Subtle tactile confirmation chime
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 587.33,
      endFreq: 783.99,
      startTime: now + 0.055,
      duration: 0.11,
      peakGain: 0.075,
      attack: 0.005,
    });
  }

  playBouncePad(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 280,
      endFreq: 620,
      startTime: now,
      duration: 0.13,
      peakGain: 0.16,
      attack: 0.006,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 280,
      endFreq: 620,
      startTime: now,
      duration: 0.12,
      peakGain: 0.05,
      attack: 0.006,
      filterFreq: 1500,
    });
  }

  playGemPickup(): void {
    if (!this.sfxEnabled) return;
    if (this.tryPlayOverride('gem', 0.45)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // A5 -> E6 -> A6
    const notes = [880.0, 1318.51, 1760.0];
    notes.forEach((freq, i) => {
      const start = now + i * 0.045;
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq,
        startTime: start,
        duration: 0.18,
        peakGain: 0.11,
        attack: 0.004,
      });
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        startTime: start,
        duration: 0.14,
        peakGain: 0.04,
        attack: 0.004,
        filterFreq: 3200,
      });
    });
  }

  playWaterSplash(): void {
    if (!this.sfxEnabled) return;
    if (this.tryPlayOverride('splash', 0.45)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.26;

    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, now);
    filter.frequency.setValueAtTime(700, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.01);

    // Quick descending bubble blip
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 380,
      endFreq: 150,
      startTime: now + 0.04,
      duration: 0.12,
      peakGain: 0.11,
      attack: 0.006,
    });
  }

  playOops(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // E4 -> C4
    const notes = [329.63, 261.63];
    notes.forEach((freq, i) => {
      const start = now + i * 0.11;
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        startTime: start,
        duration: 0.15,
        peakGain: 0.14,
        attack: 0.006,
        filterFreq: 1400,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq,
        startTime: start,
        duration: 0.15,
        peakGain: 0.06,
        attack: 0.006,
      });
    });
  }

  playVictory(starsEarned: 1 | 2 | 3): void {
    if (!this.sfxEnabled) return;
    if (this.tryPlayOverride('victory', 0.48)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // C5 -> E5 -> G5 -> C6
    const chordNotes = [523.25, 659.25, 783.99, 1046.5];
    chordNotes.forEach((freq, i) => {
      const start = now + i * 0.055;
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        startTime: start,
        duration: 0.24,
        peakGain: 0.12,
        attack: 0.006,
        filterFreq: 2600,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq,
        startTime: start,
        duration: 0.26,
        peakGain: 0.07,
        attack: 0.006,
      });
    });

    // Star pop chimes: G5, B5, D6 starting at +260ms, 140ms apart
    const starNotes = [783.99, 987.77, 1174.66];
    for (let i = 0; i < starsEarned; i++) {
      const freq = starNotes[i];
      const start = now + 0.26 + i * 0.14;
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq * 0.92,
        endFreq: freq,
        startTime: start,
        duration: 0.19,
        peakGain: 0.14,
        attack: 0.005,
      });
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq * 2,
        startTime: start,
        duration: 0.12,
        peakGain: 0.04,
        attack: 0.004,
        filterFreq: 3000,
      });
    }
  }

  playAnimalVoice(species: AnimalSpecies): void {
    if (!this.sfxEnabled) return;
    if (this.tryPlayOverride(species, 0.45)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (species === 'fox') {
      // Playful quick 2-syllable happy yip-chirp (~180ms total)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(700, now + 0.085);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);

      this.playTone(ctx, {
        type: 'sine',
        startFreq: 640,
        endFreq: 1040,
        startTime: now + 0.095,
        duration: 0.085,
        peakGain: 0.14,
        attack: 0.01,
      });
      return;
    }

    if (species === 'cat') {
      // Soft sweet musical kitten "mew" contour (540Hz -> 780Hz -> 490Hz) + gentle vibrato over ~240ms
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(490, now + 0.24);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(14, now);
      lfoGain.gain.setValueAtTime(12, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2100, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      lfo.start(now);
      osc.start(now);
      lfo.stop(now + 0.25);
      osc.stop(now + 0.25);
      return;
    }

    // Capybara: cute warm bubbly double whistle-squeak (410Hz -> 590Hz twice, 80ms each)
    for (let i = 0; i < 2; i++) {
      const start = now + i * 0.095;
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 410,
        endFreq: 590,
        startTime: start,
        duration: 0.08,
        peakGain: 0.14,
        attack: 0.01,
      });
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: 410,
        endFreq: 590,
        startTime: start,
        duration: 0.08,
        peakGain: 0.05,
        attack: 0.01,
        filterFreq: 1600,
      });
    }
  }
}
