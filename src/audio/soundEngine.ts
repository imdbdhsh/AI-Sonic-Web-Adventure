import { SfxPatch } from '../types/engine';

export type SfxPatchKey =
  | 'jump'
  | 'spindash'
  | 'spindashRelease'
  | 'ring'
  | 'ringLoss'
  | 'spring'
  | 'pop'
  | 'lavaBurn'
  | 'bossHit'
  | 'superTransform'
  | 'tubeWhoosh'
  | 'land'
  | 'roll'
  | 'brake'
  | 'footstep'
  | 'waterSplash'
  | 'drownWarn'
  | 'drown'
  | 'gimmickBounce'
  | 'cannonFire'
  | 'pulleyZip'
  | 'crumble'
  | 'loopWhoosh';

export const DEFAULT_SFX_PATCHES: Record<SfxPatchKey, SfxPatch> = {
  jump: {
    name: 'Jump Whoosh',
    category: 'character',
    wave: 'square',
    baseFreq: 185,
    endFreq: 640,
    durationMs: 175,
    attackMs: 8,
    pitchCurve: 'exponential',
    fmDepth: 18,
    fmRate: 14,
    noiseMix: 0.0,
    volume: 0.16,
  },
  spindash: {
    name: 'Spin Dash Rev',
    category: 'character',
    wave: 'sawtooth',
    baseFreq: 240,
    endFreq: 760,
    durationMs: 120,
    attackMs: 5,
    pitchCurve: 'linear',
    fmDepth: 65,
    fmRate: 28,
    noiseMix: 0.08,
    volume: 0.16,
  },
  spindashRelease: {
    name: 'Spin Dash Zoom',
    category: 'character',
    wave: 'sawtooth',
    baseFreq: 680,
    endFreq: 110,
    durationMs: 230,
    attackMs: 6,
    pitchCurve: 'exponential',
    fmDepth: 110,
    fmRate: 36,
    noiseMix: 0.18,
    volume: 0.2,
  },
  ring: {
    name: 'Golden Ring Chime',
    category: 'world',
    wave: 'square',
    baseFreq: 987.77,
    endFreq: 1318.51,
    durationMs: 240,
    attackMs: 4,
    pitchCurve: 'arp_step',
    fmDepth: 12,
    fmRate: 8,
    noiseMix: 0.0,
    volume: 0.15,
  },
  ringLoss: {
    name: 'Ring Scatter Cascade',
    category: 'world',
    wave: 'square',
    baseFreq: 1174.66,
    endFreq: 440,
    durationMs: 360,
    attackMs: 5,
    pitchCurve: 'vibrato',
    fmDepth: 45,
    fmRate: 22,
    noiseMix: 0.04,
    volume: 0.15,
  },
  spring: {
    name: 'Spring Boing',
    category: 'world',
    wave: 'triangle',
    baseFreq: 210,
    endFreq: 920,
    durationMs: 270,
    attackMs: 6,
    pitchCurve: 'vibrato',
    fmDepth: 85,
    fmRate: 24,
    noiseMix: 0.0,
    volume: 0.22,
  },
  pop: {
    name: 'Badnik / Monitor Pop',
    category: 'combat',
    wave: 'sawtooth',
    baseFreq: 340,
    endFreq: 55,
    durationMs: 190,
    attackMs: 4,
    pitchCurve: 'exponential',
    fmDepth: 140,
    fmRate: 42,
    noiseMix: 0.45,
    volume: 0.22,
  },
  lavaBurn: {
    name: 'Marble Lava Sizzle',
    category: 'world',
    wave: 'sawtooth',
    baseFreq: 420,
    endFreq: 95,
    durationMs: 260,
    attackMs: 5,
    pitchCurve: 'vibrato',
    fmDepth: 180,
    fmRate: 55,
    noiseMix: 0.65,
    volume: 0.22,
  },
  bossHit: {
    name: 'Eggman Armor Clang',
    category: 'combat',
    wave: 'square',
    baseFreq: 520,
    endFreq: 85,
    durationMs: 220,
    attackMs: 3,
    pitchCurve: 'exponential',
    fmDepth: 220,
    fmRate: 64,
    noiseMix: 0.52,
    volume: 0.25,
  },
  superTransform: {
    name: 'Super Chaos Flash',
    category: 'character',
    wave: 'sawtooth',
    baseFreq: 330,
    endFreq: 1320,
    durationMs: 480,
    attackMs: 12,
    pitchCurve: 'arp_step',
    fmDepth: 95,
    fmRate: 32,
    noiseMix: 0.12,
    volume: 0.24,
  },
  tubeWhoosh: {
    name: 'Chemical Travel Tube Whoosh',
    category: 'world',
    wave: 'sawtooth',
    baseFreq: 520,
    endFreq: 980,
    durationMs: 280,
    attackMs: 6,
    pitchCurve: 'exponential',
    fmDepth: 160,
    fmRate: 64,
    noiseMix: 0.18,
    volume: 0.24,
  },
  land: {
    name: 'Ground Touchdown Thud',
    category: 'character',
    wave: 'triangle',
    baseFreq: 160,
    endFreq: 58,
    durationMs: 95,
    attackMs: 3,
    pitchCurve: 'exponential',
    fmDepth: 24,
    fmRate: 18,
    noiseMix: 0.22,
    volume: 0.14,
  },
  roll: {
    name: 'Spin Roll Whirl',
    category: 'character',
    wave: 'sawtooth',
    baseFreq: 210,
    endFreq: 420,
    durationMs: 145,
    attackMs: 5,
    pitchCurve: 'linear',
    fmDepth: 55,
    fmRate: 34,
    noiseMix: 0.12,
    volume: 0.14,
  },
  brake: {
    name: 'Skid Brake Screech',
    category: 'character',
    wave: 'square',
    baseFreq: 860,
    endFreq: 540,
    durationMs: 165,
    attackMs: 4,
    pitchCurve: 'vibrato',
    fmDepth: 90,
    fmRate: 48,
    noiseMix: 0.28,
    volume: 0.13,
  },
  footstep: {
    name: 'Stride Footstep Tap',
    category: 'character',
    wave: 'triangle',
    baseFreq: 145,
    endFreq: 75,
    durationMs: 52,
    attackMs: 2,
    pitchCurve: 'exponential',
    fmDepth: 10,
    fmRate: 12,
    noiseMix: 0.18,
    volume: 0.08,
  },
  waterSplash: {
    name: 'Water Entry Splash',
    category: 'gimmick',
    wave: 'triangle',
    baseFreq: 310,
    endFreq: 110,
    durationMs: 250,
    attackMs: 5,
    pitchCurve: 'exponential',
    fmDepth: 70,
    fmRate: 28,
    noiseMix: 0.72,
    volume: 0.2,
  },
  drownWarn: {
    name: 'Oxygen Countdown Ding',
    category: 'gimmick',
    wave: 'square',
    baseFreq: 740,
    endFreq: 987,
    durationMs: 160,
    attackMs: 4,
    pitchCurve: 'arp_step',
    fmDepth: 20,
    fmRate: 14,
    noiseMix: 0.0,
    volume: 0.18,
  },
  drown: {
    name: 'Underwater Bubble Drain',
    category: 'gimmick',
    wave: 'sawtooth',
    baseFreq: 420,
    endFreq: 82,
    durationMs: 460,
    attackMs: 8,
    pitchCurve: 'vibrato',
    fmDepth: 140,
    fmRate: 22,
    noiseMix: 0.45,
    volume: 0.24,
  },
  gimmickBounce: {
    name: 'Mushroom / Seesaw Launch',
    category: 'gimmick',
    wave: 'triangle',
    baseFreq: 260,
    endFreq: 880,
    durationMs: 220,
    attackMs: 4,
    pitchCurve: 'exponential',
    fmDepth: 65,
    fmRate: 20,
    noiseMix: 0.04,
    volume: 0.2,
  },
  cannonFire: {
    name: 'Launch Cannon Blast',
    category: 'gimmick',
    wave: 'sawtooth',
    baseFreq: 440,
    endFreq: 68,
    durationMs: 290,
    attackMs: 3,
    pitchCurve: 'exponential',
    fmDepth: 195,
    fmRate: 52,
    noiseMix: 0.68,
    volume: 0.24,
  },
  pulleyZip: {
    name: 'Pulley Rail Zip',
    category: 'gimmick',
    wave: 'square',
    baseFreq: 620,
    endFreq: 840,
    durationMs: 85,
    attackMs: 4,
    pitchCurve: 'linear',
    fmDepth: 35,
    fmRate: 42,
    noiseMix: 0.15,
    volume: 0.1,
  },
  crumble: {
    name: 'Ledge Crumble Break',
    category: 'gimmick',
    wave: 'sawtooth',
    baseFreq: 190,
    endFreq: 55,
    durationMs: 185,
    attackMs: 4,
    pitchCurve: 'exponential',
    fmDepth: 120,
    fmRate: 46,
    noiseMix: 0.62,
    volume: 0.18,
  },
  loopWhoosh: {
    name: '360° Loop Surge',
    category: 'world',
    wave: 'sawtooth',
    baseFreq: 310,
    endFreq: 720,
    durationMs: 240,
    attackMs: 10,
    pitchCurve: 'exponential',
    fmDepth: 95,
    fmRate: 30,
    noiseMix: 0.2,
    volume: 0.16,
  },
};

