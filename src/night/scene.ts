import type { PlayerState, Snapshot } from "../../shared/protocol";
import { lounge, terrace } from "../../shared/night";
import atlas from "../assets/night.png";
import { reducedMotion } from "../game/motion";

export const cast = [
  "Mina · vocalist",
  "Leon · pianist",
  "Kit · DJ",
  "Iris · writer",
  "Ray · photographer",
  "Faye · designer",
  "Sam · projectionist",
  "Linh · bassist",
];
export const items = ["Film camera", "Headphones", "Pocket journal", "Red rose"];
const coats = ["#167368", "#f8dcac", "#34293b", "#b43436", "#ad7041", "#d49798", "#304978", "#682343"];
const hair = ["#211426", "#211821", "#181420", "#6b2d21", "#211a24", "#1c1525", "#40303a", "#9e532b"];
const skin = ["#f3b48d", "#cf8f68", "#ae6949", "#ffd1a1", "#9d593f", "#ffc791", "#e09a6c", "#da9058"];
const bg = new Image();
bg.src = atlas;
export function studio(canvas: HTMLCanvasElement) {
  canvas.width = 1280;
  canvas.height = 720;
  const c = canvas.getContext("2d")!;
  c.scale(4, 4);
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const oval = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  };
  const light = (x: number, y: number, r: number, color: string) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const text = (v: string, x: number, y: number, size = 3.4, color = "#ffedc9") => {
    c.fillStyle = color;
    c.font = "500 " + size + "px system-ui";
    c.textAlign = "center";
    c.fillText(v, x, y, 102);
  };
  const gold = "#e1a456",
    black = "#19101c";
  function chair(x: number, y: number, front: boolean) {
    const top = y - (front ? 6 : 13);
    oval(x, y + 2, 10, 2, "#09030bc0");
    for (const dx of [-7, 5]) {
      rect(x + dx, y - 5, 1.5, 7, black);
      rect(x + dx, y + 1, 1.5, 1, gold);
    }
    oval(x, y - 4, 8, 3, "#381022");
    oval(x, y - 5, 8, 2, "#a53845");
    c.beginPath();
    c.roundRect(x - 8, top, 16, 9, 2.5);
    const velvet = c.createLinearGradient(x - 8, top, x + 8, top);
    velvet.addColorStop(0, "#441423");
    velvet.addColorStop(0.5, "#a7344b");
    velvet.addColorStop(1, "#4d1021");
    c.fillStyle = velvet;
    c.fill();
    c.lineWidth = 0.55;
    c.strokeStyle = "#d19356";
    c.stroke();
    for (let i = -5; i <= 5; i += 2.5) {
      rect(x + i, top + 1, 0.45, 7, "#43092177");
      oval(x + i, top + 4, 0.4, 0.46, "#f4b375");
    }
  }
  function glass(x: number, y: number) {
    oval(x, y, 2, 0.45, "#ffdfbda8");
    rect(x - 0.25, y - 4, 0.5, 4, "#ffe4da");
    c.beginPath();
    c.moveTo(x - 3.2, y - 7);
    c.lineTo(x, y - 3);
    c.lineTo(x + 3.2, y - 7);
    c.closePath();
    c.fillStyle = "#e99880be";
    c.fill();
    c.lineWidth = 0.35;
    c.strokeStyle = "#fff6df";
    c.stroke();
    oval(x + 1, y - 6, 0.8, 0.65, "#b0b650");
    light(x - 3, y - 7, 3, "#ffedbe99");
  }
  function person(p: PlayerState, t: number) {
    const l = p.look,
      coat = coats[l],
      h = hair[l],
      skinTone = skin[l],
      sit = p.seat !== null,
      back = p.dir === "up",
      side = p.dir === "left" || p.dir === "right";
    const dance = p.emote === "🎶" && !sit,
      swing = dance ? Math.sin(t * 7) : 0;
    const step = p.moving ? Math.round(Math.sin(t * 12) * 2) : 0;
    c.save();
    c.translate(Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2);
    oval(0, 0, 8, 1.6, "#08061388");
    if (p.dir === "left") c.scale(-1, 1);
    if (sit) {
      c.translate(0, back ? 9 : 6);
      c.scale(1, 0.92);
    }
    c.rotate(swing * 0.14);
    for (const sign of [-1, 1]) {
      const k = sign * 2;
      if (sit) {
        rect(k - 1, -12, 3.5, 5, "#312332");
        rect(k - 1, -8, 3, 3, black);
        rect(k - 1, -5, 3, 0.6, gold);
        continue;
      }
      rect(k - 1, -12, 3, 11 + step * sign, black);
      rect(k - 1, -2 + step * sign, 4, 2, "#382030");
      rect(k - 1, -1 + step * sign, 4, 0.5, gold);
    }
    c.translate(0, Math.abs(step) * -0.45 + Math.abs(swing) * -2);
    rect(-4, -21, 8, 11, coat);
    rect(-4, -20, 1, 10, "#ffffff38");
    rect(-4, -12, 8, 1, black);
    rect(0, -12, 1, 1, gold);
    if (l === 0 || l === 5 || l === 7) rect(-5, -11, 10, 5, coat);
    if (!back) {
      rect(-1, -21, 3, 4, skinTone);
      rect(0, -17, 1, 4, black);
      rect(0, -16, 1, 1, gold);
    }
    for (const sign of [-1, 1]) {
      c.save();
      c.translate(sign * 4, -20);
      c.rotate(sign * (dance ? 1.9 + swing * 0.6 : sit ? 0.6 : 0.12 + step * 0.15));
      rect(-1, 0, 2.5, 8, coat);
      rect(-1, 8, 2.5, 2, skinTone);
      c.restore();
    }
    rect(-4, -29, 9, 8, h);
    rect(-3, -30, 7, 1, h);
    if ([0, 2, 3, 5, 7].includes(l)) rect(-5, -27, 10, l === 0 ? 7 : 10, h);
    if (l === 2 || l === 5) oval(-2, -30, 3, 2.5, h);
    if (!back) {
      const x = side ? 0 : -3;
      rect(x, -27, side ? 5 : 7, 6, skinTone);
      rect(x, -27, 3, 1, h);
      rect(x, -26, 1, 1, h);
      if (Math.floor(t * 6 + l) % 28 !== 1) {
        rect(3, -25, 0.8, 1, black);
        if (!side) rect(-2, -25, 0.8, 1, black);
      }
      rect(side ? 3 : 0, -22.5, 1.5, 0.5, "#9c3941");
      if (l === 3 || l === 6) rect(-3, -25, 8, 1.6, "#231527be");
      rect(-4, -23, 1, 2, gold);
    }
    rect(-3, -29, 0.7, 3, "#ea966a70");
    rect(-2, -30, 4, 0.45, "#ffc68c70");
    rect(-4, -26, 0.6, 4, "#d67c4877");
    rect(3, -20, 1, 9, "#28081a42");
    if (back) {
      rect(-3, -23, 7, 2, "#12091a88");
      rect(-3, -20, 6, 0.55, "#f6b48977");
    } else {
      rect(-2, -21, 4, 0.8, "#8b4128");
      rect(1, -23.5, 1, 0.45, "#b75348");
    }
    if (p.mug === 1) {
      rect(-5, -26, 2, 4, "#eabb67");
      rect(4, -26, 2, 4, gold);
      rect(-4, -30, 8, 1, gold);
    }
    if (p.mug === 0 && !back) {
      rect(-3, -16, 7, 4, black);
      rect(-2, -17, 2, 1, gold);
      oval(1, -14, 1.5, 1.5, "#9eb2c1");
      oval(1, -14, 1, 1, black);
    }
    if (p.mug === 2) {
      rect(3, -15, 4, 5, "#fad49c");
      rect(3, -15, 1, 5, "#af5733");
    }
    if (p.mug === 3) {
      rect(5, -16, 1, 6, "#679b66");
      oval(5, -17, 2, 2, "#ff3351");
    }
    c.restore();
  }
  return (s: Snapshot, roof: boolean, ms: number, chat: Map<string, { text: string; end: number }>) => {
    const t = reducedMotion() ? 0 : ms / 1000;
    if (!bg.naturalWidth) return;
    c.drawImage(bg, 0, roof ? bg.height / 2 : 0, bg.width, bg.height / 2, 0, 0, 320, 180);
    if (!roof)
      for (let i = 0; i < 96; i++)
        rect(130 + ((i * 37) % 113), (i * 7 + t * (8 + (i % 11))) % 69, 0.22, 1 + (i % 4), "#bde8ff55");
    else {
      light(243, 16, 4 + Math.sin(t * 3), "#ff153ac9");
      for (let i = 0; i < 40; i++)
        rect(63 + ((i * 113) % 172), 89 + ((i * 7) % 41), 2 + Math.sin(i + t * 2), 0.28, "#ffd5ee68");
      light(284, 103, 32, "rgba(240,25,60," + (0.18 + 0.09 * Math.cos(t * 6)) + ")");
    }
    const seats = roof ? terrace : lounge;
    for (const [i, p] of seats.entries()) {
      if (roof && i < 3) continue;
      if (roof || i < 4) chair(p.x, p.y, false);
    }
    const players = [...s.players].sort((a, b) => a.y - b.y);
    for (const p of players) if (p.y < 134 || (roof && p.seat !== null)) person(p, t);
    if (!roof) {
      oval(142, 144, 86, 20, "#10091566");
      for (const x of [82, 199]) {
        rect(x, 140, 5, 14, black);
        rect(x + 1, 149, 0.65, 5, gold);
        rect(x, 153, 5, 1, gold);
      }
      for (const [dy, color] of [
        [4, black],
        [3, "#682c29"],
        [1, gold],
        [0, "#371720"],
      ] as const) {
        c.beginPath();
        c.roundRect(61, 126 + dy, 162, 20, 10);
        c.fillStyle = color;
        c.fill();
      }
      const grain = c.createLinearGradient(0, 126, 0, 146);
      grain.addColorStop(0, "#250e1a");
      grain.addColorStop(0.45, "#70352f");
      grain.addColorStop(1, "#230e17");
      c.beginPath();
      c.roundRect(62, 126.5, 160, 19, 9);
      c.fillStyle = grain;
      c.fill();
      c.lineWidth = 0.32;
      c.strokeStyle = gold;
      c.stroke();
      for (let i = 0; i < 115; i++)
        rect(72 + ((i * 173) % 126), 127 + ((i * 37) % 179) / 10, 1 + (i % 13), 0.12, "#ffcf8d1c");
      glass(137, 137);
      glass(148, 137);
      oval(118, 136, 3, 1.2, "#160e1899");
      rect(116, 135, 5, 0.5, "#f3d6b0");
      rect(116, 135, 0.6, 0.5, "#ff5730");
      for (let i = 0; i < 24; i++) {
        const age = (t * 6 + i) % 24;
        oval(
          116 + (Math.sin(age * 0.32 + t) * age) / 10,
          135 - age * 0.72,
          0.3 + age * 0.022,
          0.8,
          "rgba(235,224,217," + (0.19 - age * 0.007) + ")",
        );
      }
      for (const x of [108, 177]) {
        light(x, 136, 20, "#ffb24388");
        oval(x, 137, 4, 1, gold);
        rect(x - 0.5, 129, 1, 8, gold);
        oval(x, 129, 5, 2.3, "#158565");
        rect(x - 5, 129, 10, 1, "#fff4ae");
      }
      for (const p of players)
        if (p.seat !== null) {
          const x = p.x,
            y = p.seat < 4 ? 130 : 136;
          if (p.reading) {
            rect(x - 7.5, y - 2.8, 15, 6.5, "#9c5036");
            rect(x - 7, y - 3, 14, 5.6, "#f6ddac");
            rect(x, y - 3, 0.5, 6, "#845743");
            for (let j = 0; j < 3; j++) {
              rect(x - 5, y - 2 + j * 1.4, 4, 0.4, "#af8063");
              rect(x + 1, y - 2 + j * 1.4, 4, 0.4, "#af8063");
            }
            const turn = (t + p.seat) % 8;
            if (turn < 1) {
              const w = 6 * Math.cos(turn * Math.PI);
              rect(x, y - 3 - Math.sin(turn * Math.PI), w, 5.5, "#fff4ce");
            }
          } else {
            oval(x, y, 2, 1.3, "#ffe6bf");
            oval(x, y - 0.5, 1.4, 0.7, "#562421");
          }
        }
    } else
      for (const x of [74, 225]) {
        oval(x, 157, 9, 2, black);
        rect(x - 2, 144, 4, 13, black);
        rect(x - 1.5, 144, 0.6, 13, gold);
        oval(x, 144, 18, 5, black);
        oval(x, 143, 18, 4, gold);
        oval(x, 143, 17.5, 3.6, "#412131");
        light(x, 140, 14, "#ff983875");
        rect(x - 1, 138, 2, 5, "#ffeeb3");
        glass(x - 8, 144);
        glass(x + 8, 144);
      }
    for (const p of players) if (p.y >= 134 && !roof && p.seat !== null) person(p, t);
    if (!roof) for (const p of lounge.slice(4)) chair(p.x, p.y, true);
    for (const p of players) if (p.y >= 134 && p.seat === null) person(p, t);
    for (const p of players) {
      const msg = chat.get(p.id),
        speech = msg && msg.end > ms ? msg.text : "";
      const label = speech || [p.emote || (p.reading ? "📖" : ""), p.name].join(" ");
      const width = Math.min(106, label.length * 2.3 + 6),
        x = Math.max(width / 2, Math.min(320 - width / 2, p.x));
      const y = p.seat !== null && !roof && p.seat >= 4 && !speech ? 167 : p.y - 34;
      rect(x - width / 2, y - 4, width, 6, speech ? "#ffe8c9" : "#100913ce");
      text(label, x, y, 3.6, speech ? black : "#ffe6c2");
    }
  };
}
