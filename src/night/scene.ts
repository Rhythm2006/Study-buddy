import { beatStep } from "./radio";
import { scenery, tools, beacons, panes } from "./art";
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
    function sparkle(x: number, y: number, color: string) {
      r(x - 1, y, 3, 1, color);
      r(x, y - 1, 1, 3, color);
      r(x, y, 1, 1, "#ffffff");
    }
    for (const [x, y] of beacons) {
      const on = Math.sin(t * 2 + x) > -0.2;
      r(x, y, 1, 1, on ? "#ff86a2" : "#bc0e48");
      if (on) g(x, y, 4, "#ff1648bb");
    }
    for (const [x, y] of [
      [36, 17],
      [64, 24],
      [91, 18],
      [113, 13],
      [150, 20],
      [174, 35],
      [230, 26],
      [272, 15],
    ]) {
      if (Math.sin(x + t * 1.8) > 0.18) sparkle(x, y, "#71a4ff");
      else r(x, y, 1, 1, "#abbcff");
    }
    const streak = t % 31;
    if (streak > 16 && streak < 17.4)
      for (let j = 0; j < 12; j++) {
        const x = Math.round(245 - 86 * (streak - 16)) + j;
        if (out || panes.some((start) => x > start + 1 && x < start + 44))
          r(x, 11 + (245 - x) * 0.16, 1, 1, j < 3 ? "#fafaff" : "#749cff99");
      }
    const sixteenth = beatStep(t * 1000, s.track ?? 0);
    const deck = out ? 117 : 110;
    for (let i = 0; i < 10; i++) {
      const hit = s.pattern?.some((row) => row & (1 << ((sixteenth - i + 16) % 16)));
      const height = 1 + (hit ? 3 : 0) + Math.floor(1.8 + 1.7 * Math.sin(i + sixteenth));
      r(253 + i * 2, deck - 4, 1, -height, "#ff2355");
    }
    for (const x of [250, 276]) {
      const angle = Math.floor(t * 10) * 0.45;
      r(x + 5 * Math.cos(angle), deck - 15 + Math.sin(angle), 2, 1, "#ffcccc");
    }
    const ashX = out ? 82 : 90,
      ashY = out ? 146 : 101;
    for (let i = 0; i < 15; i++) {
      const age = (i + t * 4) % 15;
      r(ashX + Math.sin(age * 0.56 + t) * age * 0.15, ashY - age, 1, 1, age < 9 ? "#ded0f590" : "#ccccff55");
    }
    if (Math.sin(t * 1.5) > 0.65) sparkle(ashX - 16, ashY - 3, "#ffd19d");
    if (out) {
      for (let i = 0; i < 60; i++) {
        const x = 205 + ((i * 57) % 109) + Math.sin(t + i) * 2,
          y = 155 + ((i * 7) % 24);
        r(x, y, 2 + (i % 5), 1, "#4baaff88");
        if (i % 9 === 0 && Math.sin(t * 2 + i) > 0.86) sparkle(x, y, "#65eaff");
      }
    } else if (s.timer.running || s.timer.paused) {
      r(16, 84, 21, 21, "#090920");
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
    } else r(16, 84 + (Math.floor(t * 10) % 21), 21, 1, "#9191cb66");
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
      if (tape && (p.seat === 0 || p.seat === 5 || !s.seats[p.seat! - 1])) {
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
