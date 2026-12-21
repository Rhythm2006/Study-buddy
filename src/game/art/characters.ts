import type Phaser from "phaser";
import type { Dir } from "../../../shared/layout";

export interface Look {
  name: string;
  skin: string;
  skinShade: string;
  hair: string;
  hairShade: string;
  shirt: string;
  shirtShade: string;
  pants: string;
  shoes: string;
  blush: string;
}

export const LOOKS: Look[] = [
  { name: "clay", skin: "#f2c9a0", skinShade: "#d9a97e", hair: "#4a3226", hairShade: "#37241b", shirt: "#c96f5a", shirtShade: "#a9553f", pants: "#3f4a6b", shoes: "#2b2320", blush: "#e2907f" },
  { name: "moss", skin: "#e8b78e", skinShade: "#c9966f", hair: "#2b2b33", hairShade: "#1c1c22", shirt: "#6f8f6a", shirtShade: "#567353", pants: "#4a3a2f", shoes: "#2a211c", blush: "#dd8b78" },
  { name: "lilac", skin: "#f7d6b3", skinShade: "#dcb38c", hair: "#b96a3c", hairShade: "#96502a", shirt: "#8a6fa8", shirtShade: "#6d5589", pants: "#3a3f52", shoes: "#2a2630", blush: "#e79a8c" },
  { name: "honey", skin: "#c98e68", skinShade: "#a8714f", hair: "#1f1a1a", hairShade: "#120f0f", shirt: "#d9a94e", shirtShade: "#b3873a", pants: "#33475c", shoes: "#211b18", blush: "#cf7a63" },
  { name: "sea", skin: "#f2c9a0", skinShade: "#d9a97e", hair: "#d9b15e", hairShade: "#b38e42", shirt: "#5f8fa8", shirtShade: "#487389", pants: "#5a4a3f", shoes: "#2b2320", blush: "#e2907f" },
  { name: "rose", skin: "#a9714f", skinShade: "#8a5a3c", hair: "#3a2a22", hairShade: "#241811", shirt: "#d07a8a", shirtShade: "#ac5c6b", pants: "#2f3a4a", shoes: "#1e1815", blush: "#c26c5c" },
  { name: "oat", skin: "#f7d6b3", skinShade: "#dcb38c", hair: "#7a4a8a", hairShade: "#5f3670", shirt: "#e0d2b4", shirtShade: "#bfae8e", pants: "#4a5a6a", shoes: "#2a2630", blush: "#e79a8c" },
  { name: "jade", skin: "#e8b78e", skinShade: "#c9966f", hair: "#5a4636", hairShade: "#3f3024", shirt: "#7aa8a0", shirtShade: "#5f8881", pants: "#4b3f56", shoes: "#2a211c", blush: "#dd8b78" },
];

const FRAME_W = 16;
const FRAME_H = 22;
const DIR_ORDER: Dir[] = ["down", "left", "right", "up"];
const FRAMES = 23;

interface Ctx2D extends CanvasRenderingContext2D {}

