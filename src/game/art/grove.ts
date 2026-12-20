import url from "../../assets/sakura.png";

// Keep the original art at display resolution behind Phaser's transparent pixels.
export const groveImage = new Image();
groveImage.src = url;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const tau = 2 * Math.PI;
const petals = Array.from({ length: 48 }, (_, i) => ({
  x: (i * 137.51) % 340,
  speed: 0.047 + (i % 9) * 0.004,
  offset: (i * 0.618) % 1,
  phase: i * 2.39,
  size: i % 4 === 0 ? 2 : 1,
}));

export function grove(c: CanvasRenderingContext2D, now: number) {
  c.clearRect(0, 0, 320, 180);
  const t = reduced.matches ? 0 : now / 1000;
  c.save();
  c.globalCompositeOperation = "lighter";
  function halo(x: number, y: number, r: number, color: string, alpha: number) {
    const glow = c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color);
    glow.addColorStop(1, "transparent");
    c.globalAlpha = alpha;
    c.fillStyle = glow;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  halo(86, 129, 26, "#ff9b36", 0.32 + 0.05 * Math.sin(t * 2));
  halo(86, 129, 10, "#ffe46b", 0.44 + 0.06 * Math.sin(t * 4));
  for (let i = 0; i < 29; i++) {
    const x = Math.round(6 + ((i * 131) % 304) + 5 * Math.cos(t * 0.34 + i));
    const y = Math.round(91 + ((i * 37) % 75) + 6 * Math.sin(t * 0.48 + i * 3));
    const power =
      (0.5 + 0.5 * Math.sin(t * (0.59 + (i % 4) * 0.17) + i * 7)) ** 2;
    const color = ["#ffdd65", "#8dffcc", "#ff96bb"][i % 3];
    halo(x, y, 5 + power * 5, color, 0.46 * power);
    c.globalAlpha = power;
    c.fillStyle = "#fff4b2";
    c.fillRect(x, y, 1, 1);
    if (power > 0.9 && i % 3 === 0) {
      c.globalAlpha = (power - 0.9) * 5;
      c.fillRect(x - 2, y, 5, 1);
      c.fillRect(x, y - 2, 1, 5);
    }
  }
  c.restore();
}

export function blossoms(c: CanvasRenderingContext2D, now: number) {
  if (reduced.matches) return;
  const t = now / 1000;
  c.save();
  for (const p of petals) {
    const u = (t * p.speed + p.offset) % 1;
    const gust = 12 * Math.sin(t * 0.23) + 8 * Math.sin(u * tau + p.phase);
    const x = Math.round((p.x + gust + 45 * u + 340) % 340) - 10;
    const y = Math.round(24 + u * 149 + 3 * Math.sin(t * 1.3 + p.phase));
    const turn = Math.sin(t * 2.4 + p.phase);
    c.globalAlpha =
      Math.min(1, u * 8, (1 - u) * 10) * (0.52 + 0.4 * Math.abs(turn));
    c.fillStyle = turn > 0 ? "#ffb4cd" : "#f779a3";
    c.fillRect(x, y, p.size, 1);
    if (Math.abs(turn) > 0.5) {
      c.fillStyle = "#ffe1df";
      c.fillRect(x + Math.sign(turn), y + 1, 1, 1);
    }
  }
  c.restore();
}
