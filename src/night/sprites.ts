import type { Dir } from "../../shared/layout";

export const cast = ["Rei", "Ren", "Mika", "Jun", "Yuki", "Kai"];
export const items = ["Film camera", "Headphones", "Cassette", "Rose", "No accessory"];
export const defaultItem = [4, 4, 1, 4, 2, 0];
const ink = "#090714",
  silver = "#a9b5e6",
  white = "#fff6df";
// hair shadow, hair highlight, jacket, jacket light, jacket shade, trousers
const colors = [
  ["#181126", "#48334e", "#991334", "#d84955", "#560d28", "#75102c"],
  ["#191327", "#453453", "#ffe7c1", "#fff7e2", "#ac816b", "#e6c8aa"],
  ["#16122c", "#463b61", "#28243c", "#665d80", "#17132a", "#36457e"],
  ["#151027", "#382742", "#182958", "#35518c", "#121736", "#14162b"],
  ["#bebedb", "#f8f0ff", "#37344e", "#726a89", "#201c31", "#282338"],
  ["#4e2731", "#915244", "#bd7b4e", "#f4b774", "#693939", "#3b2b36"],
];
type Pose = "stand" | "sit" | "read" | "pool" | "toast";
const cache = new Map<string, HTMLCanvasElement>();

// The centre of the feet is (14,40). Every contact pose is a complete sprite.
// All frames use integer pixels, including the cuffs and the book.
export function frame(look: number, item: number, dir: Dir = "down", pose: Pose = "stand", step = 0) {
  const key = [look, item, dir, pose, step].join("/");
  const saved = cache.get(key);
  if (saved) return saved;
  const tile = document.createElement("canvas");
  tile.width = 28;
  tile.height = 42;
  const c = tile.getContext("2d")!;
  const [hair, glint, coat, rim, shade, pants] = colors[look] ?? colors[0];
  const skin = look === 3 ? "#ae654a" : "#ffc6aa",
    blush = look === 3 ? "#7e3b32" : "#e38c81";
  const side = dir === "right" || dir === "left",
    back = dir === "up",
    sit = pose !== "stand";
  if (dir === "left") {
    c.translate(28, 0);
    c.scale(-1, 1);
  }
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  // Legs alternate through a passing frame. Sleeves stay on the torso.
  for (const sign of [-1, 1]) {
    const stride = step * sign;
    const x = side ? 12 + sign + (sit ? 3 : stride * 3) : 12 + sign * 3;
    const y = 37 - (stride < 0 ? 2 : 0);
    const fabric = pose === "pool" || look === 0 ? skin : pants;
    box(x - 1, 27, 6, y - 24, ink);
    box(x, 28, 4, y - 28, fabric);
    box(x, 28, 1, y - 28, "#ffffff40");
    if (pose === "pool") {
      box(x, 28, 4, 4, pants);
      box(x, 32, 4, 1, rim);
      box(x, 36, 4, 3, skin);
      box(x - 1, 39, 6, 1, "#74ddff");
      box(x, 40, 5, 1, "#3296d9");
    } else {
      box(x, y, side ? 6 : 4, 3, ink);
      box(x, y, 3, 1, "#645273");
    }
  }
  if (sit) c.translate(0, pose === "pool" ? 1 : 3);
  else if (step) c.translate(0, -1);
  // Jackets
  box(8, 16, 12, 12, ink);
  box(9, 17, 10, 10, coat);
  box(9, 17, 1, 9, rim);
  box(17, 18, 2, 9, shade);
  box(9, 26, 10, 1, shade);
  if (look === 0 || look === 5) {
    box(7, 26, 14, 6, ink);
    box(8, 26, 12, 5, look === 0 ? pants : coat);
    box(8, 27, 1, 4, rim);
    box(17, 27, 3, 4, shade);
  }
  if (!back) {
    const x = side ? 17 : 14;
    box(x - 3, 17, 6, 2, ink);
    box(x - 2, 19, 4, 2, look === 3 ? "#a32d50" : ink);
    box(x - 1, 21, 2, 5, ink);
    box(x - 2, 18, 4, 1, blush);
    box(x - 4, 18, 1, 3, rim);
    box(x - 3, 21, 1, 1, rim);
    if (look === 1 || look === 3)
      for (const i of [22, 25]) {
        box(x - 2, i, 1, 1, shade);
        box(x + 2, i, 1, 1, shade);
      }
  }
  if (look === 4) {
    box(7, 17, 14, 3, "#a40c2b");
    box(9, 19, 11, 1, "#ff3556");
    box(9, 20, 3, 4, "#7c1035");
  }
  const raised = pose === "read" || pose === "toast";
  for (const sign of [-1, 1]) {
    if (side && sign === 1) continue;
    const x = side ? 11 : 12 + 6 * sign;
    box(x - 1, 18, 6, 10, ink);
    box(x, 18, 4, 7, coat);
    box(x, 19, 1, 5, rim);
    box(x, 24, 4, 1, shade);
    if (pose === "pool") {
      box(x + sign, 23, 4, 3, coat);
      box(x + 2 * sign, 25, 4, 2, skin);
      box(x + 2 * sign, 27, 4, 1, blush);
    } else if (raised || sit) {
      const dx = side ? 4 : -sign * 2;
      box(x + dx, 22, 4, 4, ink);
      box(x + dx, 22, 4, 3, coat);
      box(x + dx + (side ? 3 : -sign), 22, 3, 3, skin);
    } else {
      box(x, 25, 4, 2, skin);
      box(x, 27, 3, 1, blush);
    }
  }
  if (!back && !raised) {
    const x = side ? 15 : 10;
    if (item === 0) {
      box(x, 20, 8, 6, ink);
      box(x, 21, 8, 1, silver);
      box(x + 2, 19, 3, 1, ink);
      box(x + 3, 21, 4, 4, "#807b98");
      box(x + 4, 22, 2, 2, ink);
      box(x + 4, 22, 1, 1, white);
    } else if (item === 2) {
      box(x + 3, 22, 6, 6, ink);
      box(x + 4, 23, 4, 4, "#ea284b");
      box(x + 4, 24, 4, 2, silver);
      box(x + 5, 25, 2, 1, ink);
    } else if (item === 3) {
      box(x + 7, 21, 1, 6, "#558e77");
      box(x + 6, 20, 4, 3, "#e5153d");
      box(x + 6, 20, 2, 1, "#ff988d");
    }
  }
  if (pose === "read") {
    const x = side ? 13 : 7;
    for (let i = 0; i < 2; i++) {
      const a = x + 7 * i;
      box(a, 20, 7, 7, "#50232e");
      box(a, 20, 7, 6, i ? "#ffeacd" : "#d6ae95");
      box(a + i, 21, 6, 4, i ? "#fff3d9" : "#f8d9ba");
      box(a + 1, 22, 4, 1, "#c1927f");
      box(a + 1, 24, 4, 1, "#c1927f");
      box(i ? x + 12 : x - 1, 24, 3, 2, skin);
    }
    box(x + 6, 21, 1, 6, "#ab7065");
  }
  if (pose === "toast") {
    const x = side ? 23 : 21;
    box(x, 20, 1, 6, white);
    box(x - 2, 25, 5, 1, white);
    box(x - 4, 16, 9, 1, white);
    for (let j = 1; j <= 3; j++) {
      box(x - 4 + j, 16 + j, 9 - j * 2, 1, white);
      box(x - 3 + j, 16 + j, 7 - j * 2, 1, "#fa4760");
    }
    box(x - 2, 22, 3, 2, skin);
  }
  // Hair silhouette, bangs, cold reflected edge, then face.
  if (look === 2) {
    box(1, 5, 6, 11, ink);
    box(3, 3, 7, 5, hair);
    box(2, 6, 2, 8, glint);
    box(1, 15, 2, 2, hair);
    box(5, 4, 2, 3, "#ef3854");
  }
  const bob = look === 0 || look === 4;
  box(5, 6, 18, bob ? 12 : 9, ink);
  box(6, 4, 16, 12, ink);
  box(8, 2, 12, 15, ink);
  box(10, 1, 8, 1, ink);
  box(6, 6, 16, bob ? 11 : 8, hair);
  box(7, 4, 14, 9, hair);
  box(9, 3, 10, 5, hair);
  box(7, 5, 2, 3, glint);
  box(9, 4, 6, 1, glint);
  box(6, 8, 1, 6, glint);
  box(6, 6, 1, 3, silver);
  if (!bob && look !== 2) {
    for (const [x, y] of [
      [5, 5],
      [7, 3],
      [10, 1],
      [14, 2],
      [18, 1],
      [20, 4],
      [22, 7],
    ]) {
      box(x, y, 2, 3, ink);
      box(x, y + 1, 2, 1, glint);
    }
  }
  if (!back) {
    const x = side ? 14 : 8,
      w = side ? 9 : 12;
    box(x, 9, w, 7, skin);
    box(x + 1, 16, w - 2, 1, skin);
    box(x, 9, w, 1, blush);
    box(x - 1, 12, 2, 3, skin);
    box(x, 14, 2, 1, blush);
    if (look === 0 || look === 2) {
      box(x, 8, w, 2, hair);
      box(x + 3, 9, 1, 2, hair);
      box(x + 7, 9, 1, 2, hair);
    } else for (let i = 0; i < 3; i++) box(x + i * 3, 7, 2, 5 - i, hair);
    if (look === 4) {
      box(x, 8, 4, 4, hair);
      box(x + 2, 10, 1, 3, glint);
    }
    if (look === 3) {
      box(x, 11, w, 1, ink);
      box(x + 1, 11, 4, 3, ink);
      box(x + 7, 11, 4, 3, ink);
      box(x + 2, 11, 2, 1, silver);
    } else {
      if (!side) box(x + 2, 11, 2, 4, ink);
      box(x + w - 3, 11, 2, 4, ink);
    }
    if (look === 0) {
      box(x - 2, 14, 2, 3, silver);
      box(x - 2, 15, 2, 1, white);
    }
  }
  if (item === 1 || look === 2) {
    box(9, 1, 10, 1, silver);
    box(7, 2, 3, 1, white);
    box(6, 3, 1, 6, silver);
    box(19, 2, 2, 1, white);
    for (const x of side ? [8] : [4, 20]) {
      box(x, 8, 5, 7, ink);
      box(x, 9, 4, 5, glint);
      box(x, 9, 1, 5, silver);
      box(x + 1, 9, 2, 1, white);
      box(x + 1, 13, 2, 1, silver);
    }
  }
  cache.set(key, tile);
  return tile;
}
