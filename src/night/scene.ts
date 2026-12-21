import type { PlayerState, Snapshot, TimerState } from "../../shared/protocol";
import { byPool, tapeSeat } from "../../shared/night";
import lounge from "../assets/lounge.webp";
import terrace from "../assets/roof.webp";
import { reducedMotion } from "../game/motion";
import { frame } from "./sprites";

export function clockText(timer: TimerState, now: number) {
  const sec = Math.ceil(Math.max(0, timer.running ? timer.endsAt - now : timer.remaining) / 1000);
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}

function background(src: string) {
  const plate = document.createElement("canvas"),
    image = new Image();
  image.onload = () => {
    plate.width = 1280;
    plate.height = 720;
    plate.getContext("2d")!.drawImage(image, 0, 0, 1280, 720);
  };
  image.src = src;
  return plate;
}

export function studio(canvas: HTMLCanvasElement) {
  canvas.width = 1280;
  canvas.height = 720;
  const c = canvas.getContext("2d", { alpha: false })!;
  c.scale(4, 4);
  c.imageSmoothingEnabled = false;
  const room = background(lounge),
    roof = background(terrace);
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x * 4) / 4, Math.round(y * 4) / 4, w, h);
  };
  const sparkle = (x: number, y: number, r: number, color: string) => {
    box(x - r, y, 2 * r + 0.5, 0.5, color);
    box(x, y - r, 0.5, 2 * r + 0.5, color);
    box(x - 0.25, y - 0.25, 1, 1, "#ffffff");
  };
  function ripple(x: number, y: number, t: number) {
    for (let i = 0; i < 2; i++) {
      const phase = (t * 0.52 + i * 0.5) % 1;
      const radius = 6 + phase * 10;
      for (let j = 0; j < 30; j++) {
        if ((j + i) % 6 === 2) continue;
        const angle = (j * Math.PI) / 15;
        box(
          Math.round(x + radius * Math.cos(angle)),
          Math.round(y + radius * 0.25 * Math.sin(angle)),
          2,
          0.5,
          phase > 0.7 ? "#649dff77" : "#9cefffca",
        );
      }
    }
  }
  // Draw the glass edge and chrome lamp over seated sprites from the same plate.
  function foreground(plate: HTMLCanvasElement, points: number[][]) {
    c.save();
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.clip();
    c.drawImage(plate, 0, 0, 320, 180);
    c.restore();
  }
  function scenery(s: Snapshot, out: boolean, t: number, now: number) {
    const beacons = out
      ? [
          [209, 11],
          [209, 30],
          [172, 31],
          [235, 35],
          [282, 48],
          [70, 50],
        ]
      : [
          [171, 10],
          [171, 22],
          [149, 29],
          [205, 25],
          [52, 36],
        ];
    for (const [i, [x, y]] of beacons.entries()) {
      if ((t + i * 0.21) % 2.4 < 0.45) sparkle(x, y, 1.5, "#ff315d");
    }
    for (let i = 0; i < 23; i++) {
      const k = (t * 0.46 + i * 0.23) % 1;
      if (k > 0.24) continue;
      const x = 23 + ((i * 59) % 270),
        y = 9 + ((i * 13) % 56);
      if (!out && (x - 19) % 58 > 45) continue;
      sparkle(x, y, 0.5 + Math.round(1.5 * Math.sin(k * 13)), "#9abfff");
    }
    const deckY = out ? 99 : 92;
    for (const x of out ? [247, 284] : [255, 274]) {
      const a = Math.floor(t * 10) * 0.42;
      box(x + Math.round(4 * Math.cos(a)), deckY + Math.round(Math.sin(a)), 1, 0.5, "#fff4e1");
    }
    for (let i = 0; i < 9; i++) {
      const h = 1 + Math.floor(1.4 + 1.4 * Math.cos(i * 13 + Math.floor(t * 8)));
      box((out ? 259 : 254) + i, out ? 103 - h : 101 - h, 0.5, h, "#ff1a48");
    }
    if (out) {
      for (let i = 0; i < 34; i++) {
        const x = 212 + ((i * 29) % 106),
          y = 150 + ((i * 13) % 30);
        const phase = (t * 0.45 + i * 0.123) % 1;
        if (phase < 0.07) sparkle(x, y, 1.5, "#ddeeff");
        else if (phase < 0.6) box(x + Math.round(Math.sin(t + i) * 2), y, 2 + (i % 4), 0.5, "#76d9ff78");
      }
      sparkle(60, 136, 1.5 + Math.sin(t * 3), "#ffdebf");
    } else {
      sparkle(72, 94, 1.5 + Math.sin(t * 3), "#ffdebf");
      for (let i = 0; i < 8; i++) {
        const k = (t * 0.4 + i / 8) % 1;
        box(87 + Math.sin(13 * k + t) * 1.2, 99 - k * 13, 0.75, 2, "#eacafb55");
      }
      if (s.timer.running || s.timer.paused) {
        c.save();
        c.translate(27, 94);
        c.transform(1, -0.18, 0, 1, 0, 0);
        box(-8.5, -8, 16.5, 16, "#07091a");
        c.fillStyle = "#e3fbff";
        c.textAlign = "center";
        c.font = "bold 5px monospace";
        c.fillText(clockText(s.timer, now), 0, 1.5, 16);
        box(
          -7,
          4,
          14 * (1 - Math.max(0, s.timer.running ? s.timer.endsAt - now : s.timer.remaining) / s.timer.duration),
          0.75,
          "#fd2451",
        );
        c.restore();
      } else box(19, 85 + (Math.floor(t * 8) % 16), 15, 0.5, "#f5faff55");
    }
  }

  function seatHeight(p: PlayerState, out: boolean) {
    if (p.seat === null) return 0;
    if (out) return byPool(p.seat) ? -4 : 0;
    if (p.seat === 0 || p.seat === 4) return -9;
    return p.seat < 4 ? -2 : 0;
  }
  // Smooth each remote position between network ticks. Seats always snap.
  const previous = new Map<string, { x: number; y: number }>();
  return (
    s: Snapshot,
    out: boolean,
    now: number,
    chat: Map<string, { text: string; end: number }>,
    offset: number,
  ) => {
    const plate = out ? roof : room;
    if (plate.width !== 1280) return;
    const still = reducedMotion(),
      t = still ? 0 : (now + offset) / 1000;
    c.drawImage(plate, 0, 0, 320, 180);
    scenery(s, out, t, now + offset);
    const players = [...s.players].sort((a, b) => a.y - b.y);
    for (const id of previous.keys()) if (!s.roster[id]) previous.delete(id);
    function person(p: PlayerState) {
      const sit = p.seat !== null,
        pool = out && byPool(p.seat),
        rear = !out && sit && p.seat! >= 1 && p.seat! <= 3;
      const toast = p.emote === "🥂" || p.emote === "🍸";
      const read = !out && sit && (p.reading || (s.timer.running && s.timer.mode === "focus"));
      const step = p.moving && !sit ? [0, 1, 0, -1][Math.floor(t * 9) % 4] : 0;
      const prev = previous.get(p.id);
      let { x, y } = p;
      if (prev && p.id !== s.you && !sit && p.moving && Math.hypot(x - prev.x, y - prev.y) < 16) {
        x = prev.x + (x - prev.x) * 0.48;
        y = prev.y + (y - prev.y) * 0.48;
      }
      previous.set(p.id, { x, y });
      x = Math.round(x * 2) / 2;
      y = Math.round(y * 2) / 2;
      const bob = p.emote === "🎶" && !sit ? Math.round(Math.sin(t * 7)) : 0;
      if (!sit) {
        box(x - 7, y - 1, 14, 2, "#03031691");
        box(x - 5, y - 1.5, 10, 3, "#03031666");
      }
      const tape = out && tapeSeat(p.seat);
      const pose = toast && sit ? "toast" : read ? "read" : pool ? "pool" : sit ? "sit" : "stand";
      const sprite = frame(p.look, tape ? 1 : p.mug, p.dir, pose, step);
      y += seatHeight(p, out);
      c.drawImage(sprite, x - 14, y - 40 + bob, 28, 42);
      if (pose === "read" && !still) {
        const turn = (t + (p.seat ?? 0)) % 8;
        if (turn < 0.8) {
          const pageX = x + (p.dir === "right" ? 6 : p.dir === "left" ? -6 : 0);
          const page = Math.round(Math.cos(turn * 4) * 6);
          box(pageX, y - 17 - Math.round(Math.sin(turn * 4) * 2), page, 6, "#fff3d2");
        }
      }
      if (pool) ripple(x, y, t);
      if (tape && (t + p.x) % 4 < 2) {
        const dy = Math.round(((t + p.x) % 4) * 2);
        box(x + 10, y - 32 - dy, 2, 2, "#ff5179");
        box(x + 11, y - 36 - dy, 1, 5, "#ff5179");
        box(x + 12, y - 36 - dy, 2, 1, "#ff5179");
      }
      if (toast) sparkle(x + (p.dir === "left" ? -9 : 9), y - 19, 2, "#ffbc77");
      if (rear)
        foreground(plate, [
          [x - 14, 135],
          [x + 14, 135],
          [x + 14, 147],
          [x - 14, 147],
        ]);
      if (!out && p.seat === 0)
        foreground(plate, [
          [96, 145],
          [99, 142],
          [105, 139],
          [114, 137],
          [114, 159],
          [96, 159],
        ]);
      if (!out && p.seat === 4)
        foreground(plate, [
          [214, 137],
          [222, 139],
          [229, 142],
          [232, 145],
          [232, 159],
          [214, 159],
        ]);
    }
    for (const p of players) if (p.seat !== null) person(p);
    if (out) {
      // One tape deck between neighboring listeners.
      for (const i of [0, 1, 5, 6, 7]) {
        if (!s.seats[i] || !s.seats[i + 1]) continue;
        const left = players.find((p) => p.seat === i),
          right = players.find((p) => p.seat === i + 1);
        if (!left || !right) continue;
        const x = (left.x + right.x) / 2,
          y = i < 3 ? 109 : 144;
        box(x - 3, y - 2, 6, 5, "#0c0722");
        box(x - 2.5, y - 1.5, 5, 4, "#e4234a");
        box(x - 2, y - 1, 4, 2, "#f2d9c3");
        for (const sign of [-1, 1]) {
          box(x + sign - 0.5, y - 0.5, 1, 1, "#201837");
          for (let j = 0; j < 12; j++) box(x + sign * (2.5 + Math.floor(j / 6)), y - j, 0.5, 1, "#eae9ff");
        }
      }
    }
    if (!out) {
      foreground(plate, [
        [176, 135],
        [172, 133],
        [171, 129],
        [174, 125],
        [180, 125],
        [183, 129],
        [182, 133],
        [178, 135],
        [178, 141],
        [176, 141],
      ]);
      foreground(plate, [
        [67, 103],
        [71, 102],
        [71, 93],
        [84, 95],
        [84, 100],
        [91, 100],
        [96, 103],
        [92, 106],
        [68, 106],
      ]);
    }
    for (const p of players) if (p.seat === null) person(p);
    c.textAlign = "center";
    c.font = "bold 3.5px monospace";
    for (const p of players) {
      const msg = chat.get(p.id),
        speech = msg && msg.end > now ? msg.text : "";
      const label = speech || [p.emote, p.name].filter(Boolean).join(" ");
      const width = Math.min(124, c.measureText(label).width + 5),
        x = Math.round(Math.max(width / 2, Math.min(320 - width / 2, p.x)));
      const y = Math.round(p.y + seatHeight(p, out) - (p.seat === null ? 43 : 40));
      box(x - width / 2, y - 4.25, width, 6, speech ? "#fff0db" : "#060617e6");
      if (p.id === s.you) box(x - width / 2, y - 4.25, 0.75, 6, "#ff2b5a");
      c.fillStyle = speech ? "#170e27" : "#f5f0ff";
      c.fillText(label, x, y, width - 3);
    }
  };
}
