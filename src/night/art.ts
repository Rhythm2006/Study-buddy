// Native room pixels. Static furniture and buildings are drawn once per floor.
export function tools(c: CanvasRenderingContext2D) {
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function oval(x: number, y: number, w: number, h: number, color: string) {
    for (let i = -h; i <= h; i++) {
      const span = Math.round(w * Math.sqrt(1 - (i * i) / (h + 0.3) ** 2));
      rect(x - span, y + i, span * 2 + 1, 1, color);
    }
  }
  function glow(x: number, y: number, s: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = g;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  return { rect, oval, glow };
}
const black = "#060512",
  silver = "#b4aadd",
  blue = "#352953",
  peach = "#ffdcaf",
  rose = "#ff204e",
  ice = "#edf5ff";
export const panes = [27, 83, 139, 195, 251];
export const beacons = [
  [56, 44],
  [106, 34],
  [123, 28],
  [147, 54],
  [168, 39],
  [212, 14],
  [264, 46],
  [283, 43],
];
export function scenery(out: boolean) {
  const art = document.createElement("canvas");
  art.width = 320;
  art.height = 180;
  const c = art.getContext("2d")!,
    { rect: r, oval: o, glow: g } = tools(c);
  let seed = 483;
  const dice = (n: number) => {
    seed = (seed * 16807) % 2147483647;
    return Math.floor((seed * n) / 2147483647);
  };

  const sky = c.createLinearGradient(0, 0, 0, 79);
  sky.addColorStop(0, "#02010a");
  sky.addColorStop(0.5, "#050725");
  sky.addColorStop(1, "#103bb0");
  c.fillStyle = sky;
  c.fillRect(0, 0, 320, 80);
  for (let i = 0; i < 88; i++) r(dice(320), dice(52), 1, 1, i % 3 ? "#5466b2" : ice);
  g(45, 23, 13, "#ff499e50");
  o(45, 23, 6, 6, "#ff91c7");
  o(48, 21, 6, 6, "#0e0823");
  // Three overlapping city layers, with a fixed landmark visible on both floors.
  function tower(x: number, y: number, w: number, layer: number) {
    const tone = ["#1041b4", "#081c63", "#050c32"][layer];
    r(x, y, w, 80 - y, tone);
    r(x, y, 2, 80 - y, ["#3163e5", "#204399", "#101f59"][layer]);
    r(x, y, w, 1, layer === 1 ? ice : "#4e72dd");
    for (let j = y + 2; j < 79; j += 3)
      for (let k = x + 2; k < x + w - 1; k += 3) {
        if (dice(5) < 3) r(k, j, 2, 1, [ice, "#8dbaff", "#345dda", "#ffc4d2", "#6386fe"][dice(5)]);
      }
  }
  for (let x = 0; x < 320; x += 8) tower(x, 46 + dice(14), 9, 0);
  for (let x = 0; x < 320; x += 16) tower(x, 42 + dice(20), 13, 1);
  for (const [x, y] of beacons) {
    if (x === 212) continue;
    tower(x - 6, y + 3, 14, 1);
    r(x, y, 1, 4, silver);
    g(x, y + 4, 9, "#4d88ff77");
    r(x - 4, y + 1, 10, 2, "#597dde");
  }
  for (let x = 0; x < 320; x += 20) g(x, 67, 20, "#205fff99");
  for (let y = 28; y < 78; y++) {
    const w = 1 + Math.floor(((y - 28) / 14) ** 2);
    r(212 - w, y, w * 2 + 1, 1, "#1e0c38");
    for (const sign of [-1, 1]) r(211 + w * sign, y, 2, 1, y % 10 < 6 ? "#ff3868" : "#ffa197");
    if (y % 6 === 0) r(212 - w, y, 2 * w + 1, 1, "#fa5176");
  }
  r(212, 15, 1, 16, silver);
  r(211, 21, 3, 2, rose);
  for (const [y, w] of [
    [26, 5],
    [33, 10],
    [38, 9],
  ]) {
    r(212 - w, y - 2, w * 2 + 1, 5, black);
    r(212 - w, y, w * 2 + 1, 2, rose);
    r(213 - w, y, w * 2 - 2, 1, peach);
    g(212, y, 14, "#ff21484d");
  }
  for (let x = -3; x < 320; x += 14) tower(x, 62 + dice(12), 15, 2);
  function speaker(x: number, y: number) {
    r(x, y, 11, 21, black);
    r(x + 1, y + 1, 9, 19, "#32243c");
    for (const k of [5, 14]) {
      o(x + 5, y + k, 4, 4, "#161425");
      o(x + 5, y + k, 2, 2, "#554363");
      r(x + 4, y + k - 1, 1, 1, silver);
    }
  }
  function glass(x: number, y: number) {
    r(x, y - 4, 1, 5, peach);
    r(x - 1, y, 3, 1, silver);
    r(x - 3, y - 7, 7, 1, "#fff3cf");
    r(x - 2, y - 6, 5, 1, "#ff9396");
    r(x - 1, y - 5, 3, 1, rose);
  }
  function chair(x: number, y: number, w = 19) {
    o(x, y + 2, Math.floor(w / 2) + 1, 2, "#130f22a6");
    const a = x - Math.floor(w / 2);
    const end = a + w;
    r(a, y - 15, w, 15, black);
    r(a + 3, y - 18, w - 6, 17, black);
    r(a + 4, y - 19, w - 8, 1, "#8177b6");
    r(a + 5, y - 18, w - 10, 1, "#392a53");
    r(a + 3, y - 8, w - 6, 4, "#241734");
    r(a + 3, y - 8, w - 6, 1, "#51416b");
    r(a + 4, y - 7, 5, 1, silver);
    for (const edge of [a, end - 3]) {
      r(edge, y - 15, 3, 12, "#211738");
      r(edge, y - 15, 2, 8, "#493765");
      r(edge, y - 15, 3, 1, silver);
      r(edge, y - 11, 3, 1, ice);
      const dx = edge === a ? 1 : -1;
      for (let i = 0; i < 3; i++) r(edge + dx * i, y - 15 - i, 3, 1, i === 2 ? ice : "#776ba1");
    }
    if (w > 25) for (let k = a + 8; k < end - 8; k += 13) r(k, y - 17, 1, 10, "#201833");
  }
  if (!out) {
    // Round each window on the same integer grid as the furniture.
    r(0, 0, 320, 7, black);
    r(0, 80, 320, 20, black);
    r(0, 0, 27, 100, black);
    r(296, 0, 24, 100, black);
    for (const x of panes) {
      r(x + 45, 6, 11, 76, black);
      for (let i = 0; i < 10; i++) {
        const inset = 10 - Math.round(Math.sqrt(100 - (10 - i) ** 2));
        for (const y of [7 + i, 80 - i]) {
          r(x, y, inset, 1, black);
          r(x + 45 - inset, y, inset, 1, black);
          r(x + inset, y, 1, 1, "#26316b");
          r(x + 44 - inset, y, 1, 1, "#26316b");
        }
      }
      r(x + 10, 7, 25, 1, "#1a2253");
      r(x + 7, 80, 31, 1, "#4554a1");
      r(x, 17, 1, 54, "#191c46");
      r(x + 44, 17, 1, 54, "#191c46");
    }
    for (let y = 0; y < 100; y++) {
      const w = y < 58 ? 26 - Math.floor((y / 14) ** 2) : 10 + Math.floor((y - 58) / 6);
      for (let i = 0; i < w; i++) {
        const color = ["#320622", "#5e062c", "#910933", "#490422", "#250018"][Math.floor((i * 12) / w) % 5];
        r(i, y, 1, 1, color);
        r(319 - i, y, 1, 1, color);
      }
    }
    r(0, 58, 11, 2, peach);
    r(309, 58, 11, 2, peach);
    const carpet = c.createLinearGradient(0, 99, 0, 180);
    carpet.addColorStop(0, "#420320");
    carpet.addColorStop(0.48, "#910331");
    carpet.addColorStop(1, "#48021d");
    c.fillStyle = carpet;
    c.fillRect(0, 99, 320, 81);
    for (const x of [63, 151, 164, 202, 221, 275, 293]) {
      for (let j = 0; j < 8; j++)
        r(x - j * 4, 102 + j * 4, 7, 3, "#494edb" + (85 - j * 11).toString(16).padStart(2, "0"));
    }
    r(15, 58, 1, 30, silver);
    for (let i = 0; i < 9; i++)
      r(10 + Math.floor(i / 2), 58 + i, 11 - 2 * Math.floor(i / 2), 1, i ? "#b54952" : ice);
    g(15, 59, 14, "#ff9d6b69");
    o(162, 153, 98, 25, "#0b091d");
    o(162, 151, 98, 25, "#18415a");
    o(162, 151, 95, 24, "#092b40");
    o(162, 153, 73, 16, "#00142a");
    chair(91, 108, 76);
    r(4, 83, 35, 28, black);
    r(5, 84, 9, 24, "#261733");
    r(14, 82, 25, 26, "#63557f");
    r(15, 83, 24, 26, black);
    r(16, 84, 21, 21, "#7b91d6");
    for (let i = 0; i < 21; i++) {
      const top = 10 - Math.round(5 * Math.sin(i * 0.14));
      r(16 + i, 84, 1, top - 4, "#1c1a45");
      r(16 + i, 84 + top, 1, 7, "#e0e3fe");
      r(16 + i, 84 + top - 1, 1, 2, black);
      if (i % 2 === 0) r(16, 84 + i, 21, 1, "#080d341c");
    }
    o(27, 93, 4, 4, "#cd0b4e");
    o(27, 93, 2, 3, black);
    r(26, 91, 2, 1, ice);
    r(30, 97, 1, 5, "#e92450");
    g(26, 92, 17, "#c174fa44");
    r(0, 110, 51, 28, black);
    r(0, 110, 51, 1, silver);
    for (let i = 3; i < 48; i += 2)
      r(i, 115 + dice(4), 1 + dice(2), 16, ["#ab2a53", "#cca188", "#61768d", "#544877"][dice(4)]);
    r(0, 133, 51, 5, black);
    r(0, 133, 51, 1, blue);
    o(44, 108, 7, 2, silver);
    o(44, 108, 6, 1, black);
    r(43, 108, 2, 1, rose);
    for (const x of [101, 226]) chair(x, 153);
    for (const x of [132, 163, 195]) chair(x, 139);
    for (const x of [119, 206]) {
      r(x, 146, 4, 16, silver);
      r(x - 5, 161, 14, 2, black);
    }
    o(163, 146, 68, 11, black);
    o(163, 143, 68, 11, silver);
    o(163, 142, 67, 11, "#06051a");
    for (const x of [116, 155, 160, 204]) {
      r(x, 135, 3, 15, "#132c78");
      r(x + 4, 135, 1, 15, "#2852bd");
      for (let y = 137; y < 150; y += 4) r(x, y, 3, 1, "#3c61bc");
    }
    r(138, 154, 47, 1, ice);
    o(178, 149, 4, 2, "#b77b70");
    r(177, 145, 2, 6, peach);
    for (const x of [141, 193])
      for (let j = 0; j < 3; j++) {
        r(x + (j % 2), 144 - j * 2, 10, 2, j % 2 ? rose : blue);
        r(x + 2, 144 - j * 2, 8, 1, peach);
      }
    r(174, 142, 9, 2, silver);
    r(177, 134, 2, 9, peach);
    o(178, 133, 5, 5, "#ffe3aa");
    r(177, 131, 2, 3, ice);
    g(178, 134, 29, "#ffc07686");
  } else {
    r(0, 77, 320, 103, "#0c0a24");
    for (let y = 78; y < 180; y += 9)
      for (let x = 0; x < 320; x += 19) r(x, y, 18, 8, ["#161031", "#15102b", "#100f2d"][dice(3)]);
    for (const x of [12, 47, 77, 113, 141, 160, 193, 216, 245, 282, 302]) {
      const red = x % 2 === 1;
      for (let i = 0; i < 95; i++) {
        const y = 80 + i;
        if (i % 9 === 7 || dice(6) === 0) continue;
        r(x - 4 + dice(3), y, 5 + dice(4), 1, red ? "#d8095366" : "#205bed55");
        r(x - 1 + dice(3), y, 1 + dice(2), 1, red ? "#ff1f6099" : "#497dfa99");
      }
    }
    for (const y of [65, 72]) {
      r(0, y, 320, 3, black);
      r(0, y, 320, 1, silver);
    }
    for (let x = 0; x < 320; x += 16) {
      r(x, 65, 2, 14, black);
      r(x, 65, 1, 12, "#7e76ac");
      r(x, 65, 2, 1, ice);
    }
    r(0, 61, 35, 59, black);
    r(0, 62, 35, 1, silver);
    for (let i = 0; i < 25; i++)
      r(10 + i, 119 + i, 23, 1, "#ff9e69" + (195 - i * 8 + 1).toString(16).padStart(2, "0"));
    chair(115, 121, 62);
    chair(49, 164);
    chair(96, 164);
    r(38, 85, 16, 34, "#d50e36");
    r(40, 87, 12, 16, "#e7dee9");
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) r(41 + i * 4, 89 + j * 5, 2, 4, [rose, blue, "#ec995f"][j]);
    r(42, 111, 9, 3, black);
    g(46, 96, 19, "#72baff88");
    for (const x of [161, 190]) {
      r(x - 1, 98, 3, 18, silver);
      r(x - 5, 115, 11, 2, black);
    }
    for (let i = 0; i < 17; i++) r(153 + i, 94 - Math.floor(i / 3), 1, 6, i % 6 ? silver : blue);
    r(184, 93, 13, 15, "#e13052");
    r(186, 95, 3, 10, black);
    r(190, 95, 5, 3, peach);
    r(191, 100, 3, 4, blue);
    o(283, 180, 106, 40, silver);
    o(283, 180, 103, 38, "#151536");
    o(283, 180, 100, 36, "#0b399c");
    o(283, 183, 93, 35, "#041b5e");
    for (let i = 0; i < 70; i++) r(207 + dice(112), 154 + dice(26), 2 + dice(5), 1, "#206ddd");
    for (const x of [215, 238, 262, 282, 311]) {
      const color = x % 2 ? "#2bcaff" : "#ff3771";
      g(x, 163, 17, color + "77");
      for (let i = 0; i < 28; i++) r(x + dice(5) - 3, 152 + i, 2 + dice(5), 1, color + (i % 3 ? "88" : "33"));
    }
    for (const x of [292, 302]) {
      r(x, 133, 2, 21, silver);
      r(x, 132, 5, 2, peach);
      r(x + 4, 134, 1, 9, silver);
    }
  }
  const a = out ? 21 : 306,
    b = out ? 118 : 111;
  r(a - 14, b - 48, 28, 49, black);
  r(a - 12, b - 40, 24, 39, blue);
  for (let i = -11; i <= 11; i++)
    if (i !== 0) {
      r(a + i, b - 39, 1, 38, i % 8 === 0 ? silver : "#55406b");
      r(a + i, b - 20 - Math.floor(i * 0.6), 1, 4, "#c7b4d6");
    }
  r(a - 3, b - 45, 7, 1, rose);
  r(a - 2, b - 44, 5, 1, rose);
  r(a - 1, b - 43, 3, 1, rose);
  if (out) {
    r(a - 10, b - 50, 20, 1, peach);
    g(a, b, 15, "#ffad7499");
  } else {
    r(286, 78, 1, 11, peach);
    o(286, 78, 5, 2, "#24182c");
    r(281, 79, 11, 1, peach);
    g(286, 80, 12, "#ffb17766");
  }
  g(a, b - 44, 10, "#ff244977");
  const y = out ? 117 : 110;
  speaker(226, y - 21);
  speaker(289, y - 21);
  r(239, y - 15, 48, 16, black);
  r(239, y - 12, 48, 2, silver);
  for (const x of [250, 276]) {
    o(x, y - 15, 9, 3, silver);
    o(x, y - 15, 8, 2, black);
    r(x - 1, y - 16, 3, 2, rose);
  }
  for (let i = 0; i < 11; i++) r(243 + i * 4, y - 7, 2, 2, i % 3 ? blue : peach);
  const x = out ? 72 : 80,
    h = out ? 151 : 106;
  r(x - 1, h, 3, 12, silver);
  o(x, h + 11, 6, 1, black);
  o(x, h, 13, 3, silver);
  o(x, h - 1, 13, 3, black);
  glass(x - 4, h - 1);
  glass(x + 5, h - 1);
  g(x, h, 18, "#ff704447");
  r(x + 8, h - 5, 5, 2, silver);
  r(x + 9, h - 5, 3, 1, black);
  return art;
}
