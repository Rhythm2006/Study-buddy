export const tracks = ["Rain", "Fireplace", "Pages", "Typing", "Wind", "Purring", "Piano", "Café"];
export const presets: Record<string, number[]> = {
  "Rainy Midnight": [75, 18, 12, 0, 35, 10, 0, 0],
  "Winter Cabin": [0, 74, 24, 0, 32, 34, 25, 0],
  "Sunday Morning": [0, 10, 18, 15, 12, 22, 50, 14],
  "Quiet Café": [12, 0, 15, 32, 0, 0, 24, 52],
};
export class Sounds {
  levels: number[] = JSON.parse(localStorage.getItem("cozy:mix") || "null") ?? [55, 36, 12, 0, 10, 0, 0, 0];
  gains: GainNode[] = [];
  set(i: number, value: number) {
    this.levels[i] = value;
    const node = this.gains[i];
    if (node) node.gain.setTargetAtTime(value / 100, node.context.currentTime, 0.08);
    localStorage.setItem("cozy:mix", JSON.stringify(this.levels));
  }
  build(ctx: AudioContext, master: GainNode) {
    // Generate independent loops once, with quiet boundaries and differing periods.
    return tracks.map((_, i) => {
      const gain = ctx.createGain();
      gain.gain.value = this.levels[i] / 100;
      gain.connect(master);
      this.gains.push(gain);
      if (!i) return gain;
      const hz = 16000,
        seconds = 11 + i;
      const buffer = ctx.createBuffer(1, hz * seconds, hz),
        data = buffer.getChannelData(0);
      const wave = (cycles: number) => Math.sin(2 * Math.PI * cycles);
      let low = 0;
      for (let n = 0; n < data.length; n++) {
        const t = n / hz,
          noise = Math.random() * 2 - 1;
        low += 0.04 * (noise - low);
        if (i === 1) data[n] = low * 0.16;
        if (i === 4) data[n] = low * 0.32 * (0.55 + 0.35 * wave(t / 7));
        if (i === 5)
          data[n] =
            (0.04 * wave(48 * t) + 0.02 * wave(72 * t) + low * 0.08) *
            (0.55 + 0.35 * wave(t / 3)) *
            (0.8 + 0.2 * wave(t * 24));
        if (i === 7) data[n] = low * 0.13;
      }
      function pulse(start: number, d: number, f: number, vol: number) {
        for (let j = 0; j < d * hz; j++) {
          const k = Math.floor(start * hz) + j;
          if (k >= data.length) break;
          const t = j / hz;
          const envelope = f ? Math.min(1, t * 140) * Math.exp((-6 * t) / d) : Math.sin((Math.PI * t) / d);
          data[k] += vol * envelope * (f ? wave(f * t) + 0.24 * wave(2 * f * t) : Math.random() * 2 - 1);
        }
      }
      if (i === 1)
        for (let n = 0; n < 60; n++) pulse(Math.random() * seconds, 0.004 + Math.random() * 0.02, 0, 0.04);
      if (i === 2)
        for (const s of [2, 10]) {
          pulse(s, 0.17, 0, 0.027);
          pulse(s + 0.13, 0.33, 0, 0.017);
        }
      if (i === 3)
        for (let n = 0; n < 65; n++) {
          const t = Math.random() * seconds;
          if (t % 5 < 3) {
            pulse(t, 0.02, 0, 0.034);
            pulse(t, 0.065, 240 + Math.random() * 180, 0.04);
          }
        }
      if (i === 6)
        [261.63, 392, 493.88, 587.33, 329.63, 440, 523.25, 392, 293.66, 349.23, 440, 329.63].forEach(
          (f, j) => {
            pulse(j * 1.3, 2.3, f, 0.073);
            if (j % 4 === 0) pulse(j * 1.3, 3, f / 2, 0.05);
          },
        );
      if (i === 7) {
        for (let j = 0; j < 90; j++)
          pulse(Math.random() * seconds, 0.2 + Math.random() * 0.6, 135 + Math.random() * 180, 0.009);
        for (const s of [3, 3.14, 12]) pulse(s, 0.45, 1550 + Math.random() * 500, 0.025);
      }
      for (let n = 0; n < 1600; n++) {
        data[n] *= n / 1600;
        data[data.length - 1 - n] *= n / 1600;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      source.start();
      return gain;
    })[0];
  }
}
