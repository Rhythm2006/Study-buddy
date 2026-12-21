import type { Dir } from "../../shared/layout";
import { characterSheet, charFrame, LOOKS } from "../game/art/characters";
export const cast = ["Rei", "Ren", "Mika", "Jun", "Yuki", "Kai"];
export const items = ["Film camera", "Headphones", "Cassette", "Rose", "No accessory"];
export const defaultItem = [4, 4, 1, 4, 2, 0];
const sheets = cast.map((name, i) =>
  characterSheet(i, {
    ...LOOKS[[0, 1, 2, 5, 6, 4][i]],
    name,
    hair: ["#241733", "#292032", "#19192d", "#151225", "#dad1f0", "#643534"][i],
    hairShade: ["#453050", "#473550", "#37334b", "#332140", "#8b88af", "#3c2231"][i],
    shirt: ["#b82e54", "#f5d6ac", "#393554", "#344577", "#48415c", "#cf8652"][i],
    shirtShade: ["#721538", "#b88971", "#1a182f", "#222444", "#2d263e", "#945238"][i],
    pants: ["#601f38", "#dab696", "#46568a", "#241831", "#22192d", "#433040"][i],
  }),
);
const cache = new Map<string, HTMLCanvasElement>();
export function frame(look: number, item: number, dir: Dir = "down", pose = "stand", step = 0) {
  const key = [look, item, dir, pose, step].join("-");
  const hit = cache.get(key);
  if (hit) return hit;
  const pic = document.createElement("canvas");
  pic.width = 16;
  pic.height = 22;
  const c = pic.getContext("2d")!;
  const d = charFrame(dir, false, 0) / 3;
  const index =
    pose === "stand"
      ? charFrame(dir, !!step, step < 0 ? 1 : 0)
      : pose === "pool"
        ? 12 + step
        : 15 + d * 2 + Number(pose === "read");
  c.drawImage(sheets[look], index * 16, 0, 16, 22, 0, 0, 16, 22);
  function r(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  if (dir === "left") {
    c.translate(16, 0);
    c.scale(-1, 1);
  }
  const side = dir === "left" || dir === "right";
  if (look === 2) {
    r(1, 2, 3, 6, "#241c37");
    r(1, 2, 3, 1, "#bc4570");
  }
  if (look === 0) {
    r(3, 5, 1, 4, "#261a36");
    r(4, 7, 1, 2, "#ffe1be");
  }
  if (look === 3 && dir !== "up") r(side ? 8 : 4, 4, side ? 5 : 8, 2, "#151124");
  if (look === 4) r(4, 8, 8, 1, "#eb3558");
  if (look === 1 && dir === "down") r(7, 9, 2, 5, "#302135");
  if (item === 1 || look === 2) {
    r(4, 0, 8, 1, "#b7b9da");
    r(3, 1, 1, 4, "#a598c1");
    r(2, 4, 3, 3, "#767798");
    r(2, 4, 1, 3, "#d8e3ff");
    if (!side) r(11, 4, 3, 3, "#b9b7d8");
  }
  if (pose === "read") {
    const x = side ? 7 : 3;
    r(x, 11, 9, 5, "#9b604e");
    r(x, 10, 9, 5, "#ffe8c5");
    r(x + 4, 10, 1, 5, "#b88474");
    for (const i of [1, 5]) r(x + i, 12, 3, 1, "#cba490");
  } else if (pose === "toast") {
    r(13, 10, 1, 5, "#ffe2ba");
    r(11, 8, 5, 1, "#ffebdb");
    r(12, 9, 3, 1, "#ff5e62");
    r(12, 14, 3, 1, "#ffe2ba");
  } else if (dir !== "up" && pose !== "pool") {
    if (item === 0 || item === 2) {
      r(5, 10, 6, 4, item === 0 ? "#141325" : "#e04b61");
      r(6, 11, 4, 2, "#aaa8c4");
      r(7, 11, 2, 2, "#29283e");
    }
    if (item === 3) {
      r(13, 10, 1, 4, "#58a280");
      r(12, 9, 3, 2, "#fa3053");
    }
  }
  cache.set(key, pic);
  return pic;
}
