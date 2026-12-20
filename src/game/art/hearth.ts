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
  // Floor cushion by the lamp.
  box(256, 140, 22, 8, dark);
  box(257, 138, 20, 8, fabric);
  box(260, 137, 14, 2, trim);
  box(258, 145, 18, 1, "#623447");
  for (let i = 0; i < 3; i++) box(261 + i * 5, 141, 2, 1, trim);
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

// Freestanding corkboard, with the same eight visible pins as the wall board.
export function easel(c: CanvasRenderingContext2D, goals: {done:boolean}[]) {
  const {box,heart} = brushes(c);
  const ink="#40212a", wood="#925036", rim="#e5a768";
  box(32,100,42,3,"#29182965");
  box(48,54,6,45,ink);
  box(49,55,3,43,wood);
  for (let i=0;i<15;i++) {
    for(const sign of [-1,1]){
      const x=49+sign*(9+Math.floor(i/2));
      box(x,87+i,5,1,ink);
      box(x+1,87+i,3,1,wood);
      box(x+1,87+i,1,1,rim);
    }
  }
  box(28,59,46,31,ink);
  box(29,60,44,28,wood);
  box(29,60,44,1,rim);
  box(31,62,40,24,"#693931");
  box(32,63,38,22,"#b27449");
  box(26,87,50,3,ink);
  box(26,87,50,1,rim);
  box(36,57,30,9,ink);
  box(37,58,28,7,"#365453");
  // Five hand-lettered capitals at native pixel resolution.
  [0b111100101101111,0b111101101101111,0b010101111101101,0b100100100100111,0b111100111001111].forEach((glyph,i)=>{
    for(let k=0;k<15;k++)if(glyph & (1<<(14-k)))box(42+i*4+k%3,59+Math.floor(k/3),1,1,"#ffe8ad");
  });
  for(let i=0;i<8;i++){
    const x=34+9*(i%4),y=i<4?68:77;
    const g=goals[i];
    if(g){
      box(x+1,y+1,7,7,"#693933");
      box(x,y,7,7,g.done?"#a4dec2":i%2?"#ffc5cb":"#ffdf92");
      box(x+1,y+2,5,1,"#986047");
      box(x+1,y+4,3,1,"#986047");
      if(g.done)box(x+5,y+5,2,2,"#358368");
    }
    box(x+3,y,2,2,"#843438");
    box(x+3,y,1,1,"#ffa796");
  }
  heart(66,64);
}
