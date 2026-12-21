export const records = ["Blue Hour · jazz", "Glass FM · dub", "Last Train · techno"];
export const bpm = [72, 94, 119];
export const beatStep = (now: number, record: number) => Math.floor((now * bpm[record]) / 15000);
// Clock-aligned original loops. Only the record number travels over the network.
export class Radio {
  ctx?: AudioContext;
  last = -1;
  private noise?: AudioBuffer;
  private previousRecord = -1;
  private drum(row: number) {
    const a = this.ctx!;
    const t = a.currentTime;
    const gain = a.createGain();
    gain.connect(a.destination);
    if (row === 0) {
      const kick = a.createOscillator();
      kick.frequency.setValueAtTime(135, t);
      kick.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      gain.gain.setValueAtTime(0.34, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      kick.connect(gain);
      kick.start(t);
      kick.stop(t + 0.3);
      return;
    }
    if (!this.noise) {
      this.noise = a.createBuffer(1, Math.ceil(a.sampleRate * 0.25), a.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const src = a.createBufferSource(),
      filter = a.createBiquadFilter();
    src.buffer = this.noise;
    filter.type = row === 1 ? "bandpass" : "highpass";
    filter.frequency.value = row === 1 ? 1500 : 7100;
    gain.gain.setValueAtTime(row === 1 ? 0.2 : 0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (row === 1 ? 0.17 : 0.055));
    src.connect(filter).connect(gain);
    src.start(t);
  }
  async toggle() {
    const a = (this.ctx ??= new AudioContext());
    if (this.last !== -1 && a.state === "running") {
      await a.suspend();
      return false;
    }
    await a.resume();
    return true;
  }
  play(i: number) {
    const a = this.ctx;
    if (!a || a.state !== "running") return;
    const f = [261.63, 293.66, 329.63, 392, 440, 493.88, 523.25, 587.33][i];
    for (const harmonic of [1, 2, 3]) {
      const o = a.createOscillator(),
        g = a.createGain(),
        t = a.currentTime;
      o.frequency.value = f * harmonic;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12 / harmonic ** 2, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.65 / harmonic);
      o.connect(g).connect(a.destination);
      o.start();
      o.stop(t + 1.7);
    }
  }
  tick(now: number, record: number, pattern: number[] = []) {
    const a = this.ctx;
    if (!a || a.state !== "running") return;
    const sixteenth = beatStep(now, record);
    if (this.last === sixteenth && this.previousRecord === record) return;
    const prev = this.last;
    this.last = sixteenth;
    this.previousRecord = record;
    pattern.forEach((row, i) => {
      if (row & (1 << (sixteenth % 16))) this.drum(i);
    });
    const n = Math.floor(sixteenth / 2);
    if (n === Math.floor(prev / 2)) return;
    const step = n % 8,
      bar = Math.floor(n / 8) % 4;
    const note = (
      m: number,
      len: number,
      vol: number,
      type: OscillatorType = "sine",
      delay = 0,
      kick = false,
    ) => {
      const t = a.currentTime + delay,
        o = a.createOscillator(),
        g = a.createGain();
      o.type = type;
      o.frequency.value = 440 * 2 ** ((m - 69) / 12);
      if (kick) o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + len + 0.01);
    };
    const chord = [
      [38, 53, 57, 60, 64],
      [43, 53, 59, 62, 69],
      [36, 52, 55, 59, 62],
      [41, 52, 57, 60, 67],
    ][bar];
    if (step === 0 || step === 5)
      chord.slice(1).forEach((m, i) => note(m, record ? 1 : 2, 0.034, "triangle", i * 0.018));
    if (!(step % 2)) note(chord[0] + (step === 4 ? 7 : 0), 0.67, 0.1);
    if (!pattern[0] && record && n % (record === 2 ? 2 : 4) === 0) note(48, 0.28, 0.14, "sine", 0, true);
    if (!pattern[2] && step % 2) note(99, 0.055, record ? 0.015 : 0.006, "triangle", record ? 0 : 0.065);
    if ([0, 3, 6].includes(step) || record === 2)
      note(
        chord[1 + (Math.floor((n * 7) / 3) % 4)] + 12,
        record === 2 ? 0.21 : 1.1,
        0.034,
        "sine",
        step === 3 ? 0.065 : 0,
      );
  }
}
