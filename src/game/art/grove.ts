import type { PlayerState } from "../../../shared/protocol";
import url from "../../assets/garden.png";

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

export function grove(
  c: CanvasRenderingContext2D,
  now: number,
  ox: number,
  oy: number,
  players: PlayerState[],
) {
  c.clearRect(0, 0, 320, 180);
  const t = reduced.matches ? 0 : now / 1000;
  landscape(c, t, ox, oy, players, now);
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
  for (let i = 0; i < 29; i++) {
    const x = Math.round(6 + ((i * 131) % 304) + 5 * Math.cos(t * 0.34 + i));
    const y = Math.round(91 + ((i * 37) % 75) + 6 * Math.sin(t * 0.48 + i * 3));
    const power = (0.5 + 0.5 * Math.sin(t * (0.59 + (i % 4) * 0.17) + i * 7)) ** 2;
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
    c.globalAlpha = Math.min(1, u * 8, (1 - u) * 10) * (0.52 + 0.4 * Math.abs(turn));
    c.fillStyle = turn > 0 ? "#ffb4cd" : "#f779a3";
    c.fillRect(x, y, p.size, 1);
    if (Math.abs(turn) > 0.5) {
      c.fillStyle = "#ffe1df";
      c.fillRect(x + Math.sign(turn), y + 1, 1, 1);
    }
  }
  c.restore();
}

import { PONDS } from "../../../shared/layout";
import { brushes } from "./hearth";

let terrain: HTMLCanvasElement | undefined;
function paintGarden() {
  const map = document.createElement("canvas");
  map.width = 640;
  map.height = 400;
  const c = map.getContext("2d")!;
  c.drawImage(groveImage, 0, 0, 640, 400);
  const { box, dot, glow } = brushes(c);
  let seed = 204;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const cx of PONDS) {
    c.save();
    c.translate(cx, 276);
    const colors =
      cx === 160
        ? ["#151d37", "#223853", "#235268", "#287374"]
        : ["#221c3b", "#373454", "#334461", "#286064"];
    for (let y = -68; y <= 68; y++) {
      const w = Math.round(108 * Math.sqrt(1 - (y / 68) ** 2));
      box(-w, y, 2 * w, 1, "#182131");
      if (Math.abs(y) > 64) continue;
      const r = Math.round(105 * Math.sqrt(1 - (y / 65) ** 2));
      for (let x = -r; x < r; x++) {
        const d = Math.hypot(x / 105, y / 65);
        box(
          x,
          y,
          1,
          1,
          colors[
            Math.min(3, Math.max(0, Math.floor(3.95 - 3 * d + rand() * 0.35 - 0.32 * Math.sin(y * 0.6))))
          ],
        );
      }
      for (let i = 0; i < 10; i++)
        box((rand() * 2 - 1) * r, y, Math.ceil(rand() * 8), 1, rand() < 0.5 ? "#ffc1de38" : "#0d182951");
    }
    for (let i = 0; i < 260; i++) {
      const a = i * 2.4,
        x = Math.cos(a) * (105 + rand() * 8),
        y = Math.sin(a) * (65 + rand() * 7);
      if (y < 0 && Math.abs(x) < 50) continue;
      dot(x, y, 2 + rand() * 4, "#112f31");
      box(x - 2, y - 2, 5, 2, rand() < 0.5 ? "#496459" : "#30614e");
      if (rand() < 0.48) {
        const h = 3 + rand() * 9;
        box(x, y - h, 1, h, "#87984c");
        box(x - 2, y - h, 5, 2, "#ce3868");
        box(x - 1, y - h - 2, 3, 3, rand() < 0.7 ? "#ff9cb6" : "#fff2c3");
        box(x, y - h, 1, 1, "#ffcd67");
      }
    }
    for (let i = 0; i < (cx === 160 ? 25 : 11); i++) {
      const a = i * 2.38,
        x = Math.cos(a) * (68 + rand() * 22),
        y = Math.sin(a) * (39 + rand() * 14);
      if (y < 0 && Math.abs(x) < 56) continue;
      box(x - 6, y - 1, 12, 5, "#101c36");
      box(x - 6, y - 2, 12, 4, "#366f56");
      box(x - 4, y - 3, 8, 2, "#83a65d");
      box(x, y, 6, 1, "#132e44");
      if (i % 3 === 0) {
        glow(x, y - 4, 12, "#ff558c70");
        box(x - 4, y - 6, 8, 3, "#fa679d");
        box(x - 2, y - 8, 4, 4, "#ffafcb");
        box(x - 1, y - 6, 2, 2, "#fff8b1");
      }
    }
    // Cedar landing
    box(-50, -75, 100, 58, "#261625");
    for (let i = 0; i < 8; i++) {
      const y = -78 + 7 * i;
      box(-49, y, 98, 6, i % 2 ? "#905347" : "#814440");
      box(-49, y, 98, 1, "#da9065");
      for (let j = 0; j < 12; j++)
        box(rand() * 84 - 47, y + 1 + rand() * 4, Math.ceil(rand() * 11), 1, "#54243677");
      for (const x of [-45, 45]) box(x, y + 2, 2, 2, "#47232a");
    }
    for (const x of [-47, 47]) {
      box(x - 3, -41, 6, 35, "#251728");
      box(x - 2, -40, 2, 31, "#643334");
      box(x - 5, -51, 10, 14, "#441e2b");
      box(x - 4, -50, 8, 10, "#ff883d");
      box(x - 2, -50, 4, 9, "#fffac6");
      box(x - 7, -53, 14, 3, "#2e1827");
      box(x - 4, -55, 8, 2, "#502333");
      glow(x, -45, 35, "#ff983f99");
      glow(x, -45, 13, "#ffdd70cc");
    }
    c.restore();
  }
  for (const x of [293, 344]) box(x, 113, 4, 24, "#341623");
  for (const y of [114, 120, 126]) {
    box(288, y, 64, 5, "#562637");
    box(288, y, 64, 3, "#a15444");
    box(288, y, 64, 1, "#ffb875");
  }
  return map;
}

