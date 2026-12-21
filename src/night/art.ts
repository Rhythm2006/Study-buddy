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
const black = "#140f23",
  silver = "#a799be",
  blue = "#453c62",
  peach = "#ffdbab",
  rose = "#ee4266";
export function scenery(out: boolean) {
  const art = document.createElement("canvas");
  art.width = 320;
  art.height = 180;
  const c = art.getContext("2d")!,
    { rect: r, oval: o, glow: g } = tools(c);
  let seed = 483;
  const dice = (n: number) => {
    seed = (seed * 16807) % 2147483647;
    return Math.floor(seed * n / 2147483647);
  };
  const sky = c.createLinearGradient(0, 0, 0, 80);
  sky.addColorStop(0, "#09081c");
  sky.addColorStop(0.63, "#242453");
  sky.addColorStop(1, "#875288");
  c.fillStyle = sky;
  c.fillRect(0, 0, 320, 90);
  for (let i = 0; i < 96; i++) r(dice(320), dice(54), 1, 1, i % 3 ? "#837db9" : "#ffdfa9");
  g(63, 19, 15, "#ff659c68");
  o(63, 19, 5, 5, "#ffacc7");
  o(65, 17, 5, 5, "#191738");
  for (let j = 0; j < 3; j++) {
    for (let x = -3; x < 320;) {
      const w = 7 + dice(13),
        y = 32 + j * 14 + dice(23);
      r(x, y, w, 90 - y, ["#474784", "#292952", "#12142f"][j]);
      r(x, y, 2, 90 - y, ["#6966a0", "#414272", "#262246"][j]);
      if (!dice(3)) {
        r(x + 4, y - 4, 1, 4, black);
        r(x + 4, y - 5, 1, 1, rose);
      }
      for (let k = x + 3; k < x + w - 1; k += 3)
        for (let l = y + 2; l < 80; l += 4)
          if (dice(5) < 2) r(k, l, 2, 1, [peach, "#788ede", "#bbbeed", "#e9839c"][dice(4)]);
      x += w + 1;
    }
  }
  for (const x of [96, 216]) {
    const top = x === 96 ? 30 : 17;
    for (let y = top; y < 74; y++) {
      const w = 1 + Math.floor(((y - top) / 20) ** 2);
      for (const sign of [-1, 1]) r(x + sign * w, y, 2, 1, y % 8 < 4 ? "#da4969" : "#ffa18c");
      if (y % 6 === 0) r(x - w, y, w * 2 + 2, 1, "#bd466e");
    }
    r(x, top - 7, 1, 9, peach);
    r(x - 6, top + 12, 14, 5, black);
    r(x - 5, top + 13, 12, 2, "#f39c90");
    g(x, top + 13, 12, "#ff425951");
  }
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
    r(a, y - 18, w, 19, black);
    r(a + 2, y - 19, w - 4, 1, silver);
    r(a + 2, y - 17, w - 4, 9, "#413354");
    r(a + 3, y - 16, w - 6, 7, "#32253f");
    r(a + 2, y - 8, w - 4, 4, "#594462");
    r(a + 2, y - 8, w - 4, 1, "#926789");
    for (const i of [a, a + w - 3]) {
      r(i, y - 12, 3, 10, "#251934");
      r(i, y - 12, 3, 1, silver);
    }
  }
  if (!out) {
    // Curved window corners and piers
    r(0, 0, 320, 6, black);
    r(0, 74, 320, 20, "#392239");
    for (let x = 0; x <= 320; x += 40) {
      r(x - 2, 5, 5, 70, black);
      r(x + 3, 11, 1, 59, "#685377");
      for (let i = 0; i < 4; i++) {
        r(x - 7 + i, 6 + i, 15 - 2 * i, 1, black);
        r(x - 7 + i, 73 - i, 15 - 2 * i, 1, black);
      }
    }
    r(0, 74, 320, 2, "#946078");
    r(0, 78, 320, 3, black);
    r(0, 88, 320, 4, "#24162a");
    for (const x of [0, 291]) {
      r(x, 0, 29, 91, "#571b38");
      for (let i = 0; i < 29; i += 6) r(x + i, 0, 3, 88, "#83284b");
      r(x, 53, 29, 3, "#d08761");
    }
    r(0, 92, 320, 88, "#81233f");
    for (let y = 94; y < 180; y += 4) for (let x = y % 8; x < 320; x += 8) r(x, y, 2, 1, "#932b48");
    r(0, 92, 320, 4, "#591933");
    r(3, 174, 314, 1, "#d46264");
    o(162, 147, 90, 26, "#32172f");
    o(162, 146, 90, 25, "#194153");
    o(162, 146, 85, 23, "#647688");
    o(162, 146, 84, 22, "#244757");
    chair(91, 108, 76);
    r(12, 77, 30, 33, black);
    r(14, 79, 26, 27, "#594258");
    r(16, 81, 22, 23, "#181630");
    for (let i = -9; i <= 9; i++) {
      const dy = Math.round((81 - i * i) / 20);
      r(27 + i, 93 - dy, 1, 2 * dy + 1, "#e8dce4");
    }
    o(27, 93, 4, 4, "#d4345d");
    o(27, 93, 2, 3, black);
    r(26, 91, 2, 1, "#ffffff");
    g(26, 92, 17, "#c174fa44");
    r(0, 110, 51, 28, black);
    r(1, 110, 49, 2, "#a36161");
    for (let i = 3; i < 48; i += 3)
      r(i, 115 + dice(4), 2, 16, ["#b65063", "#cc9464", "#61768d", "#796085"][dice(4)]);
    r(0, 133, 51, 3, "#744159");
    for (const x of [101, 226]) chair(x, 153);
    for (const x of [132, 163, 195]) chair(x, 139);
    for (const x of [119, 206]) {
      r(x, 146, 4, 16, silver);
      r(x - 5, 161, 14, 2, black);
    }
    o(163, 145, 61, 11, black);
    o(163, 142, 61, 11, silver);
    o(163, 141, 60, 11, "#191832");
    o(163, 141, 56, 9, "#26213c");
    for (const x of [122, 163, 201]) r(x, 134, 2, 14, "#453856");
    for (const x of [141, 193])
      for (let j = 0; j < 3; j++) {
        r(x + (j % 2), 144 - j * 2, 10, 2, j % 2 ? rose : blue);
        r(x + 2, 144 - j * 2, 8, 1, peach);
      }
    r(174, 142, 9, 2, silver);
    r(177, 134, 2, 9, peach);
    o(178, 133, 4, 4, "#fff0bd");
    g(178, 134, 29, "#ffc07686");
  } else {
    r(0, 77, 320, 103, "#252140");
    for (let y = 78; y < 180; y += 13) {
      r(0, y, 320, 1, "#14162e");
      for (let x = 0; x < 320; x += 26) r(x, y, 1, 13, "#17152d");
    }
    for (let i = 0; i < 390; i++)
      r(dice(320), 79 + dice(100), dice(7) + 1, 1, i % 2 ? "#7162b33d" : "#ed517333");
    r(0, 64, 320, 2, silver);
    r(0, 66, 320, 2, black);
    r(0, 72, 320, 1, blue);
    for (let x = 0; x < 320; x += 16) r(x, 67, 2, 12, black);
    chair(115, 121, 62);
    chair(49, 164);
    chair(96, 164);
    r(38, 85, 16, 34, "#ac2545");
    r(40, 87, 12, 16, "#e7dee9");
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) r(41 + i * 4, 89 + j * 5, 2, 4, [rose, blue, "#ec995f"][j]);
    r(42, 111, 9, 3, black);
    g(46, 96, 19, "#ffa08d55");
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
    o(283, 180, 100, 36, "#244f80");
    o(283, 183, 93, 35, "#203965");
    for (let i = 0; i < 70; i++) r(207 + dice(112), 154 + dice(26), 2 + dice(5), 1, "#3772aa");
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
  for (let i = -11; i < 12; i++) r(a + i, b - 39, 1, 38, i === 0 ? black : i % 8 === 0 ? silver : "#766581");
  r(a - 3, b - 45, 7, 3, rose);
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
  return art;
}