function rect(ctx: Ctx2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawFront(ctx: Ctx2D, l: Look, step: number, back: boolean) {
  const bob = step ? -1 : 0;

  // head
  if (back) {
    rect(ctx, 3, 1, 10, 8, l.hair);
    rect(ctx, 3, 7, 10, 2, l.hairShade);
  } else {
    rect(ctx, 3, 1, 10, 7, l.hair);
    rect(ctx, 4, 3, 8, 5, l.skin);
    rect(ctx, 5, 7, 6, 1, l.skinShade);
    rect(ctx, 3, 3, 1, 4, l.hair);
    rect(ctx, 12, 3, 1, 4, l.hair);
    rect(ctx, 4, 1, 8, 2, l.hair);
    rect(ctx, 5, 1, 2, 1, l.hairShade);
    rect(ctx, 6, 5, 1, 1, "#2b2028");
    rect(ctx, 9, 5, 1, 1, "#2b2028");
    rect(ctx, 5, 7, 1, 1, l.blush);
    rect(ctx, 10, 7, 1, 1, l.blush);
  }

  // body
  rect(ctx, 4, 8 + bob, 8, 7, l.shirt);
  rect(ctx, 4, 13 + bob, 8, 2, l.shirtShade);
  if (!back) rect(ctx, 7, 8 + bob, 2, 1, l.skinShade);

  // arms (swing with the stride)
  const lSwing = step === 1 ? 1 : 0;
  const rSwing = step === 2 ? 1 : 0;
  rect(ctx, 2, 9 + bob + lSwing, 2, 4, l.shirt);
  rect(ctx, 2, 13 + bob + lSwing, 2, 2, l.skin);
  rect(ctx, 12, 9 + bob + rSwing, 2, 4, l.shirt);
  rect(ctx, 12, 13 + bob + rSwing, 2, 2, l.skin);

  // legs
  if (step === 1) {
    rect(ctx, 4, 15, 3, 5, l.pants);
    rect(ctx, 4, 20, 3, 2, l.shoes);
    rect(ctx, 9, 15, 3, 3, l.pants);
    rect(ctx, 9, 18, 3, 2, l.shoes);
  } else if (step === 2) {
    rect(ctx, 4, 15, 3, 3, l.pants);
    rect(ctx, 4, 18, 3, 2, l.shoes);
    rect(ctx, 9, 15, 3, 5, l.pants);
    rect(ctx, 9, 20, 3, 2, l.shoes);
  } else {
    rect(ctx, 4, 15, 3, 4, l.pants);
    rect(ctx, 4, 19, 3, 2, l.shoes);
    rect(ctx, 9, 15, 3, 4, l.pants);
    rect(ctx, 9, 19, 3, 2, l.shoes);
  }
}

function drawLeft(ctx: Ctx2D, l: Look, step: number) {
  const bob = step ? -1 : 0;

  // head: facing left, hair wraps the back (right side)
  rect(ctx, 3, 1, 9, 8, l.hair);
  rect(ctx, 3, 4, 7, 4, l.skin);
  rect(ctx, 3, 7, 5, 1, l.skinShade);
  rect(ctx, 10, 3, 2, 6, l.hairShade);
  rect(ctx, 3, 1, 6, 1, l.hairShade);
  rect(ctx, 4, 5, 1, 1, "#2b2028");
  rect(ctx, 4, 7, 1, 1, l.blush);

  // body
  rect(ctx, 4, 8 + bob, 8, 7, l.shirt);
  rect(ctx, 4, 13 + bob, 8, 2, l.shirtShade);

  // near arm swings forward / back
  const ax = step === 1 ? 4 : step === 2 ? 8 : 6;
  rect(ctx, ax, 9 + bob, 2, 4, l.shirt);
  rect(ctx, ax, 13 + bob, 2, 2, l.skinShade);

  // legs
  if (step === 1) {
    rect(ctx, 4, 15, 4, 4, l.pants);
    rect(ctx, 3, 19, 5, 2, l.shoes);
    rect(ctx, 9, 15, 3, 3, l.pants);
    rect(ctx, 9, 18, 3, 2, l.shoes);
  } else if (step === 2) {
    rect(ctx, 8, 15, 4, 4, l.pants);
    rect(ctx, 8, 19, 5, 2, l.shoes);
    rect(ctx, 4, 15, 3, 3, l.pants);
    rect(ctx, 4, 18, 3, 2, l.shoes);
  } else {
    rect(ctx, 5, 15, 5, 4, l.pants);
    rect(ctx, 5, 19, 5, 2, l.shoes);
  }
}

/** the walk and seated poses for a look, drawn to an offscreen canvas */
export function characterSheet(lookIndex: number, palette?: Look): HTMLCanvasElement {
  const look = palette ?? LOOKS[((lookIndex % LOOKS.length) + LOOKS.length) % LOOKS.length];
  const canvas = document.createElement("canvas");
  canvas.width = FRAME_W * FRAMES;
  canvas.height = FRAME_H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  DIR_ORDER.forEach((dir, d) => {
    for (let step = 0; step < 3; step++) {
      const frame = d * 3 + step;
      ctx.save();
      ctx.translate(frame * FRAME_W, 0);
      ctx.beginPath();
      ctx.rect(0, 0, FRAME_W, FRAME_H);
      ctx.clip();
      if (dir === "down") drawFront(ctx, look, step, false);
      else if (dir === "up") drawFront(ctx, look, step, true);
      else if (dir === "left") drawLeft(ctx, look, step);
      else {
        // mirror the left-facing sheet
        ctx.translate(FRAME_W, 0);
        ctx.scale(-1, 1);
        drawLeft(ctx, look, step);
      }
      ctx.restore();
    }
  });
  // Braced hands, bent knees and alternating dangling feet.
  for (let pose = 0; pose < 3; pose++) {
    ctx.save();
    ctx.translate((12 + pose) * FRAME_W, 0);
    drawFront(ctx, look, 0, false);
    ctx.clearRect(0, 9, 16, 13);
    rect(ctx, 4, 9, 8, 4, look.shirt);
    rect(ctx, 4, 12, 8, 1, look.shirtShade);
    rect(ctx, 3, 13, 10, 3, look.pants);
    for (const left of [true, false]) {
      const x = left ? 3 : 10;
      const lift = pose === (left ? 1 : 2) ? 1 : 0;
      rect(ctx, left ? 2 : 11, 9, 3, 3, look.shirt);
      rect(ctx, left ? 1 : 13, 11, 2, 3, look.skinShade);
      rect(ctx, left ? 0 : 13, 13, 3, 1, look.skin);
      rect(ctx, x, 15, 3, 6 - lift, look.skinShade);
      rect(ctx, x, 15, 3, 2, look.skin);
      rect(ctx, x + (left ? -lift : lift), 20 - lift, 3, 2, look.skin);
    }
    ctx.restore();
  }
  // Chair poses, with tucked legs and a second frame leaning in to read.
  DIR_ORDER.forEach((dir, d) => {
    for (const lean of [0, 1]) {
      ctx.save();
      ctx.translate((15 + d * 2 + lean) * FRAME_W, 0);
      if (dir === "right") {
        ctx.translate(FRAME_W, 0);
        ctx.scale(-1, 1);
      }
      const side = dir === "right" || dir === "left";
      ctx.save();
      ctx.translate(side ? -lean : 0, lean);
      if (side) drawLeft(ctx, look, 0);
      else drawFront(ctx, look, 0, dir === "up");
      ctx.restore();
      ctx.clearRect(0, 13, 16, 9);
      if (side) {
        rect(ctx, 2, 13, 10, 3, look.pants);
        rect(ctx, 2, 16, 3, 4, look.pants);
        rect(ctx, 0, 20, 5, 2, look.shoes);
        rect(ctx, 2, 11 + lean, 6, 2, look.shirtShade);
        rect(ctx, 0, 11 + lean, 2, 2, look.skin);
      } else {
        rect(ctx, 3, 13, 10, 3, look.pants);
        for (const x of [3,10]) {
          rect(ctx, x, 16, 3, 3, look.pants);
          rect(ctx, x, 19, 3, 2, look.shoes);
          rect(ctx, x === 3 ? 2 : 12, 12 + lean, 2, 2, look.skin);
        }
      }
      ctx.restore();
    }
  });
  return canvas;
}

/** small data-url image of a look's idle pose, for the persona picker */
export function characterPreview(lookIndex: number): string {
  const sheet = characterSheet(lookIndex);
  const c = document.createElement("canvas");
  c.width = FRAME_W;
  c.height = FRAME_H;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet, 0, 0, FRAME_W, FRAME_H, 0, 0, FRAME_W, FRAME_H);
  return c.toDataURL();
}

export function buildCharacterTexture(scene: Phaser.Scene, lookIndex: number): string {
  const key = `char-${lookIndex}`;
  if (scene.textures.exists(key)) return key;

  const canvas = characterSheet(lookIndex);
  const tex = scene.textures.addCanvas(key, canvas)!;
  for (let i = 0; i < FRAMES; i++) {
    tex.add(i, 0, i * FRAME_W, 0, FRAME_W, FRAME_H);
  }
  return key;
}

const DIR_INDEX: Record<Dir, number> = { down: 0, left: 1, right: 2, up: 3 };

export function charFrame(dir: Dir, moving: boolean, phase: number): number {
  return DIR_INDEX[dir] * 3 + (moving ? (phase % 2) + 1 : 0);
}
