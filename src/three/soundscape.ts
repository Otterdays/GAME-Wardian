/**
 * Fully synthesized (Web Audio API) ambience and foley for the conservatory.
 * No audio assets: every sound comes from looped noise buffers and oscillators.
 */

export interface SoundscapeParams {
  rain: number;
  mist: number;
  nightFactor: number;
  windSway: number;
  isInsideGlass: boolean;
  camDist: number;
  nearWater: number; // 0..1 proximity to tarn/stream/dew pool
}

const MASTER_LEVEL = 0.8;
const PARAM_INTERVAL = 0.06; // seconds between ambience automation writes
const SILENCE = 0.0001;

// D5, F#5, A5, B5, E6
const HARP_NOTES: readonly number[] = [587.33, 739.99, 880.0, 987.77, 1318.51];

type NoiseColor = 'white' | 'pink' | 'brown';

interface AmbienceNodes {
  shimmerGain: GainNode;
  shimmerTone: BiquadFilterNode;
  bodyGain: GainNode;
  bodyTone: BiquadFilterNode;
  windLowFilter: BiquadFilterNode;
  windHighFilter: BiquadFilterNode;
  windLowGain: GainNode;
  windHighGain: GainNode;
  windLowDepth: GainNode;
  windHighDepth: GainNode;
  hearthGain: GainNode;
  waterGain: GainNode;
}

function clamp01(v: number): number {
  return v > 0 ? (v < 1 ? v : 1) : 0; // NaN falls through to 0
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Builds a seamlessly looping noise buffer normalised to a predictable loudness. */
function createNoiseBuffer(ctx: AudioContext, color: NoiseColor, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const fade = Math.floor(ctx.sampleRate * 0.08);
  const raw = new Float32Array(length + fade);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let brown = 0;

  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    if (color === 'pink') {
      // Paul Kellet's economy pink filter
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      raw[i] = b0 + b1 + b2 + white * 0.1848;
    } else if (color === 'brown') {
      brown = (brown + 0.02 * white) / 1.02;
      raw[i] = brown;
    } else {
      raw[i] = white;
    }
  }

  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let energy = 0;
  for (let i = 0; i < length; i++) {
    let sample = raw[i];
    if (i < fade) {
      // Equal-power crossfade of the overflow tail into the head hides the loop seam
      const t = i / fade;
      sample = raw[i] * Math.sqrt(t) + raw[length + i] * Math.sqrt(1 - t);
    }
    data[i] = sample;
    energy += sample * sample;
  }

  if (color !== 'white') {
    const scale = 0.22 / Math.sqrt(energy / length || 1);
    for (let i = 0; i < length; i++) {
      data[i] = Math.max(-1, Math.min(1, data[i] * scale));
    }
  }
  return buffer;
}

export class ConservatorySoundscape {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private whiteBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;
  private ambience: AmbienceNodes | null = null;

  private enabled = false;
  private disposed = false;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly loops: AudioScheduledSourceNode[] = [];
  private readonly nodes: AudioNode[] = [];
  private readonly oneShots = new Set<AudioScheduledSourceNode>();

  // Timers in AudioContext seconds (0 = not armed)
  private nextParamAt = 0;
  private nextCrackleAt = 0;
  private nextOwlAt = 0;
  private nextHarpAt = 0;
  private lastWhooshAt = -1;
  private lastResumeAttempt = 0; // wall-clock ms, since ctx time is frozen while suspended

