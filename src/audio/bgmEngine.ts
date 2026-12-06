export const BGM_AUDIO_SRC = '/assets/optics_bgm.mp3';
export const BGM_TRACK_DURATION = 109.2;

export interface AudioEnergy {
  bass: number;
  mid: number;
  high: number;
  overall: number;
  beatHit: number;
}

export interface BgmEngineListeners {
  onPlayStateChange?: (playing: boolean) => void;
  onDurationChange?: (duration: number) => void;
  onEnded?: () => void;
}

/**
 * Lightweight 2.6MB original-video BGM audio engine acting as the master timing clock
 * for the real-time 3D WebGL optical modeling stage, with resilient dual-clock fallback
 * and real-time Web Audio FFT beat reactivity.
 */
export class BgmEngine {
  private media: HTMLAudioElement;
  private listeners: BgmEngineListeners;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private gainNode: GainNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private prevBass = 0;
  private smoothedBeat = 0;
  private graphAttached = false;

  // Dual-clock playback state (authoritative audio clock + smooth wall-clock fallback)
  private playing = false;
  private currentSec = 0;
  private wallAnchorMs = 0;
  private anchorSec = 0;
  private volume = 0.85;
  private muted = false;
  private endedEmitted = false;

  private readonly energy: AudioEnergy = {
    bass: 0,
    mid: 0,
    high: 0,
    overall: 0,
    beatHit: 0,
  };

  private inlineBlobUrl: string | null = null;
  private readonly onLoadedMetadataBound: () => void;
  private readonly onCanPlayBound: () => void;
  private readonly onMediaEndedBound: () => void;