function landscape(
  c: CanvasRenderingContext2D,
  t: number,
  ox: number,
  oy: number,
  players: PlayerState[],
  now: number,
) {
  if (!groveImage.naturalWidth) return;
  terrain ??= paintGarden();
  c.drawImage(terrain, ox, oy, 320, 180, 0, 0, 320, 180);
  const { box } = brushes(c);
  for (const x of PONDS) {
    c.save();
    c.translate(x - ox, 276 - oy);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 25; i++) {
        const f = Math.sin(i * 17 + t * 2);
        box(
          sign * 47 + 5 * f - i * 0.24,
          -6 + i * 1.8,
          Math.round(3 + i * 0.34),
          1,
          i % 4 ? "#ff9e515c" : "#ffe998be",
        );
      }
    }
    const feeders = players.filter(
      (p) => p.seat !== null && p.seat >= 2 && Math.abs(p.x - x) < 50 && p.emote === "🐟",
    );
    for (let i = 0; i < (x === 160 ? 3 : 7); i++) {
      const a = t * 0.35 + i * 2.2;
      let px = (32 + i * 5) * Math.sin(a),
        py = 10 + Math.cos(a) * (9 + 3 * i);
      if (feeders.length) {
        const friend = feeders[i % feeders.length];
        const age = (now - friend.emoteAt) / 1000;
        const approach = reduced.matches ? 0 : Math.max(0, Math.min(1, age, 4 - age));
        const target = friend.x - x;
        px += (target + 10 * Math.sin(i * 2.4 + t) - px) * approach;
        py += (-4 + 5 * Math.cos(i * 2.4 + t) - py) * approach;
        box(target + Math.sin(i * 7) * 6, -8 + i, 1, 1, "#ffd467");
      }
      const dir = Math.sign(Math.cos(a));
      box(px - 3, py + 2, 7, 2, "#10334588");
      box(px - 3, py - 1, 7, 3, i % 2 ? "#ff8054" : "#ffddd2");
      box(px + dir, py - 1, 2, 2, "#ff5832");
      box(px - 5 * dir - 1, py - 2, 2, 4, "#ffae75");
      box(px + 2 * dir, py - 1, 1, 1, "#341728");
    }
    for (let i = 0; i < 32; i++) {
      const a = i * 3.76;
      if (Math.sin(t * 1.6 + i * 5) > 0.65) box(81 * Math.cos(a), 11 + 29 * Math.sin(a), 3, 1, "#ffe9dcb0");
    }
    c.restore();
  }
}
