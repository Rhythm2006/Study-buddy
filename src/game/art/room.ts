import Phaser from "phaser";
import { ROOM_H, ROOM_W, SEATS } from "../../../shared/layout";

type Ctx = CanvasRenderingContext2D;

const C = {
  wall: "#47364f",
  wallStripe: "#4f3c58",
  wallPanel: "#3d2e47",
  wallPanelLine: "#453452",
  wallRail: "#55405f",
  baseboard: "#2a2030",
  floor: "#7b5232",
  floorDark: "#6a4529",
  floorLight: "#87603c",
  trim: "#d9c6a6",
  trimHi: "#ecdcc0",
  wood: "#6b4a33",
  woodDark: "#4a3222",
  rug: "#3f6b63",
  rugDeep: "#34605a",
  rugBorder: "#d9b78c",
  rugGold: "#c59a5c",
  leaf: "#4e7a52",
  leafLight: "#5f8f5f",
  leafDark: "#3d6545",
  pot: "#b0603f",
  potHi: "#c97650",
  shade: "#f0d3a0",
  shadeLo: "#d9b985",
  brass: "#e0b56a",
};

function canvas(w: number, h: number): { c: HTMLCanvasElement; ctx: Ctx } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function px(ctx: Ctx, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function circle(ctx: Ctx, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

function leaf(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, rot: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* room background                                                     */
/* ------------------------------------------------------------------ */

function drawBackground(ctx: Ctx): { x: number; y: number }[] {
  /* ---- wall ---- */
  rect(ctx, 0, 0, ROOM_W, 64, C.wall);
  for (let x = 2; x < ROOM_W; x += 16) rect(ctx, x, 0, 3, 46, C.wallStripe);
  // soft shadow under the ceiling
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(18,10,26,${0.28 - i * 0.045})`;
    ctx.fillRect(0, i, ROOM_W, 1);
  }
  // wainscot panel
  rect(ctx, 0, 46, ROOM_W, 12, C.wallPanel);
  for (let x = 0; x < ROOM_W; x += 12) rect(ctx, x, 47, 1, 10, C.wallPanelLine);
  rect(ctx, 0, 46, ROOM_W, 1, C.wallRail);
  rect(ctx, 0, 58, ROOM_W, 6, C.baseboard);
  rect(ctx, 0, 58, ROOM_W, 1, "#37293f");

  /* ---- floor ---- */
  rect(ctx, 0, 64, ROOM_W, ROOM_H - 64, C.floor);
  const rnd = mulberry(7);
  // plank rows
  for (let row = 0; row < 11; row++) {
    const y = 64 + row * 11;
    for (let x = 0; x < ROOM_W; x += 40) {
      if (rnd() > 0.55) rect(ctx, x, y + 1, 40, 10, C.floorLight);
      if (rnd() > 0.7) rect(ctx, x + 8, y + 5, 14, 1, C.floorDark);
    }
    rect(ctx, 0, y, ROOM_W, 1, C.floorDark);
    const off = (row * 37 + 11) % 60;
    for (let x = off; x < ROOM_W; x += 60) rect(ctx, x, y + 1, 1, 10, C.floorDark);
  }
  // wall shadow on floor
  ctx.fillStyle = "rgba(20,10,24,0.35)";
  ctx.fillRect(0, 64, ROOM_W, 3);

  /* ---- rug ---- */
  rect(ctx, 88, 110, 144, 58, C.rugBorder);
  rect(ctx, 90, 112, 140, 54, C.rug);
  rect(ctx, 96, 118, 128, 42, C.rugDeep);
  // inset border
  rect(ctx, 96, 118, 128, 1, C.rugBorder);
  rect(ctx, 96, 159, 128, 1, C.rugBorder);
  rect(ctx, 96, 118, 1, 42, C.rugBorder);
  rect(ctx, 223, 118, 1, 42, C.rugBorder);
  // little diamonds
  for (let x = 104; x < 220; x += 14) {
    for (const y of [122, 155]) {
      px(ctx, x + 1, y - 1, C.rugGold);
      px(ctx, x, y, C.rugGold);
      px(ctx, x + 1, y, C.rugGold);
      px(ctx, x + 2, y, C.rugGold);
      px(ctx, x + 1, y + 1, C.rugGold);
    }
  }
  // fringe
  for (let y = 111; y < 167; y += 3) {
    rect(ctx, 85, y, 3, 1, C.rugBorder);
    rect(ctx, 232, y, 3, 1, C.rugBorder);
  }

  /* ---- window ---- */
  drawWindow(ctx);

  /* ---- bookshelf ---- */
  drawBookshelf(ctx);

  /* ---- framed picture ---- */
  rect(ctx, 120, 12, 36, 28, C.wood);
  rect(ctx, 122, 14, 32, 24, C.trim);
  rect(ctx, 124, 16, 28, 20, "#2e4a44");
  circle(ctx, 142, 23, 4, "#e8c07a");
  rect(ctx, 124, 28, 28, 8, "#3f6b52");
  rect(ctx, 124, 32, 28, 4, "#365e47");
  rect(ctx, 130, 24, 1, 4, "#2d5a45");
  leaf(ctx, 130, 23, 3, 2, -0.5, "#4f7a5a");
  rect(ctx, 126, 16, 1, 20, "rgba(0,0,0,0.15)");

  /* ---- wall clock ---- */
  circle(ctx, 216, 27, 11, C.woodDark);
  circle(ctx, 216, 27, 9, "#e6d6bd");
  rect(ctx, 216, 21, 1, 6, "#3a2b33");
  rect(ctx, 216, 26, 5, 1, "#3a2b33");
  px(ctx, 215, 20, "#3a2b33");
  px(ctx, 221, 26, "#3a2b33");
  px(ctx, 215, 32, "#3a2b33");
  px(ctx, 210, 26, "#3a2b33");

  /* ---- string lights ---- */
  const bulbs: { x: number; y: number }[] = [];
  const sag = (x: number) => 7 + 0.16875 * x - 0.000546875 * x * x;
  for (let x = 0; x < ROOM_W; x++) {
    px(ctx, x, Math.round(sag(x)), "#2c2131");
  }
  for (let x = 8; x < ROOM_W; x += 14) {
    const y = Math.round(sag(x)) + 2;
    bulbs.push({ x, y: y + 1 });
    rect(ctx, x - 1, y, 3, 3, "#c98a4a");
    rect(ctx, x - 1, y + 1, 3, 2, "#ffd9a0");
    px(ctx, x, y + 1, "#fff3d6");
    px(ctx, x, y, "#5a4030");
  }

  return bulbs;
}

function drawWindow(ctx: Ctx) {
  const x = 36;
  const y = 10;
  // frame
  rect(ctx, x, y, 64, 42, C.trim);
  rect(ctx, x, y, 64, 2, C.trimHi);
  rect(ctx, x, y, 2, 42, C.trimHi);
  // night sky
  const sx = x + 3;
  const sy = y + 3;
  const sw = 58;
  const sh = 36;
  rect(ctx, sx, sy, sw, sh, "#132235");
  rect(ctx, sx, sy + 14, sw, 22, "#182a40");
  rect(ctx, sx, sy + 26, sw, 10, "#1d3147");
  // stars
  const stars: [number, number][] = [
    [6, 5], [14, 10], [22, 4], [31, 8], [40, 3], [48, 12], [52, 6],
    [9, 19], [26, 22], [44, 20], [17, 28], [36, 15],
  ];
  for (const [dx, dy] of stars) px(ctx, sx + dx, sy + dy, "#cfe4f5");
  // crescent moon
  circle(ctx, sx + 46, sy + 12, 5, "#e8dcc0");
  circle(ctx, sx + 44, sy + 11, 4, "#142437");
  // skyline rooftops at the bottom of the window
  rect(ctx, sx, sy + 29, sw, 7, "#0f1c2c");
  rect(ctx, sx + 4, sy + 25, 7, 5, "#112032");
  rect(ctx, sx + 13, sy + 27, 9, 4, "#112032");
  rect(ctx, sx + 34, sy + 24, 8, 6, "#112032");
  rect(ctx, sx + 45, sy + 28, 10, 4, "#112032");
  for (const [dx, dy] of [[6, 27], [8, 27], [16, 29], [37, 26], [39, 26], [49, 30]] as const) {
    px(ctx, sx + dx, sy + dy, "#ffcf7a");
  }
  // mullions
  rect(ctx, x + 32, sy, 2, sh, C.trim);
  rect(ctx, sx, y + 20, sw, 2, C.trim);
  rect(ctx, x + 32, sy, 1, sh, C.trimHi);
  // condensation
  px(ctx, sx + 8, sy + 12, "#5f7d94");
  px(ctx, sx + 9, sy + 13, "#5f7d94");
  px(ctx, sx + 50, sy + 22, "#5f7d94");
  // sill
  rect(ctx, x - 4, y + 42, 72, 4, "#c7b08f");
  rect(ctx, x - 4, y + 45, 72, 1, "#9c8465");
  // tiny succulent on the sill
  rect(ctx, x + 22, y + 38, 6, 4, C.pot);
  rect(ctx, x + 23, y + 36, 1, 2, C.leaf);
  rect(ctx, x + 25, y + 35, 1, 3, C.leaf);
  rect(ctx, x + 27, y + 37, 1, 1, C.leafDark);

  // curtains
  rect(ctx, x - 10, y - 4, 84, 2, "#5a3d2b");
  for (const side of [0, 1]) {
    for (let row = 0; row < 46; row++) {
      const wob = Math.round(Math.sin(row / 5) * 1.2);
      const cx = side === 0 ? x - 8 + wob : x + 60 - wob;
      rect(ctx, cx, y - 2 + row, 12, 1, "#8a5568");
      rect(ctx, cx + (side === 0 ? 3 : 8), y - 2 + row, 1, 1, "#70445a");
      rect(ctx, cx + (side === 0 ? 8 : 3), y - 2 + row, 1, 1, "#9c6478");
    }
    // tie-back
    const tx = side === 0 ? x - 9 : x + 60;
    rect(ctx, tx, y + 24, 13, 2, C.rugGold);
  }
}

function drawBookshelf(ctx: Ctx) {
  const x = 242;
  const y = 4;
  const w = 70;
  const h = 54;
  rect(ctx, x, y, w, h, "#5b3d2a");
  rect(ctx, x, y, w, 2, "#74513a");
  rect(ctx, x + 4, y + 4, w - 8, h - 8, "#33221a");
  // shelf boards
  for (const sy of [y + 18, y + 32, y + 46]) {
    rect(ctx, x + 4, sy, w - 8, 2, "#6b4a33");
    rect(ctx, x + 4, sy, w - 8, 1, "#7d583c");
  }

  const bookColors = [
    "#c96f5a", "#d9a94e", "#6f8f6a", "#5f8fa8", "#8a6fa8",
    "#d07a8a", "#e0d2b4", "#7aa8a0", "#b96a3c", "#3f6b63",
  ];
  const rnd = mulberry(23);
  const rows: [number, number][] = [
    [y + 5, 13],
    [y + 19, 13],
    [y + 33, 13],
  ];
  for (const [ry, rh] of rows) {
    let bx = x + 6;
    while (bx < x + w - 8) {
      const bw = rnd() > 0.75 ? 4 : 3;
      const bh = Math.min(rh, 8 + Math.floor(rnd() * 5));
      if (rnd() > 0.9) {
        bx += 2;
        continue;
      }
      const col = bookColors[Math.floor(rnd() * bookColors.length)];
      rect(ctx, bx, ry + (rh - bh), bw, bh, col);
      rect(ctx, bx, ry + (rh - bh) + 2, bw, 1, "rgba(0,0,0,0.22)");
      rect(ctx, bx, ry + (rh - bh), 1, bh, "rgba(255,255,255,0.12)");
      bx += bw + (rnd() > 0.8 ? 1 : 0);
    }
  }
  // a little plant trailing over the top shelf corner
  rect(ctx, x + w - 16, y + 3, 7, 4, C.pot);
  leaf(ctx, x + w - 14, y + 1, 4, 2, -0.6, C.leaf);
  leaf(ctx, x + w - 10, y + 2, 3, 2, 0.5, C.leafLight);
  leaf(ctx, x + w - 8, y + 8, 2, 4, 0.3, C.leafDark);
}

/* ------------------------------------------------------------------ */
/* furniture sprites                                                   */
/* ------------------------------------------------------------------ */

function drawTable(ctx: Ctx) {
  const w = 92;
  // soft shadow on the rug
  ctx.fillStyle = "rgba(12,6,16,0.35)";
  ctx.beginPath();
  ctx.ellipse(w / 2, 35, 44, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  // top
  rect(ctx, 0, 2, w, 28, "#a06a3c");
  rect(ctx, 2, 4, w - 4, 22, "#ad7745");
  rect(ctx, 2, 4, w - 4, 1, "#bd8653");
  // plank seams + grain
  for (const gx of [10, 30, 52, 74]) rect(ctx, gx, 5, 1, 21, "#9a6438");
  rect(ctx, 14, 11, 12, 1, "#9a6438");
  rect(ctx, 56, 20, 14, 1, "#9a6438");
  rect(ctx, 34, 9, 12, 1, "#9a6438");
  rect(ctx, 76, 13, 10, 1, "#9a6438");
  // front edge
  rect(ctx, 0, 30, w, 6, "#6f4526");
  rect(ctx, 0, 30, w, 1, "#8a5a33");
  rect(ctx, 0, 35, w, 1, "#523320");
  // rounded top corners
  ctx.clearRect(0, 2, 2, 2);
  ctx.clearRect(w - 2, 2, 2, 2);
  ctx.clearRect(0, 34, 2, 2);
  ctx.clearRect(w - 2, 34, 2, 2);
}

function drawChair(ctx: Ctx) {
  // 14 x 11 backrest
  rect(ctx, 1, 0, 12, 10, "#6b4527");
  rect(ctx, 1, 0, 12, 1, "#7d5733");
  rect(ctx, 1, 0, 1, 10, "#7d5733");
  rect(ctx, 4, 2, 1, 7, "#553621");
  rect(ctx, 9, 2, 1, 7, "#553621");
  rect(ctx, 13, 1, 1, 10, "#4e3220");
  ctx.clearRect(1, 0, 1, 1);
  ctx.clearRect(12, 0, 1, 1);
  ctx.clearRect(1, 9, 1, 1);
  ctx.clearRect(12, 9, 1, 1);
}

function drawMug(ctx: Ctx) {
  rect(ctx, 1, 2, 4, 4, "#efe2cd");
  rect(ctx, 1, 2, 4, 1, "#8a5a3a");
  rect(ctx, 1, 5, 4, 1, "#cdbfa8");
  rect(ctx, 5, 3, 1, 2, "#efe2cd");
}

function drawCandle(ctx: Ctx) {
  rect(ctx, 1, 8, 5, 2, "#c9a15e");
  rect(ctx, 2, 3, 3, 6, "#f0e2c8");
  rect(ctx, 2, 3, 1, 6, "#fff5e2");
  rect(ctx, 2, 8, 3, 1, "#d6c6a8");
  rect(ctx, 3, 1, 1, 2, "#ffd27a");
  px(ctx, 3, 0, "#fff1c9");
}

function drawPlant(ctx: Ctx) {
  // pot
  for (let i = 0; i < 10; i++) {
    const inset = Math.round(i * 0.35);
    rect(ctx, 8 + inset, 24 + i, 18 - inset * 2, 1, i < 2 ? C.potHi : C.pot);
  }
  rect(ctx, 7, 22, 20, 3, C.potHi);
  rect(ctx, 8, 25, 18, 1, "#8f4a2f");
  rect(ctx, 10, 22, 2, 3, "#d98b63");
  rect(ctx, 10, 25, 14, 1, "#3a2a22");
  // stems
  const stem = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = "#3d6545";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  stem(17, 25, 17, 9);
  stem(17, 22, 9, 12);
  stem(17, 22, 25, 13);
  stem(17, 18, 11, 6);
  stem(17, 18, 23, 7);
  // leaves
  leaf(ctx, 17, 5, 3, 6, 0, C.leafLight);
  leaf(ctx, 9, 10, 4, 7, -0.7, C.leaf);
  leaf(ctx, 25, 10, 4, 7, 0.7, C.leaf);
  leaf(ctx, 5, 16, 4, 6, -1.1, C.leafDark);
  leaf(ctx, 29, 17, 4, 6, 1.1, C.leafDark);
  leaf(ctx, 12, 18, 4, 5, -0.9, C.leafLight);
  leaf(ctx, 22, 18, 4, 5, 0.9, C.leaf);
  // leaf veins
  rect(ctx, 17, 2, 1, 6, "#4a7a4f");
  rect(ctx, 7, 8, 1, 5, "#3d6545");
  rect(ctx, 26, 8, 1, 5, "#3d6545");
}

function drawLamp(ctx: Ctx) {
  // base + pole
  rect(ctx, 5, 50, 14, 3, "#3a2b33");
  rect(ctx, 7, 49, 10, 1, "#4a3845");
  rect(ctx, 11, 13, 2, 37, "#4a3845");
  rect(ctx, 11, 13, 1, 37, "#5d4757");
  // shade (trapezoid)
  for (let i = 0; i < 13; i++) {
    const half = 3 + Math.round(i * 0.62);
    rect(ctx, 12 - half, 1 + i, half * 2, 1, i > 8 ? C.shadeLo : C.shade);
  }
  rect(ctx, 8, 1, 8, 1, "#fbe6bd");
  // shade ribs
  rect(ctx, 6, 11, 12, 1, "#c9a66f");
  rect(ctx, 12, 1, 1, 13, "rgba(160,120,70,0.35)");
  // pull chain
  rect(ctx, 17, 13, 1, 4, C.brass);
  px(ctx, 17, 17, "#fff1c9");
}

function drawCat(ctx: Ctx) {
  // tail
  rect(ctx, 19, 8, 3, 2, "#c98f4d");
  rect(ctx, 21, 5, 1, 4, "#c98f4d");
  px(ctx, 20, 4, "#c98f4d");
  // body
  rect(ctx, 4, 4, 15, 7, "#d9a05b");
  rect(ctx, 4, 9, 15, 2, "#c98f4d");
  rect(ctx, 8, 4, 2, 5, "#c98f4d");
  rect(ctx, 13, 4, 2, 5, "#c98f4d");
  rect(ctx, 5, 3, 13, 2, "#e6b271");
  // head
  rect(ctx, 1, 3, 8, 7, "#d9a05b");
  rect(ctx, 1, 1, 2, 2, "#c98f4d");
  rect(ctx, 6, 1, 2, 2, "#c98f4d");
  px(ctx, 2, 2, "#e8b98a");
  px(ctx, 6, 2, "#e8b98a");
  // sleepy face
  rect(ctx, 2, 5, 2, 1, "#5a3d2b");
  rect(ctx, 5, 5, 2, 1, "#5a3d2b");
  px(ctx, 4, 6, "#b5654a");
  px(ctx, 1, 6, "#e8b98a");
  px(ctx, 8, 6, "#e8b98a");
  // paws
  rect(ctx, 3, 10, 3, 1, "#e6b271");
  rect(ctx, 8, 10, 3, 1, "#e6b271");
}

/* ------------------------------------------------------------------ */
/* glow + vignette + shadow                                            */
/* ------------------------------------------------------------------ */

function drawGlow(size: number, r: number, g: number, b: number) {
  const { c, ctx } = canvas(size, size);
  const grd = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, `rgba(${r},${g},${b},0.9)`);
  grd.addColorStop(0.3, `rgba(${r},${g},${b},0.42)`);
  grd.addColorStop(0.65, `rgba(${r},${g},${b},0.12)`);
  grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function drawVignette() {
  const { c, ctx } = canvas(ROOM_W, ROOM_H);
  const grd = ctx.createRadialGradient(160, 100, 62, 160, 100, 205);
  grd.addColorStop(0, "rgba(10,5,18,0)");
  grd.addColorStop(0.55, "rgba(10,5,18,0.16)");
  grd.addColorStop(1, "rgba(8,4,14,0.66)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, ROOM_W, ROOM_H);
  // warm floor bounce at the bottom edge
  const lin = ctx.createLinearGradient(0, 150, 0, ROOM_H);
  lin.addColorStop(0, "rgba(8,4,14,0)");
  lin.addColorStop(1, "rgba(8,4,14,0.35)");
  ctx.fillStyle = lin;
  ctx.fillRect(0, 150, ROOM_W, 30);
  return c;
}

function drawShadow() {
  const { c, ctx } = canvas(14, 5);
  ctx.fillStyle = "rgba(12,6,18,0.42)";
  ctx.beginPath();
  ctx.ellipse(7, 2.5, 6, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

/* ------------------------------------------------------------------ */

export interface RoomTextures {
  bulbs: { x: number; y: number }[];
}

export function buildRoomTextures(scene: Phaser.Scene): RoomTextures {
  const add = (key: string, w: number, h: number, draw: (ctx: Ctx) => void) => {
    const { c, ctx } = canvas(w, h);
    draw(ctx);
    scene.textures.addCanvas(key, c);
  };

  const { c: bg, ctx: bgCtx } = canvas(ROOM_W, ROOM_H);
  const bulbs = drawBackground(bgCtx);
  scene.textures.addCanvas("room-bg", bg);

  add("table", 92, 38, drawTable);
  add("chair", 14, 11, drawChair);
  add("mug", 6, 6, drawMug);
  add("candle", 7, 11, drawCandle);
  add("plant", 34, 34, drawPlant);
  add("lamp", 24, 54, drawLamp);
  add("cat", 22, 12, drawCat);

  scene.textures.addCanvas("glow-warm", drawGlow(128, 255, 186, 110));
  scene.textures.addCanvas("glow-soft", drawGlow(96, 255, 214, 150));
  scene.textures.addCanvas("glow-cool", drawGlow(120, 120, 165, 235));
  scene.textures.addCanvas("vignette", drawVignette());
  scene.textures.addCanvas("shadow", drawShadow());

  return { bulbs };
}

/**
 * Pixels (room-space) where a mug sits for each seat. They're offset beside
 * each seat so a sitter's body never hides their own cup.
 */
export const MUG_SPOTS: { x: number; y: number }[] = SEATS.map((_, i) => {
  switch (i) {
    case 0:
      return { x: 140, y: 106 };
    case 1:
      return { x: 170, y: 106 };
    case 2:
      return { x: 200, y: 106 };
    case 3:
      return { x: 140, y: 126 };
    case 4:
      return { x: 170, y: 126 };
    case 5:
      return { x: 200, y: 126 };
    case 6:
      return { x: 127, y: 116 };
    default:
      return { x: 188, y: 116 };
  }
});

/** table sprite is placed here; mugs are positioned relative to it */
export const TABLE_ORIGIN = { x: 114, y: 102 };