  setEnabled(enabled: boolean): void {
    if (this.disposed) return;
    this.enabled = enabled;

    if (this.suspendTimer !== null) {
      clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }

    if (enabled && !this.ctx) this.init();
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;

    if (enabled) {
      this.resume();
      this.nextParamAt = 0;
      this.nextCrackleAt = 0;
      this.nextOwlAt = 0;
      this.nextHarpAt = 0;
    }

    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(enabled ? MASTER_LEVEL : 0, now, enabled ? 0.4 : 0.08);

    if (!enabled) {
      // Park the audio thread once the fade-out has finished
      this.suspendTimer = setTimeout(() => {
        this.suspendTimer = null;
        if (!this.enabled && this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }, 700);
    }
  }

  update(params: SoundscapeParams): void {
    const ctx = this.ctx;
    const a = this.ambience;
    if (!this.enabled || !ctx || !a) return;
    if (ctx.state !== 'running') {
      const wall = Date.now();
      if (wall - this.lastResumeAttempt > 1000) this.resume();
      return;
    }

    const now = ctx.currentTime;
    const rain = clamp01(params.rain);
    const mist = clamp01(params.mist);
    const night = clamp01(params.nightFactor);
    const sway = clamp01(params.windSway);
    const water = clamp01(params.nearWater);
    const dist = Number.isFinite(params.camDist) ? Math.max(0, params.camDist) : 20;

    const glassNear = params.isInsideGlass ? 1 : clamp01((28 - dist) / 14);
    const hearthNear = params.isInsideGlass ? 1 : clamp01((36 - dist) / 22);
    const farness = clamp01((dist - 12) / 60);

    if (now >= this.nextParamAt) {
      this.nextParamAt = now + PARAM_INTERVAL;
      const T = 0.35;

      // Rain: tapping shimmer on the glass roof + muffled pine-canopy body
      const rainCurve = Math.pow(rain, 0.8);
      a.shimmerGain.gain.setTargetAtTime(rainCurve * (0.09 + glassNear * 0.33), now, T);
      a.shimmerTone.frequency.setTargetAtTime(2400 + glassNear * 800, now, T);
      a.bodyGain.gain.setTargetAtTime(rainCurve * (params.isInsideGlass ? 0.26 : 0.4), now, T);
      a.bodyTone.frequency.setTargetAtTime(650 + rain * 300, now, T);

      // Wind: deeper, more resonant and louder with distance and nightfall
      const eerie = clamp01(farness * 0.65 + night * 0.45);
      const shelter = params.isInsideGlass ? 0.4 : 1;
      const windLevel = (0.12 + sway * 0.88) * (0.35 + eerie * 0.65) * shelter;
      const lowFreq = 380 - eerie * 160;
      const highFreq = 820 - eerie * 250;
      a.windLowFilter.frequency.setTargetAtTime(lowFreq, now, 1.2);
      a.windHighFilter.frequency.setTargetAtTime(highFreq, now, 1.2);
      a.windLowFilter.Q.setTargetAtTime(3 + eerie * 4, now, 1.2);
      a.windHighFilter.Q.setTargetAtTime(5 + eerie * 7, now, 1.2);
      a.windLowDepth.gain.setTargetAtTime(lowFreq * (0.14 + sway * 0.2), now, 1.2);
      a.windHighDepth.gain.setTargetAtTime(highFreq * (0.1 + eerie * 0.22), now, 1.2);
      a.windLowGain.gain.setTargetAtTime(windLevel * 0.55, now, 0.8);
      a.windHighGain.gain.setTargetAtTime(windLevel * (0.14 + eerie * 0.24), now, 0.8);

      a.hearthGain.gain.setTargetAtTime(hearthNear * 0.15, now, 0.6);
      a.waterGain.gain.setTargetAtTime(water * 0.32, now, T);
    }

    // Hearth crackle: irregular tiny ticks, occasionally in quick clusters
    if (hearthNear > 0.05) {
      if (now >= this.nextCrackleAt) {
        this.noiseBurst(now + 0.01, rand(0.008, 0.028), rand(0.012, 0.075) * hearthNear, 'bandpass', rand(1100, 3800), rand(800, 2600), 1.6, 0.001);
        this.nextCrackleAt = now + (Math.random() < 0.3 ? rand(0.03, 0.1) : rand(0.18, 0.95));
      }
    }

    if (night > 0.55) {
      if (this.nextOwlAt === 0) {
        this.nextOwlAt = now + rand(7, 15);
      } else if (now >= this.nextOwlAt) {
        this.playOwl(now + 0.05, (params.isInsideGlass ? 0.6 : 1) * (0.7 + farness * 0.3));
        this.nextOwlAt = now + rand(18, 32);
      }
    } else {
      this.nextOwlAt = 0;
    }

    const magic = Math.max(mist, night);
    if (magic > 0.6) {
      if (this.nextHarpAt === 0) {
        this.nextHarpAt = now + rand(5, 12);
      } else if (now >= this.nextHarpAt) {
        this.playHarp(now + 0.05, 0.016 + magic * 0.016);
        this.nextHarpAt = now + rand(11, 26);
      }
    } else {
      this.nextHarpAt = 0;
    }
  }

  playSpritz(): void {
    const now = this.foleyTime();
    if (now < 0) return;
    this.noiseBurst(now, 0.42, 0.17, 'highpass', 3400, 2300, 0.7, 0.025);
    this.noiseBurst(now, 0.3, 0.09, 'bandpass', 6200, 4200, 1.1, 0.012);
    this.noiseBurst(now, 0.035, 0.07, 'bandpass', 1800, 1200, 2, 0.002); // pump actuator
  }

  playPlant(type: string): void {
    const now = this.foleyTime();
    if (now < 0) return;

    // Damp soil: pitched-down body plus a wet low-passed scuff
    this.tone(now, 0.2, 0.22, 'sine', 130, 52, 0.006);
    this.noiseBurst(now, 0.14, 0.17, 'lowpass', 750, 180, 0.8, 0.004);

    const t = now + 0.045;
    switch (type) {
      case 'fern':
        this.noiseBurst(t, 0.22, 0.045, 'bandpass', 3200, 5200, 1.2, 0.05); // frond rustle
        this.tone(t + 0.03, 0.5, 0.05, 'sine', 659.25, 659.25, 0.012);
        this.tone(t + 0.1, 0.55, 0.036, 'sine', 987.77, 987.77, 0.012);
        break;
      case 'moss':
        this.tone(t, 0.45, 0.13, 'sine', 196, 174, 0.04);
        this.tone(t, 0.35, 0.04, 'triangle', 293.66, 270, 0.05);
        break;
      case 'stone':
        this.noiseBurst(t, 0.05, 0.16, 'bandpass', 2100, 1700, 5, 0.001);
        this.tone(t, 0.13, 0.08, 'sine', 523, 480, 0.002);
        this.tone(t, 0.07, 0.035, 'sine', 1397, 1330, 0.001);
        break;
      case 'driftwood':
        this.tone(t, 0.13, 0.16, 'triangle', 240, 185, 0.002);
        this.tone(t, 0.08, 0.07, 'sine', 612, 540, 0.002);
        this.noiseBurst(t, 0.04, 0.12, 'bandpass', 900, 700, 4, 0.001);
        break;
      case 'mushroom':
        this.tone(t, 0.7, 0.06, 'sine', 440, 466.16, 0.03);
        this.tone(t + 0.09, 0.65, 0.042, 'sine', 739.99, 739.99, 0.035);
        this.tone(t + 0.17, 0.6, 0.024, 'triangle', 880, 880, 0.04);
        break;
      case 'crystal':
        // Inharmonic bell partials with a slightly detuned twin for sparkle
        this.tone(t, 1.6, 0.06, 'sine', 1318.51, 1318.51, 0.004);
        this.tone(t, 1.4, 0.028, 'sine', 1323.5, 1323.5, 0.004);
        this.tone(t + 0.01, 0.9, 0.028, 'sine', 3638, 3638, 0.003);
        this.tone(t + 0.07, 1.2, 0.034, 'sine', 1975.53, 1975.53, 0.004);
        this.tone(t + 0.14, 0.8, 0.016, 'sine', 2637, 2637, 0.003);
        break;
      default:
        this.tone(t, 0.4, 0.045, 'sine', 587.33, 587.33, 0.012);
    }
  }

  playSelect(): void {
    const now = this.foleyTime();
    if (now < 0) return;
    this.noiseBurst(now, 0.018, 0.06, 'bandpass', 3600, 3000, 3, 0.001);
    this.tone(now, 0.11, 0.045, 'sine', 1760, 1730, 0.002);
    this.tone(now, 0.06, 0.018, 'sine', 4120, 4080, 0.001);
  }

  playCameraWhoosh(): void {
    const now = this.foleyTime();
    if (now < 0 || now - this.lastWhooshAt < 0.2) return;
    this.lastWhooshAt = now;
    this.noiseBurst(now, 0.3, 0.09, 'lowpass', 260, 1900, 0.9, 0.16);
    this.noiseBurst(now + 0.22, 0.38, 0.065, 'lowpass', 1900, 220, 0.9, 0.05);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    if (this.suspendTimer !== null) {
      clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }

    const stop = (source: AudioScheduledSourceNode) => {
      try {
        source.stop();
      } catch {
        // already stopped
      }
      source.disconnect();
    };
    this.loops.forEach(stop);
    this.oneShots.forEach(stop);
    this.nodes.forEach((node) => node.disconnect());
    this.loops.length = 0;
    this.nodes.length = 0;
    this.oneShots.clear();

    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.master = null;
    this.ambience = null;
    this.whiteBuffer = null;
    this.pinkBuffer = null;
    this.brownBuffer = null;
  }

  // ---- graph construction ----

  private init(): void {
    if (typeof window === 'undefined') return;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    let ctx: AudioContext;
    try {
      ctx = new Ctor();
    } catch {
      return; // no audio device / context limit reached: stay silent
    }
    this.ctx = ctx;

    this.whiteBuffer = createNoiseBuffer(ctx, 'white', 2);
    this.pinkBuffer = createNoiseBuffer(ctx, 'pink', 5.3);
    this.brownBuffer = createNoiseBuffer(ctx, 'brown', 6.7);

    const master = this.gain(0);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.005;
    limiter.release.value = 0.2;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    this.nodes.push(limiter);
    this.master = master;

    // Rain on glass
    const shimmerHigh = this.filter('highpass', 2200, 0.6);
    const shimmerTone = this.filter('bandpass', 2800, 0.7);
    const shimmerGain = this.gain(0);
    this.loop(this.pinkBuffer).connect(shimmerHigh);
    shimmerHigh.connect(shimmerTone);
    shimmerTone.connect(shimmerGain);
    shimmerGain.connect(master);
    // Uneven patter so the roof does not read as static hiss
    this.lfo(5.7, 0.14, shimmerTone.Q);
    this.lfo(0.31, 220, shimmerTone.detune);

    // Rain in the pines
    const bodyTone = this.filter('bandpass', 780, 0.55);
    const bodySoft = this.filter('lowpass', 1600, 0.5);
    const bodyGain = this.gain(0);
    this.loop(this.pinkBuffer).connect(bodyTone);
    bodyTone.connect(bodySoft);
    bodySoft.connect(bodyGain);
    bodyGain.connect(master);

    // Alpine wind: two resonant bands, each with its own slow sweep and swell
    const windLowFilter = this.filter('bandpass', 340, 4);
    const windLowSwell = this.gain(1);
    const windLowGain = this.gain(0);
    this.loop(this.pinkBuffer).connect(windLowFilter);
    windLowFilter.connect(windLowSwell);
    windLowSwell.connect(windLowGain);
    windLowGain.connect(master);
    const windLowDepth = this.lfo(0.08, 60, windLowFilter.frequency);
    this.lfo(0.11, 0.35, windLowSwell.gain);

    const windHighFilter = this.filter('bandpass', 760, 7);
    const windHighSwell = this.gain(1);
    const windHighGain = this.gain(0);
    this.loop(this.pinkBuffer).connect(windHighFilter);
    windHighFilter.connect(windHighSwell);
    windHighSwell.connect(windHighGain);
    windHighGain.connect(master);
    const windHighDepth = this.lfo(0.13, 90, windHighFilter.frequency);
    this.lfo(0.19, 0.45, windHighSwell.gain);

    // Hearth rumble
    const hearthFilter = this.filter('lowpass', 180, 0.8);
    const hearthFlicker = this.gain(1);
    const hearthGain = this.gain(0);
    this.loop(this.brownBuffer).connect(hearthFilter);
    hearthFilter.connect(hearthFlicker);
    hearthFlicker.connect(hearthGain);
    hearthGain.connect(master);
    this.lfo(0.43, 0.16, hearthFlicker.gain);
    this.lfo(1.9, 0.07, hearthFlicker.gain);

    // Stream and tarn babble
    const waterLow = this.filter('bandpass', 980, 3.2);
    const waterHigh = this.filter('bandpass', 1320, 5);
    const waterBurble = this.gain(1);
    const waterGain = this.gain(0);
    const waterSource = this.loop(this.pinkBuffer);
    waterSource.connect(waterLow);
    waterSource.connect(waterHigh);
    waterLow.connect(waterBurble);
    waterHigh.connect(waterBurble);
    waterBurble.connect(waterGain);
    waterGain.connect(master);
    this.lfo(0.73, 90, waterLow.frequency);
    this.lfo(2.9, 45, waterLow.frequency);
    this.lfo(1.37, 80, waterHigh.frequency);
    this.lfo(4.3, 0.18, waterBurble.gain);

    this.ambience = {
      shimmerGain,
      shimmerTone,
      bodyGain,
      bodyTone,
      windLowFilter,
      windHighFilter,
      windLowGain,
      windHighGain,
      windLowDepth,
      windHighDepth,
      hearthGain,
      waterGain,
    };
  }

  private gain(value: number): GainNode {
    const node = this.ctx!.createGain();
    node.gain.value = value;
    this.nodes.push(node);
    return node;
  }

  private filter(type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode {
    const node = this.ctx!.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    this.nodes.push(node);
    return node;
  }

  private loop(buffer: AudioBuffer): AudioBufferSourceNode {
    const source = this.ctx!.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // Random offsets keep layers that share a buffer decorrelated
    source.start(0, Math.random() * buffer.duration);
    this.loops.push(source);
    return source;
  }

  /** Starts a sine LFO on `target`; returns the depth control. */
  private lfo(rate: number, depth: number, target: AudioParam): GainNode {
    const osc = this.ctx!.createOscillator();
    osc.frequency.value = rate;
    const amount = this.gain(depth);
    osc.connect(amount);
    amount.connect(target);
    osc.start();
    this.loops.push(osc);
    return amount;
  }

  private resume(): void {
    this.lastResumeAttempt = Date.now();
    const ctx = this.ctx;
    // Also covers Safari's non-standard 'interrupted' state
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      void ctx.resume().catch(() => {});
    }
  }

  // ---- one-shot voices ----

  private foleyTime(): number {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return -1;
    return this.ctx.currentTime + 0.005;
  }

  private envelope(start: number, duration: number, peak: number, attack: number): GainNode {
    const env = this.ctx!.createGain();
    env.gain.value = 0;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(Math.max(peak, SILENCE), start + attack);
    env.gain.exponentialRampToValueAtTime(SILENCE, start + attack + duration);
    env.gain.linearRampToValueAtTime(0, start + attack + duration + 0.02);
    env.connect(this.master!);
    return env;
  }

  private track(source: AudioScheduledSourceNode, tail: AudioNode, env: GainNode): void {
    this.oneShots.add(source);
    source.onended = () => {
      this.oneShots.delete(source);
      source.disconnect();
      tail.disconnect();
      env.disconnect();
    };
  }

  private tone(
    start: number,
    duration: number,
    peak: number,
    type: OscillatorType,
    fromHz: number,
    toHz: number,
    attack: number,
  ): void {
    const osc = this.ctx!.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, start);
    if (toHz !== fromHz) {
      osc.frequency.exponentialRampToValueAtTime(toHz, start + attack + duration);
    }
    const env = this.envelope(start, duration, peak, attack);
    osc.connect(env);
    this.track(osc, env, env);
    osc.start(start);
    osc.stop(start + attack + duration + 0.04);
  }