const AUDIO_STORAGE_KEYS = {
  SFX_PATCHES: 'sonic_velocity_sfx_patches_v11',
  SFX_VOL: 'sonic_velocity_sfx_vol_v1',
  MUSIC_VOL: 'sonic_velocity_music_vol_v1',
};

const PATCH_PRIORITY: Record<SfxPatchKey, number> = {
  footstep: 1,
  pulleyZip: 2,
  land: 3,
  brake: 3,
  roll: 4,
  loopWhoosh: 4,
  crumble: 5,
  ring: 5,
  jump: 5,
  spindash: 5,
  waterSplash: 6,
  gimmickBounce: 6,
  spring: 6,
  tubeWhoosh: 6,
  spindashRelease: 7,
  cannonFire: 7,
  pop: 7,
  lavaBurn: 8,
  bossHit: 8,
  ringLoss: 8,
  drownWarn: 9,
  superTransform: 9,
  drown: 10,
};

const PATCH_COOLDOWN_MS: Partial<Record<SfxPatchKey, number>> = {
  footstep: 105,
  pulleyZip: 95,
  brake: 175,
  roll: 220,
  land: 95,
  ring: 24,
  spindash: 55,
  loopWhoosh: 260,
  waterSplash: 150,
  crumble: 90,
  gimmickBounce: 85,
};