  constructor(listeners: BgmEngineListeners = {}) {
    this.listeners = listeners;

    // Never set crossOrigin = 'anonymous' on same-origin preview URLs so session cookies stay intact
    this.media = document.createElement('audio');
    this.media.preload = 'auto';
    this.media.volume = this.volume;
    this.media.muted = this.muted;

    const inlineBgm = (window as unknown as { __OPTICS_INLINE_BGM__?: string }).__OPTICS_INLINE_BGM__;
    if (inlineBgm) {
      try {
        const binary = window.atob(inlineBgm);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: 'audio/mpeg' });
        this.inlineBlobUrl = URL.createObjectURL(blob);
        this.media.src = this.inlineBlobUrl;
      } catch {
        this.media.src = `data:audio/mpeg;base64,${inlineBgm}`;
      }
    } else {
      this.media.src = BGM_AUDIO_SRC;
    }

    this.onLoadedMetadataBound = () => {
      this.listeners.onDurationChange?.(this.getDuration());
    };

    this.onCanPlayBound = () => {
      if (this.playing && this.media.paused) {
        void this.syncMediaAndPlay();
      }
    };

    this.onMediaEndedBound = () => {
      this.handleReachEnd();
    };

    this.media.addEventListener('loadedmetadata', this.onLoadedMetadataBound);
    this.media.addEventListener('canplay', this.onCanPlayBound);
    this.media.addEventListener('ended', this.onMediaEndedBound);
  }

  private handleReachEnd(): void {
    if (this.endedEmitted) return;
    this.endedEmitted = true;
    const dur = this.getDuration();
    this.playing = false;
    this.currentSec = dur;
    this.anchorSec = dur;
    this.media.pause();
    this.listeners.onPlayStateChange?.(false);
    this.listeners.onEnded?.();
  }

  private async tryAttachAnalyser(): Promise<void> {
    if (this.graphAttached) {
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        try {
          await this.audioCtx.resume();
        } catch {
          // Ignore resume failure
        }
      }
      return;
    }

    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return;

      const ctx = new AudioContextCtor();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state !== 'running') {
        ctx.close().catch(() => {});
        return;
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.52;

      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : this.volume;

      const source = ctx.createMediaElementSource(this.media);
      source.connect(analyser);
      analyser.connect(gain);
      gain.connect(ctx.destination);

      this.audioCtx = ctx;
      this.analyser = analyser;
      this.gainNode = gain;
      this.sourceNode = source;
      this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.graphAttached = true;
    } catch {
      this.graphAttached = false;
    }
  }

  private async syncMediaAndPlay(): Promise<boolean> {
    try {
      if (this.media.readyState >= 1) {
        const diff = Math.abs(this.media.currentTime - this.currentSec);
        if (diff > 0.35 && Number.isFinite(this.currentSec)) {
          this.media.currentTime = Math.min(this.currentSec, Math.max(0, this.getDuration() - 0.05));
        }
      }
      await this.media.play();
      void this.tryAttachAnalyser();
      return true;
    } catch {
      return false;
    }
  }

  public async play(): Promise<boolean> {
    const dur = this.getDuration();
    if (this.currentSec >= dur - 0.15) {
      this.currentSec = 0;
      this.anchorSec = 0;
      try {
        this.media.currentTime = 0;
      } catch {
        // Ignore seek before metadata ready
      }
    }

    this.endedEmitted = false;
    this.playing = true;
    this.anchorSec = this.currentSec;
    this.wallAnchorMs = performance.now();
    this.listeners.onPlayStateChange?.(true);

    return this.syncMediaAndPlay();
  }

  public pause(): void {
    this.currentSec = this.getCurrentTime();
    this.anchorSec = this.currentSec;
    this.playing = false;
    this.media.pause();
    this.listeners.onPlayStateChange?.(false);
  }

  public seek(seconds: number): void {
    const dur = this.getDuration();
    const clamped = Math.max(0, Math.min(seconds, dur));
    if (!Number.isFinite(clamped)) return;

    this.currentSec = clamped;
    this.anchorSec = clamped;
    this.wallAnchorMs = performance.now();
    if (clamped < dur - 0.2) {
      this.endedEmitted = false;
    }

    try {
      if (this.media.readyState >= 1) {
        this.media.currentTime = clamped;
      }
    } catch {
      // Syncs automatically once loaded
    }
  }

  public setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.volume = clamped;
    this.media.volume = clamped;
    if (this.gainNode) {
      this.gainNode.gain.value = this.muted ? 0 : clamped;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.media.muted = muted;
    if (this.gainNode) {
      this.gainNode.gain.value = muted ? 0 : this.volume;
    }
    if (!muted && this.playing && this.media.paused) {
      void this.syncMediaAndPlay();
    }
  }

  public getCurrentTime(): number {
    const dur = this.getDuration();

    if (this.playing) {
      const audioActivelyRunning =
        !this.media.paused &&
        !this.media.ended &&
        this.media.readyState >= 2 &&
        Number.isFinite(this.media.currentTime);

      if (audioActivelyRunning) {
        const mt = this.media.currentTime;
        if (mt > 0.02 || this.anchorSec === 0) {
          this.currentSec = mt;
          this.anchorSec = mt;
          this.wallAnchorMs = performance.now();
          return Math.min(mt, dur);
        }
      }

      const elapsedSec = (performance.now() - this.wallAnchorMs) / 1000;
      const next = this.anchorSec + Math.max(0, elapsedSec);
      if (next >= dur) {
        this.handleReachEnd();
        return dur;
      }
      this.currentSec = next;
      return next;
    }

    return Math.max(0, Math.min(this.currentSec, dur));
  }

  public getDuration(): number {
    const d = this.media.duration;
    return Number.isFinite(d) && d > 1 ? d : BGM_TRACK_DURATION;
  }

  public isPaused(): boolean {
    return !this.playing;
  }

  /**
   * Computes a razor-sharp beat impulse locked to the measured 145.10 BPM climax grid
   * (drop at 70.58s, beat = 0.4135s) and major accent hits in optics_bgm.mp3.
   */
  private computeClimaxBeatPulse(trackSec: number): number {
    if (trackSec < 70.52 || trackSec > 108.55) return 0;

    // Exact 145.10 BPM kick grid starting from the 70.58s drop
    const beatPeriod = 0.4135;
    const rel = trackSec - 70.58;
    const beatIdx = Math.floor(rel / beatPeriod);
    const beatAge = rel - beatIdx * beatPeriod;
    const isDownbeat = beatIdx % 4 === 0;
    const gridKick =
      beatAge >= 0 && beatAge < 0.24
        ? Math.exp(-beatAge * (isDownbeat ? 11.5 : 15.0)) * (isDownbeat ? 0.78 : 0.48)
        : 0;

    // Measured high-impact accent slams in the closing sequence
    const majorSlams = [
      70.58, 75.56, 77.2, 82.96, 88.64, 90.32, 93.6, 94.84, 96.08, 96.92,
      98.56, 101.04, 103.52, 105.2, 106.44, 108.08,
    ];
    let accent = 0;
    for (let i = 0; i < majorSlams.length; i++) {
      const dt = trackSec - majorSlams[i];
      if (dt >= 0 && dt < 0.42) {
        accent = Math.max(accent, Math.exp(-dt * 7.8));
      }
    }

    // Fade out cleanly after the final 108.08s hit
    const endFade = trackSec > 108.2 ? Math.max(0, 1 - (trackSec - 108.2) / 0.45) : 1;
    return Math.min(1, Math.max(gridKick, accent) * endFade);
  }

  public sampleEnergy(elapsedSec: number): AudioEnergy {
    const trackSec = this.getCurrentTime();
    const clockBeat = this.playing ? this.computeClimaxBeatPulse(trackSec) : 0;

    if (this.analyser && this.freqData && this.playing && !this.media.paused) {
      this.analyser.getByteFrequencyData(this.freqData);
      const len = this.freqData.length;
      let bassSum = 0;
      let midSum = 0;
      let highSum = 0;

      const bassEnd = Math.min(10, len);
      const midEnd = Math.min(44, len);

      for (let i = 0; i < bassEnd; i++) bassSum += this.freqData[i];
      for (let i = bassEnd; i < midEnd; i++) midSum += this.freqData[i];
      for (let i = midEnd; i < len; i++) highSum += this.freqData[i];

      const bass = bassSum / (bassEnd * 255);
      const mid = midSum / ((midEnd - bassEnd) * 255);
      const high = highSum / (Math.max(1, len - midEnd) * 255);

      const bassDelta = Math.max(0, bass - this.prevBass);
      this.prevBass = bass * 0.62 + this.prevBass * 0.38;
      this.smoothedBeat = Math.max(bassDelta * 4.2, this.smoothedBeat * 0.80);

      this.energy.bass = Math.max(bass, clockBeat * 0.55);
      this.energy.mid = mid;
      this.energy.high = high;
      this.energy.overall = this.energy.bass * 0.5 + mid * 0.35 + high * 0.15;
      this.energy.beatHit = Math.min(1, Math.max(this.smoothedBeat, clockBeat));
      return this.energy;
    }

    if (this.playing) {
      const pulse = 0.28 + 0.14 * Math.sin(elapsedSec * 2.6) + 0.08 * Math.sin(elapsedSec * 5.2);
      const hit = Math.max(0, Math.sin(elapsedSec * 2.6) - 0.72) * 1.4;
      this.energy.bass = Math.max(pulse, clockBeat * 0.68);
      this.energy.mid = pulse * 0.85;
      this.energy.high = pulse * 0.65;
      this.energy.overall = this.energy.bass;
      this.energy.beatHit = Math.min(1, Math.max(hit, clockBeat));
      return this.energy;
    }

    const gentle = 0.16 + 0.08 * Math.sin(elapsedSec * 1.4);
    this.energy.bass = gentle;
    this.energy.mid = gentle * 0.8;
    this.energy.high = gentle * 0.6;
    this.energy.overall = gentle;
    this.energy.beatHit = 0;
    return this.energy;
  }

  public dispose(): void {
    this.playing = false;
    this.media.removeEventListener('loadedmetadata', this.onLoadedMetadataBound);
    this.media.removeEventListener('canplay', this.onCanPlayBound);
    this.media.removeEventListener('ended', this.onMediaEndedBound);
    this.media.pause();
    this.media.src = '';
    if (this.inlineBlobUrl) {
      URL.revokeObjectURL(this.inlineBlobUrl);
      this.inlineBlobUrl = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