  private noiseBurst(
    start: number,
    duration: number,
    peak: number,
    filterType: BiquadFilterType,
    fromHz: number,
    toHz: number,
    q: number,
    attack: number,
  ): void {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = this.whiteBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(fromHz, start);
    filter.frequency.exponentialRampToValueAtTime(toHz, start + attack + duration);
    const env = this.envelope(start, duration, peak, attack);
    source.connect(filter);
    filter.connect(env);
    this.track(source, filter, env);
    source.start(start, Math.random() * 1.5);
    source.stop(start + attack + duration + 0.04);
  }

  /** Distant two-note hoot: ~390 Hz drooping to ~345 Hz, each with a faint overtone. */
  private playOwl(start: number, level: number): void {
    this.tone(start, 0.34, 0.045 * level, 'sine', 392, 374, 0.08);
    this.tone(start, 0.3, 0.006 * level, 'sine', 784, 748, 0.09);
    this.tone(start + 0.56, 0.75, 0.052 * level, 'sine', 384, 345, 0.12);
    this.tone(start + 0.56, 0.6, 0.007 * level, 'sine', 768, 690, 0.14);
  }

  /** Glass-harp / celesta note with a beating twin and airy upper partials. */
  private playHarp(start: number, peak: number): void {
    const f = HARP_NOTES[Math.floor(Math.random() * HARP_NOTES.length)];
    this.tone(start, 3.2, peak, 'sine', f, f, 0.04);
    this.tone(start, 2.8, peak * 0.55, 'sine', f * 1.003, f * 1.003, 0.08);
    this.tone(start + 0.02, 1.5, peak * 0.22, 'sine', f * 2, f * 2, 0.02);
    this.tone(start + 0.05, 0.9, peak * 0.1, 'sine', f * 3.01, f * 3.01, 0.02);
  }
}
