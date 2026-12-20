import { climate, type Home } from "../../../shared/home";
import { MUG_SPOTS } from "./room";
import type Phaser from "phaser";
export const mugColors = ["#ffdcaa", "#a6d6be", "#f7a7a2", "#abc5ff"];
const palettes = {
  amber: ["#d38450", "#f5ba64"],
  rose: ["#bc6378", "#ffc1b2"],
  pine: ["#44796e", "#afdec0"],
};
export function layer(scene: Phaser.Scene, key: string, depth: number) {
  const texture = scene.textures.createCanvas(key, 320, 180)!;
  scene.add.image(0, 0, key).setOrigin(0).setScrollFactor(0).setDepth(depth);
  return texture;
}
export function brushes(c: CanvasRenderingContext2D) {
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), w, h);
  };
  function dot(x: number, y: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function line(x: number, y: number, X: number, Y: number, color: string) {
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  function heart(x: number, y: number) {
    ["01010", "11111", "11111", "01110", "00100"].forEach((row, j) =>
      [...row].forEach((n, i) => {
        if (n === "1") box(x + i, y + j, 1, 1, "#ff8494");
      }),
    );
  }
  return { box, dot, glow, line, heart };
}
export function backdrop(c: CanvasRenderingContext2D, now: number, home: Home) {
  const t = now / 1000,
    { hour, weather, phase, event, night } = climate(now, home.offset ?? new Date().getTimezoneOffset());
  const { box, dot, line, glow, heart } = brushes(c);
  if (home.theme === "sakura") return;
  const [fabric, trim] = palettes[home.theme];
  const dark = "#39212b",
    wood = "#79402f",
    gold = "#ffd08b",
    cream = "#ffeac6";
  c.clearRect(0, 0, 320, 180);
  // Glass, leaving the wooden mullions and skyline visible.
  c.save();
  c.beginPath();
  for (const x of [41, 70]) for (const y of [14, 32]) c.rect(x, y, 26, 16);
  c.clip();
  if (!night) {
    const sunset = hour > 16 || hour < 8;
    const sky = c.createLinearGradient(0, 13, 0, 47);
    sky.addColorStop(0, sunset ? "#915581" : "#70a6c0");
    sky.addColorStop(1, sunset ? "#ffb371" : "#ffe5b0");
    c.fillStyle = sky;
    c.fillRect(39, 12, 59, 25);
    box(39, 37, 59, 12, "#ffbd874f");
    dot(46 + (hour - 6) * 3.4, 34 - 13 * Math.sin(((hour - 6) * Math.PI) / 13), 4, "#fff6bf");
  } else
    for (let i = 0; i < 16; i++)
      box(41 + ((i * 17) % 54), 14 + ((i * 13) % 20), 1, 1, Math.sin(t + i) > 0.6 ? cream : "#d9bde580");
  if (weather === "fog") box(39, 12, 59, 38, "#d8dbe79c");
  if (weather === "storm") box(39, 12, 59, 38, t % 29 < 0.32 ? "#fffadd80" : "#26264366");
  const rain = weather === "storm" || weather === "drizzle";
  if (rain || weather === "snow" || weather === "leaves")
    for (let i = 0; i < (weather === "storm" ? 60 : 21); i++) {
      const x = 41 + ((i * 19) % 56) + Math.sin(t + i) * 3,
        y = 12 + ((t * (rain ? 76 : 9 + (i % 6)) + i * 17) % 38);
      box(
        x,
        y,
        weather === "leaves" ? 2 : 1,
        rain ? 4 : 1,
        rain ? "#b6dcff99" : weather === "snow" ? "#ffffff" : "#ff934c",
      );
    }
  if (event === "aurora")
    for (let i = 0; i < 58; i++) box(40 + i, 15 + 4 * Math.sin(t + i / 8), 1, 10, "#6affcb8c");
  if (event === "star" && phase < 4)
    line(40 + phase * 17, 14 + phase * 4, 31 + phase * 17, 12 + phase * 4, cream);
  c.restore();
  if (!night) glow(67, 51, 104, hour > 16 ? "#ff9c4340" : "#ffefac35");
  if (event === "owl" || event === "kitten") {
    const fur = event === "owl" ? "#bd875a" : "#878798";
    dot(82, 46, 6, fur);
    box(77, 39, 2, 5, fur);
    box(85, 39, 2, 5, fur);
    for (const x of [79, 84]) {
      dot(x, 45, 2, cream);
      box(x, 45, 1, 1, dark);
    }
    box(81, 47, 2, 1, gold);
  }
  // Carved mantel and brick hearth.
  box(111, 42, 53, 25, dark);
  box(109, 41, 57, 3, "#aa6941");
  box(108, 40, 59, 1, "#edac68");
  for (let i = 0; i < 5; i++)
    for (const x of [113, 154]) {
      box(x, 45 + i * 4, 8, 3, i % 2 ? wood : "#995039");
      box(x + (i % 2) * 4, 45 + i * 4, 1, 3, dark);
    }
  box(122, 45, 31, 20, "#271928");
  box(109, 65, 57, 3, wood);
  box(107, 68, 61, 2, dark);
  for (let i = 0; i < 9; i++) {
    const h = Math.round(6 + 4 * Math.sin(i * 4 + t * 6) + 3 * Math.cos(i + t * 4));
    box(125 + i * 3, 62 - h, 3, h, "#ed5a29");
    box(126 + i * 3, 64 - h, 2, h, "#ffb43e");
    box(126 + i * 3, 61 - (i % 3), 2, 3, cream);
  }
  for (let i = 0; i < 3; i++) {
    box(125 + i * 8, 62, 10, 3, wood);
    box(126 + i * 8, 62, 7, 1, "#ff9647");
    box(130 + i * 7, 59 - ((t * 9 + i * 5) % 15), 1, 1, gold);
  }
  glow(138, 58, 44 + 3 * Math.sin(t * 7), "#ff873581");
  if (event === "spark") heart(136, 57 - (phase % 7) * 2);
  // Pendulum and working hands.
  box(207, 35, 18, 29, wood);
  box(210, 37, 12, 24, dark);
  box(205, 63, 22, 3, wood);
  const pend = 216 + 4 * Math.sin(t * Math.PI);
  line(216, 37, pend, 56, gold);
  dot(pend, 56, 3, gold);
  dot(216, 27, 8.7, cream);
  for (let i = 0; i < 12; i++)
    box(216 + 7 * Math.sin((i * Math.PI) / 6), 27 - 7 * Math.cos((i * Math.PI) / 6), 1, 1, wood);
  for (const [a, r] of [
    [(hour * Math.PI) / 6, 5],
    [hour * Math.PI * 2, 7],
  ])
    line(216, 27, 216 + Math.sin(a) * r, 27 - Math.cos(a) * r, dark);
  // Trailing plants gain leaves with collective study.
  for (const x of [14, 182, 307]) {
    line(x, 0, x, 23, gold);
    box(x - 5, 21, 11, 6, wood);
    box(x - 6, 20, 13, 2, fabric);
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 5 + Math.min(9, Math.floor(home.minutes / 15)); i++) {
        const dx = x + j * 8 - 4 + Math.sin(t * 0.75 + i * 0.4) * 1.6;
        box(dx, 19 + i * 2, 1, 3, "#486749");
        box(dx - (i % 2) * 3, 19 + i * 2, 4, 2, (i + j) % 2 ? "#639066" : "#96b973");
        if (home.minutes >= 60 && i % 6 === 0) box(dx, 19 + i * 2, 2, 2, "#ffa3a0");
      }
  }
  // Quilted reading nook, rocker and floor cushion.
  for (let j = 0; j < 3; j++)
    box(6 + j * 4, 86 - j * 2, 65 - j * 8, 17 + j * 4, j === 0 ? dark : j === 1 ? fabric : trim);
  dot(24, 86, 14, fabric);
  box(10, 84, 29, 11, fabric);
  box(16, 77, 16, 9, trim);
  box(22, 83, 15, 12, "#795073");
  for (let i = 0; i < 5; i++) box(23 + i * 3, 84, 1, 13, "#f1c8b3");
  const rock = Math.round(Math.sin(t * 0.9));
  for (let i = 0; i < 4; i++) box(46 + i * 4 + rock, 68, 2, 22, wood);
  box(44 + rock, 67, 18, 3, wood);
  box(44, 84, 21, 5, fabric);
  box(43, 89, 23, 3, wood);
  box(47, 92, 2, 5, wood);
  box(60, 92, 2, 5, wood);
  box(42, 97, 25, 2, dark);
  box(40, 95, 3, 2, dark);
  box(67, 95, 3, 2, dark);
  box(256, 140, 22, 8, dark);
  box(257, 138, 20, 8, fabric);
  box(260, 137, 14, 2, trim);
  box(258, 145, 18, 1, "#623447");
  for (let i = 0; i < 3; i++) box(261 + i * 5, 141, 2, 1, trim);
  for (let i = 0; i < 13; i++) box(12 + i * 4, 100, 2, 2, trim);
  box(43, 85, 3, 4, trim);
  box(62, 85, 3, 4, trim);
  box(47, 86, 14, 1, trim);
  for (let i = 0; i < 3; i++) box(17 + i * 5, 79, 2, 2, cream);
  for (let x = 8; x < 320; x += 14) {
    const y = Math.round(7 + 0.16875 * x - 0.000546875 * x * x) + 3;
    const color = hour < 0.1 ? "hsl(" + ((t * 14 + x) % 360) + " 92% 75%)" : trim;
    box(x - 1, y - 1, 3, 2, color);
    glow(x, y, 5 + 2 * Math.sin(t + x), hour < 0.1 ? color : color + "66");
  }
  if (event === "fireflies")
    for (let i = 0; i < 13; i++) {
      const x = 32 + 18 * Math.cos(t + i),
        y = 113 + 14 * Math.sin(t * 0.7 + i * 5);
      glow(x, y, 6, "#e3ff7380");
      box(x, y, 1, 1, cream);
    }
}
export function steam(c: CanvasRenderingContext2D, seat: number, t: number, mug: number) {
  const { x, y } = MUG_SPOTS[seat],
    { box, glow } = brushes(c);
  glow(x + 2, y, 9, "#ffd98440");
  box(x + 1, y + 2, 4, 3, mugColors[mug] ?? mugColors[0]);
  for (let i = 0; i < 2; i++) {
    const rise = (t * 4 + i * 4) % 8;
    box(x + 2 + Math.sin(rise), y - rise, 1, 2, "#ffecc9a0");
  }
}