interface ActiveVoice {
  id: number;
  key: SfxPatchKey;
  priority: number;
  endTime: number;
  stop: () => void;
}

const ZONE_MELODIES: Record<string, { tempoMs: number; lead: number[]; bass: number[] }> = {
  palms: {
    tempoMs: 138,
    lead: [523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25, 440, 0, 523.25, 659.25, 587.33, 0, 493.88, 392],
    bass: [130.81, 130.81, 196.0, 130.81, 146.83, 146.83, 220.0, 146.83, 110.0, 110.0, 164.81, 110.0, 123.47, 123.47, 196.0, 146.83],
  },
  chemicalplant: {
    tempoMs: 122,
    lead: [329.63, 392.0, 493.88, 0, 587.33, 523.25, 493.88, 392.0, 329.63, 0, 392.0, 440.0, 493.88, 587.33, 659.25, 0],
    bass: [82.41, 164.81, 82.41, 164.81, 98.0, 196.0, 98.0, 196.0, 110.0, 220.0, 110.0, 220.0, 123.47, 246.94, 110.0, 98.0],
  },
  cave: {
    tempoMs: 165,
    lead: [293.66, 0, 440.0, 349.23, 0, 523.25, 440.0, 0, 293.66, 392.0, 349.23, 0, 329.63, 261.63, 293.66, 0],
    bass: [73.42, 0, 110.0, 73.42, 87.31, 0, 130.81, 87.31, 73.42, 0, 98.0, 73.42, 82.41, 65.41, 73.42, 0],
  },
  deathegg: {
    tempoMs: 118,
    lead: [220.0, 0, 261.63, 246.94, 220.0, 329.63, 311.13, 0, 220.0, 0, 349.23, 329.63, 293.66, 261.63, 246.94, 196.0],
    bass: [55.0, 55.0, 110.0, 55.0, 65.41, 65.41, 130.81, 65.41, 58.27, 58.27, 116.54, 58.27, 61.74, 61.74, 123.47, 55.0],
  },
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private ringPanLeft: boolean = true;

  private sfxVolume: number = (() => {
    try {
      const v = Number(localStorage.getItem(AUDIO_STORAGE_KEYS.SFX_VOL));
      return Number.isFinite(v) && v >= 0 && v <= 1 && localStorage.getItem(AUDIO_STORAGE_KEYS.SFX_VOL) !== null ? v : 0.85;
    } catch {
      return 0.85;
    }
  })();

  private musicVolume: number = (() => {
    try {
      const v = Number(localStorage.getItem(AUDIO_STORAGE_KEYS.MUSIC_VOL));
      return Number.isFinite(v) && v >= 0 && v <= 1 && localStorage.getItem(AUDIO_STORAGE_KEYS.MUSIC_VOL) !== null ? v : 0.3;
    } catch {
      return 0.3;
    }
  })();

  private lastPlayTimes: Partial<Record<SfxPatchKey, number>> = {};
  private activeVoices: ActiveVoice[] = [];
  private nextVoiceId = 1;
  private readonly MAX_VOICES = 14;

  // Synthesized 16-bit FM/PSG Background Music Sequencer state
  private musicTimer: number | null = null;
  private musicStep: number = 0;
  private musicTheme: string = 'palms';

  private patches: Record<SfxPatchKey, SfxPatch> = (() => {
    try {
      const saved = localStorage.getItem(AUDIO_STORAGE_KEYS.SFX_PATCHES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return {
            ...JSON.parse(JSON.stringify(DEFAULT_SFX_PATCHES)),
            ...parsed,
          };
        }
      }
    } catch {
      // Fallback
    }
    return JSON.parse(JSON.stringify(DEFAULT_SFX_PATCHES));
  })();

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.95;

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVolume;

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicVolume;

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = 0.75;

        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);

        const sampleRate = this.ctx.sampleRate;
        this.noiseBuffer = this.ctx.createBuffer(1, sampleRate, sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < sampleRate; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getSfxDestination(): AudioNode | null {
    const ctx = this.getContext();
    if (!ctx) return null;
    return this.sfxGain || this.masterGain || ctx.destination;
  }

  public getAnalyser(): AnalyserNode | null {
    this.getContext();
    return this.analyser;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(mute ? 0 : 0.95, this.ctx.currentTime);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setSfxVolume(vol: number) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.02);
    }
    try {
      localStorage.setItem(AUDIO_STORAGE_KEYS.SFX_VOL, String(this.sfxVolume));
    } catch {
      // ignore
    }
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.03);
    }
    try {
      localStorage.setItem(AUDIO_STORAGE_KEYS.MUSIC_VOL, String(this.musicVolume));
    } catch {
      // ignore
    }
  }

  public isMusicPlaying(): boolean {
    return this.musicTimer !== null;
  }

  public startMusic(theme: string = 'palms') {
    this.musicTheme = ZONE_MELODIES[theme] ? theme : theme === 'chemical' ? 'chemicalplant' : theme === 'marble' || theme === 'sanctuary' ? 'palms' : 'palms';
    if (this.musicTimer !== null) return;
    this.musicStep = 0;
    const playStep = () => {
      if (this.muted || this.musicVolume <= 0.01) return;
      const ctx = this.getContext();
      if (!ctx || !this.musicGain) return;
      const pattern = ZONE_MELODIES[this.musicTheme] || ZONE_MELODIES.palms;
      const idx = this.musicStep % pattern.lead.length;
      const leadFreq = pattern.lead[idx];
      const bassFreq = pattern.bass[idx];
      const now = ctx.currentTime;
      const stepSec = (pattern.tempoMs / 1000) * 0.85;

      if (leadFreq > 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(leadFreq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + stepSec);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + stepSec + 0.01);
      }

      if (bassFreq > 0) {
        const bOsc = ctx.createOscillator();
        const bg = ctx.createGain();
        bOsc.type = 'triangle';
        bOsc.frequency.setValueAtTime(bassFreq, now);
        bg.gain.setValueAtTime(0.001, now);
        bg.gain.linearRampToValueAtTime(0.11, now + 0.008);
        bg.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 0.95);
        bOsc.connect(bg);
        bg.connect(this.musicGain);
        bOsc.start(now);
        bOsc.stop(now + stepSec + 0.01);
      }

      this.musicStep++;
    };

    const pattern = ZONE_MELODIES[this.musicTheme] || ZONE_MELODIES.palms;
    this.musicTimer = window.setInterval(playStep, pattern.tempoMs);
  }

  public setMusicTheme(theme: string) {
    const mapped = ZONE_MELODIES[theme] ? theme : theme === 'chemical' ? 'chemicalplant' : 'palms';
    if (mapped !== this.musicTheme) {
      const wasPlaying = this.isMusicPlaying();
      this.stopMusic();
      this.musicTheme = mapped;
      if (wasPlaying) this.startMusic(mapped);
    }
  }

  public stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private savePatchesToStorage() {
    try {
      localStorage.setItem(
        AUDIO_STORAGE_KEYS.SFX_PATCHES,
        JSON.stringify(this.patches)
      );
    } catch {
      // Ignore quota errors
    }
  }

  public getPatches(): Record<SfxPatchKey, SfxPatch> {
    return this.patches;
  }

  public setAllPatches(next: Record<SfxPatchKey, SfxPatch>) {
    this.patches = {
      ...JSON.parse(JSON.stringify(DEFAULT_SFX_PATCHES)),
      ...JSON.parse(JSON.stringify(next)),
    };
    this.savePatchesToStorage();
  }

  public updatePatch(key: SfxPatchKey, patch: SfxPatch) {
    this.patches[key] = { ...patch };
    this.savePatchesToStorage();
  }

  public resetPatches() {
    this.patches = JSON.parse(JSON.stringify(DEFAULT_SFX_PATCHES));
    this.savePatchesToStorage();
  }

  public playPatch(
    key: SfxPatchKey,
    pitchMultiplier: number = 1.0,
    options?: { pan?: number; volumeScale?: number; bypassCooldown?: boolean }
  ) {
    if (this.muted || this.sfxVolume <= 0.005) return;
    const perfNow = performance.now();
    const cooldown = PATCH_COOLDOWN_MS[key] ?? 18;
    if (!options?.bypassCooldown) {
      const prev = this.lastPlayTimes[key] ?? 0;
      if (perfNow - prev < cooldown) return;
    }
    this.lastPlayTimes[key] = perfNow;

    const ctx = this.getContext();
    const dest = this.getSfxDestination();
    if (!ctx || !dest) return;
    const p = this.patches[key] || DEFAULT_SFX_PATCHES[key];
    if (!p) return;

    const now = ctx.currentTime;
    const priority = PATCH_PRIORITY[key] ?? 5;

    // Prune finished voices & enforce voice cap via priority eviction
    this.activeVoices = this.activeVoices.filter((v) => v.endTime > now);
    if (this.activeVoices.length >= this.MAX_VOICES) {
      // Find lowest priority active voice
      let lowestIdx = 0;
      for (let i = 1; i < this.activeVoices.length; i++) {
        if (this.activeVoices[i].priority < this.activeVoices[lowestIdx].priority) {
          lowestIdx = i;
        }
      }
      if (this.activeVoices[lowestIdx].priority <= priority) {
        this.activeVoices[lowestIdx].stop();
        this.activeVoices.splice(lowestIdx, 1);
      } else {
        return; // Drop lower-priority SFX when saturated
      }
    }

    const dur = Math.max(0.035, p.durationMs / 1000);
    const atk = Math.min(dur * 0.5, Math.max(0.002, p.attackMs / 1000));

    const startF = Math.max(24, p.baseFreq * pitchMultiplier);
    const endF = Math.max(24, p.endFreq * pitchMultiplier);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = p.wave;

    osc.frequency.setValueAtTime(startF, now);
    if (p.pitchCurve === 'linear') {
      osc.frequency.linearRampToValueAtTime(endF, now + dur);
    } else if (p.pitchCurve === 'exponential') {
      osc.frequency.exponentialRampToValueAtTime(endF, now + dur);
    } else if (p.pitchCurve === 'arp_step') {
      const midF = (startF + endF) * 0.5;
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.setValueAtTime(midF, now + dur * 0.33);
      osc.frequency.setValueAtTime(endF, now + dur * 0.66);
    } else if (p.pitchCurve === 'vibrato') {
      const steps = 8;
      for (let i = 1; i <= steps; i++) {
        const t = (i / steps) * dur;
        const base = startF + (endF - startF) * (i / steps);
        const vib = i % 2 === 0 ? 1.12 : 0.89;
        osc.frequency.linearRampToValueAtTime(Math.max(24, base * vib), now + t);
      }
    }

    let modOsc: OscillatorNode | null = null;
    if (p.fmDepth > 0) {
      modOsc = ctx.createOscillator();
      const modGain = ctx.createGain();
      modOsc.type = 'sine';
      modOsc.frequency.setValueAtTime(Math.max(1, p.fmRate), now);
      modGain.gain.setValueAtTime(p.fmDepth, now);
      modOsc.connect(modGain);
      modGain.connect(osc.frequency);
      modOsc.start(now);
      modOsc.stop(now + dur + 0.01);
    }

    const peakVol = Math.max(0.005, p.volume * (options?.volumeScale ?? 1));
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peakVol, now + atk);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    // Optional Stereo Panner
    let outNode: AudioNode = dest;
    if (typeof ctx.createStereoPanner === 'function' && options?.pan !== undefined && Math.abs(options.pan) > 0.01) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, options.pan)), now);
      panner.connect(dest);
      outNode = panner;
    }

    osc.connect(gain);
    gain.connect(outNode);
    osc.start(now);
    osc.stop(now + dur + 0.01);

    let nSrc: AudioBufferSourceNode | null = null;
    if (p.noiseMix > 0.02 && this.noiseBuffer) {
      nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(peakVol * p.noiseMix, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      nSrc.connect(nGain);
      nGain.connect(outNode);
      nSrc.start(now);
      nSrc.stop(now + dur + 0.01);
    }

    this.activeVoices.push({
      id: this.nextVoiceId++,
      key,
      priority,
      endTime: now + dur + 0.02,
      stop: () => {
        try {
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.setValueAtTime(0.0001, ctx.currentTime);
          osc.stop();
          modOsc?.stop();
          nSrc?.stop();
        } catch {
          // ignore already stopped
        }
      },
    });
  }

  public playJump() {
    const jitter = 0.97 + Math.random() * 0.06;
    this.playPatch('jump', jitter);
  }

  public playLand(impactVy: number = 4) {
    const volScale = Math.min(1.4, Math.max(0.45, impactVy / 8));
    const pitch = 0.9 + Math.random() * 0.2;
    this.playPatch('land', pitch, { volumeScale: volScale });
  }

  public playRoll() {
    this.playPatch('roll', 0.96 + Math.random() * 0.08);
  }

  public playBrake() {
    this.playPatch('brake', 0.95 + Math.random() * 0.1);
  }

  public playFootstep(speedRatio: number = 0.5) {
    const pitch = 0.85 + Math.min(1.4, speedRatio) * 0.4 + Math.random() * 0.1;
    this.playPatch('footstep', pitch, { volumeScale: 0.65 + speedRatio * 0.35 });
  }

  public playAccelerate() {
    this.playPatch('roll', 1.25, { volumeScale: 0.7 });
  }

  public playSpinDashRev(revLevel: number = 1) {
    const mult = 1 + Math.min(revLevel, 8) * 0.09;
    this.playPatch('spindash', mult);
  }

  public playSpinDashRelease() {
    this.playPatch('spindashRelease');
  }

  public playRing() {
    this.ringPanLeft = !this.ringPanLeft;
    const pan = this.ringPanLeft ? -0.38 : 0.38;
    const jitter = 0.99 + Math.random() * 0.03;
    this.playPatch('ring', jitter, { pan });
  }

  public playRingLoss() {
    this.playPatch('ringLoss', 1.0, { bypassCooldown: true });
  }

  public playSpring(highPower: boolean = false) {
    this.playPatch('spring', highPower ? 1.24 : 1.0);
  }

  public playPop() {
    this.playPatch('pop', 0.94 + Math.random() * 0.12);
  }

  public playEnemyDestroy() {
    this.playPatch('pop', 1.12, { bypassCooldown: true });
  }

  public playLavaBurn() {
    this.playPatch('lavaBurn');
  }

  public playDamage() {
    this.playPatch('lavaBurn', 0.82);
  }

  public playBossHit() {
    this.playPatch('bossHit', 0.95 + Math.random() * 0.1);
  }

  public playSuperTransform() {
    this.playPatch('superTransform', 1.0, { bypassCooldown: true });
  }

  public playTubeWhoosh(pitchMultiplier: number = 1.0) {
    this.playPatch('tubeWhoosh', pitchMultiplier);
  }

  public playLoopWhoosh(speedRatio: number = 1.0) {
    this.playPatch('loopWhoosh', 0.85 + Math.min(1.5, speedRatio) * 0.3);
  }

  public playWaterSplash(entering: boolean = true) {
    this.playPatch('waterSplash', entering ? 1.0 : 1.25);
  }

  public playDrownWarn(step: number = 5) {
    const mult = 1 + (5 - Math.max(0, Math.min(5, step))) * 0.08;
    this.playPatch('drownWarn', mult, { bypassCooldown: true });
  }

  public playDrown() {
    this.playPatch('drown', 1.0, { bypassCooldown: true });
  }

  public playGimmickBounce(mult: number = 1.0) {
    this.playPatch('gimmickBounce', mult);
  }

  public playCannonFire() {
    this.playPatch('cannonFire', 1.0, { bypassCooldown: true });
  }

  public playPulleyZip() {
    this.playPatch('pulleyZip', 0.95 + Math.random() * 0.12);
  }

  public playCrumble() {
    this.playPatch('crumble', 0.9 + Math.random() * 0.2);
  }

  public playGravityFlip() {
    this.playPatch('tubeWhoosh', 1.35);
  }

  public playBumper() {
    this.playPatch('spring', 1.45);
  }

  public playLaser() {
    this.playPatch('spindashRelease', 1.6);
  }

  private playTone(
    freq: number,
    wave: OscillatorType = 'square',
    durationMs: number = 140,
    volume: number = 0.14
  ) {
    if (this.muted || this.sfxVolume <= 0.005) return;
    const ctx = this.getContext();
    const dest = this.getSfxDestination();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const dur = Math.max(0.03, durationMs / 1000);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  public playShieldGet() {
    const ctx = this.getContext();
    if (!ctx) return;
    [392.0, 493.88, 587.33, 783.99].forEach((freq, i) => {
      setTimeout(() => {
        this.playTone(freq, 'triangle', 110, 0.14);
      }, i * 45);
    });
  }

  public playCheckpoint() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      setTimeout(() => {
        this.playTone(freq, 'square', 110, 0.13);
      }, i * 50);
    });
  }

  public playGoalPost() {
    [523.25, 587.33, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      setTimeout(() => {
        this.playTone(freq, 'square', 160, 0.15);
      }, i * 65);
    });
  }
}

export const soundFX = new SoundEngine();
