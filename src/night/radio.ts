export const records = ["Jade Window · jazz", "Night Ferry · dub", "Last Train · techno"];
// Clock-aligned original loops. Only the record number travels over the network.
export class Radio {
  ctx?: AudioContext;
  last = -1;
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
  tick(now: number, record: number) {
    const a = this.ctx;
    if (!a || a.state !== "running") return;
    const beat = 60000 / [72, 94, 119][record] / 2;
    const n = Math.floor(now / beat);
    if (n === this.last) return;
    this.last = n;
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
    if (record && n % (record === 2 ? 2 : 4) === 0) note(48, 0.28, 0.14, "sine", 0, true);
    if (step % 2) note(99, 0.055, record ? 0.015 : 0.006, "triangle", record ? 0 : 0.065);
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
