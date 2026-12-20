import { Sounds } from "./sounds";
/**
 * Tiny procedural soundscape: soft rain through a window, plus a chime when a
 * focus/break phase ends. No audio files needed.
 */
export class Ambience {
  mix = new Sounds();
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private _muted = false;

  get muted() {
    return this._muted;
  }

  get running() {
    return this.ctx?.state === "running";
  }

  /** must be called from a user gesture the first time */
  async start() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") await this.ctx.resume().catch(() => {});
      return;
    }
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;

    const ctx = new AC();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this._muted ? 0 : 1;
    master.connect(ctx.destination);
    this.master = master;
    const rain = this.mix.build(ctx,master);

    const sampleRate = ctx.sampleRate;
    const seconds = 4;
    const buffer = ctx.createBuffer(1, sampleRate * seconds, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // low body of the rain
    const body = ctx.createBufferSource();
    body.buffer = buffer;
    body.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1100;
    lp.Q.value = 0.5;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.055;
    body.connect(lp).connect(bodyGain).connect(rain);
    body.start();
    this.sources.push(body);

    // gentle swell so it feels alive
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.018;
    lfo.connect(lfoGain).connect(bodyGain.gain);
    lfo.start();
    this.sources.push(lfo);

    // high hiss / patter
    const patter = ctx.createBufferSource();
    patter.buffer = buffer;
    patter.loop = true;
    patter.playbackRate.value = 1.13;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 3200;
    bp.Q.value = 0.7;
    const patterGain = ctx.createGain();
    patterGain.gain.value = 0.014;
    patter.connect(bp).connect(patterGain).connect(rain);
    patter.start();
    this.sources.push(patter);

    if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  }

  setMuted(muted: boolean) {
    this._muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.05);
    }
  }

  /** warm bell arpeggio; "focus" marks the start of a break, "break" the end */
  chime(kind: "focus" | "break") {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== "running") return;
    const notes = kind === "focus" ? [784, 988, 1175] : [659, 784, 988, 1319];
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      const t = now + i * 0.17;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.075, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
      osc.connect(g).connect(this.master!);
      osc.start(t);
      osc.stop(t + 2);
    });
  }

  /** soft ui tick */
  blip() {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== "running") return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(740, t + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.04, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.2);
  }
}
