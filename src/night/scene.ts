import { scenery, tools } from "./art";
import type { Snapshot, TimerState } from "../../shared/protocol";
import { byPool, tapeSeat } from "../../shared/night";
import { reducedMotion } from "../game/motion";
import { frame } from "./sprites";

export function clockText(timer: TimerState, now: number) {
  const sec = Math.ceil(Math.max(0, timer.running ? timer.endsAt - now : timer.remaining) / 1000);
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}

export function studio(canvas: HTMLCanvasElement) {
  canvas.width = 1280;
  canvas.height = 720;
  const c = canvas.getContext("2d")!;
  c.imageSmoothingEnabled = false;
  const map = document.createElement("canvas");
  map.width = 320;
  map.height = 180;
  const ctx = map.getContext("2d")!,
    { rect: r, glow: g } = tools(ctx);
  const floors = [scenery(false), scenery(true)];
  const prev = new Map<string, { x: number; y: number }>();
  return (
    s: Snapshot,
    out: boolean,
    now: number,
    chat: Map<string, { text: string; end: number }>,
    offset: number,
  ) => {
    const t = reducedMotion() ? 0 : (now + offset) / 1000;
    const plate = floors[Number(out)];
    ctx.drawImage(plate, 0, 0);
    for (const x of [96, 216])
      if (Math.cos(t * 3 + x) > 0) {
        const y = x === 96 ? 23 : 10;
        r(x, y, 2, 2, "#ff476d");
        g(x, y, 6, "#ff27478a");
      }
    for (let i = 0; i < 19; i++)
      if ((i * 0.43 + t * 0.5) % 3 < 0.4) {
        const x = 33 + ((i * 53) % 257),
          y = 10 + ((i * 11) % 50);
        if (!out && (x % 40 < 4 || x % 40 > 37)) continue;
        r(x - 1, y, 3, 1, "#cac3ef");
        r(x, y - 1, 1, 3, "#e8defb");
      }
    for (let i = 0; i < 8; i++)
      r(255 + i * 2, out ? 110 : 103, 1, -2 - Math.round(Math.sin(i + Math.floor(t * 8)) * 2), "#ff4268");
    if (out) {
      for (let i = 0; i < 34; i++)
        r(205 + ((i * 57) % 109) + Math.sin(t + i) * 2, 155 + ((i * 7) % 24), 2 + (i % 5), 1, "#66b2d275");
    } else if (s.timer.running || s.timer.paused) {
      r(16, 81, 22, 23, "#141125");
      // Each digit describes a row of three pixels on the CRT.
      const digits = [
        "75557",
        "26227",
        "71747",
        "71717",
        "55711",
        "74717",
        "74757",
        "71111",
        "75757",
        "75717",
        "02020",
      ];
      const label = clockText(s.timer, now + offset).padStart(5, "0");
      for (let i = 0; i < label.length; i++) {
        const glyph = digits[label[i] === ":" ? 10 : Number(label[i])];
        for (let y = 0; y < 5; y++)
          for (let x = 0; x < 3; x++)
            if (Number(glyph[y]) & (4 >> x)) r(18 + i * 4 + x, 90 + y, 1, 1, "#ffdab6");
      }
    } else r(16, 81 + (Math.floor(t * 8) % 23), 22, 1, "#9191cb55");
    for (const id of prev.keys()) if (!s.roster[id]) prev.delete(id);
    const players = [...s.players].sort((a, b) => a.y - b.y);
    for (const p of players) {
      let { x, y } = p;
      const sit = p.seat !== null,
        pool = out && byPool(p.seat),
        tape = out && tapeSeat(p.seat);
      const before = prev.get(p.id);
      if (before && p.id !== s.you && p.moving && !sit && Math.hypot(x - before.x, y - before.y) < 15) {
        x = before.x + (x - before.x) * 0.5;
        y = before.y + (y - before.y) * 0.5;
      }
      prev.set(p.id, { x, y });
      x = Math.round(x);
      y = Math.round(y);
      const desk = !out && sit && p.seat! < 5;
      const read = !out && sit && (p.reading || (s.timer.running && s.timer.mode === "focus"));
      if (desk) y = p.seat === 0 || p.seat === 4 ? 149 : 139;
      if (pool) y -= 5;
      if (!sit) r(x - 6, y - 1, 12, 2, "#0d072566");
      if (p.emote === "🎶" && !sit) y += Math.round(Math.sin(t * 6));
      const toast = p.emote === "🥂";
      const pose = toast ? "toast" : read ? "read" : pool ? "pool" : sit ? "sit" : "stand";
      const step = pool
        ? [0, 1, 0, 2][Math.floor(t * 2) % 4]
        : p.moving
          ? [0, 1, 0, -1][Math.floor(t * 9) % 4]
          : 0;
      const pic = frame(p.look, tape ? 1 : p.mug, p.dir, pose, step);
      ctx.drawImage(pic, x - 8, y - 22);
      if (desk && p.seat !== 0 && p.seat !== 4) ctx.drawImage(plate, x - 8, 132, 16, 9, x - 8, 132, 16, 9);
      if (tape) {
        r(x + 8, y - 10, 4, 3, "#ed4467");
        r(x + 9, y - 9, 2, 1, "#ffdca6");
      }
      if (pool)
        for (let i = 0; i < 2; i++) {
          const rad = 6 + ((t * 3 + i * 3) % 6);
          for (let j = 0; j < 18; j++)
            r(x + rad * Math.cos(j * 0.35), y + rad * 0.2 * Math.sin(j * 0.35), 2, 1, "#8fe5fa91");
        }
      if (toast) g(x + 6, y - 13, 5, "#ffc980bb");
    }
    c.drawImage(map, 0, 0, 1280, 720);
    c.textAlign = "center";
    c.font = "bold 13px system-ui";
    for (const p of players) {
      const m = chat.get(p.id),
        speech = m && m.end > now ? m.text : "";
      const text = speech || [p.emote, p.name].filter(Boolean).join(" ");
      const w = Math.min(430, c.measureText(text).width + 18),
        x = Math.max(w / 2, Math.min(1280 - w / 2, 4 * p.x));
      const y = 4 * (p.y - (p.seat === null ? 26 : 34));
      c.fillStyle = speech ? "#ffe3ce" : "#140e22cc";
      c.beginPath();
      c.roundRect(x - w / 2, y - 15, w, 20, 9);
      c.fill();
      c.fillStyle = speech ? "#22132b" : p.id === s.you ? "#ffcfb5" : "#f5eeff";
      c.fillText(text, x, y, w - 12);
    }
  };
}
