import type { GamePanel } from "./games";
import { lightMotion, reducedMotion } from "./motion";
import { grove, blossoms } from "./art/grove";
import type Phaser from "phaser";
import { climate, newHome, type Delivery } from "../../shared/home";
import { CHESS_TABLES, ROOM_GATE, GROVE_SEATS, SEATS } from "../../shared/layout";
import type { Snapshot } from "../../shared/protocol";
import { Corner } from "./corner";
import { easel, backdrop, brushes, layer, steam } from "./art/hearth";
import type { Companion } from "./art/pets";
import type { Net } from "./net";
import type { Ambience } from "./audio";

export class Life {
  activities?: GamePanel;
  corner: Corner;
  back: Phaser.Textures.CanvasTexture;
  front: Phaser.Textures.CanvasTexture;
  effects: { gift: Delivery; at: number }[] = [];
  private wasOutside = false;
  private lastX = -1;
  private lastY = -1;
  private nextFrame = 0;
  event = "";
  wave = () => {};
  net: Net;
  constructor(scene: Phaser.Scene, room: string, net: Net, audio: Ambience, toast: (s: string) => void) {
    this.net = net;
    this.back = layer(scene, "seasons", 18);
    this.front = layer(scene, "gifts", 820);
    this.corner = new Corner(scene, room, net, audio, toast);
    net.onDelivery = (d) => {
      if (d.kind === "note" || d.kind === "postcard") this.corner.receive(d);
      else {
        this.effects.push({ gift: d, at: Date.now() });
        if (d.to === this.corner.snapshot?.you && d.from !== d.to)
          toast(
            d.by +
              {
                pet: " petted your companion",
                blanket: " shared a blanket",
                drink: " sent a warm drink",
                firefly: " sent a firefly",
              }[d.kind],
          );
      }
    };
  }
  sync(s: Snapshot) {
    const prev = this.corner.snapshot;
    this.corner.snapshot = s;
    this.corner.refresh();
    if (s.timer.mode === "break") this.corner.reveal();
    if (prev && prev.you === s.you) {
      const known = new Set(prev.players.map((p) => p.id));
      if (s.players.some((p) => !known.has(p.id))) this.wave();
    }
  }
  draw(now: number, companions: Map<string, Companion>, ox: number, oy: number) {
    const s = this.corner.snapshot,
      t = now / 1000;
    const home = s?.home ?? newHome();
    const outside = home.theme === "sakura";
    // The server clock can jump on packet arrival. Pace textures locally,
    // always redrawing immediately when the camera or area changes.
    const frame = performance.now();
    if (frame < this.nextFrame && outside === this.wasOutside && ox === this.lastX && oy === this.lastY)
      return;
    const interval = outside ? (lightMotion() ? 50 : 1000 / 30) : 65;
    this.nextFrame = frame + interval - 2;
    this.lastX = ox;
    this.lastY = oy;
    this.wasOutside = outside;
    if (outside) grove(this.back.context, now, ox, oy, s?.players ?? []);
    else {
      backdrop(this.back.context, now, home);
      easel(this.back.context, Object.values(s?.goals ?? {}));
    }
    const me = s?.players.find((p) => p.id === s.you);
    if (me && !ox) gate(this.back.context, outside, me.x, me.y, t);
    if (!ox) drawActivities(this.back.context, outside, this.activities);
    this.back.refresh();
    const c = this.front.context;
    c.clearRect(0, 0, 320, 180);
    const { box, glow, heart, line } = brushes(c);
    const { event, phase, night } = climate(now, home.offset ?? 0);
    if (outside) blossoms(c, frame);
    if (!outside && night) box(0, 0, 320, 180, "#21134522");
    if (!outside && event === "plane") {
      const x = phase * 21 - 15,
        y = 72 + Math.sin(t) * 4;
      for (let j = 0; j < 5; j++) box(x, y + j, 10 - j * 2, 1, j < 2 ? "#fff4d7" : "#d8ad90");
      if (this.event !== event) this.corner.toast("A paper plane says “One small step counts.”");
    }
    this.event = event;
    c.save();
    c.translate(-ox, -oy);
    const chair = (outside ? GROVE_SEATS : SEATS)[this.corner.seat];
    if (chair && !s?.seats[this.corner.seat]) glow(chair.x, chair.y, 12, "#ffe89280");
    if (s) {
      for (const p of s.players) {
        if (!outside && p.seat !== null) {
          steam(c, p.seat, t, p.mug);
          if (p.reading) {
            // Orient each spread toward its reader and leave the candle clear.
            c.save();
            if (p.seat >= 6) {
              c.translate(p.seat === 6 ? 119 : 201, 119);
              c.rotate(p.seat === 6 ? Math.PI / 2 : -Math.PI / 2);
              c.scale(.74, .78);
            } else {
              c.translate(p.x, p.seat < 3 ? 109 : 127);
              if (p.seat < 3) c.rotate(Math.PI);
              c.scale(.9, .75);
            }
            const x = 0, y = 0;
            box(x - 9, y - 3, 19, 10, "#4b2933");
            box(x - 8, y - 3, 17, 9, "#a24b3a");
            for (const dx of [-7, 1]) {
              box(x + dx, y - 3, 7, 8, "#d5a779");
              box(x + dx, y - 4, 7, 8, "#ffe9b9");
              for (const row of [-2, 0, 2]) box(x + dx + 1, y + row, 5, 1, "#bd906b");
            }
            box(x, y - 3, 1, 8, "#aa7151");
            box(x + 2, y + 3, 1, 4, "#ba3d44");
            const turn = ((frame + p.seat * 953) % 8500) / 900;
            if (!reducedMotion() && turn < 1) {
              const angle = turn * Math.PI;
              const edge = Math.round(7 * Math.cos(angle));
              const lift = Math.round(4 * Math.sin(angle));
              for (let i = 0; i <= Math.abs(edge); i++) {
                const rise = Math.round(lift * i / Math.max(1, Math.abs(edge)));
                box(x + Math.sign(edge) * i, y - 4 - rise, 1, 8, edge > 0 ? "#fff7da" : "#ead0a4");
              }
            }
            c.restore();
          }
          glow(p.x, p.y - 7, 14, "#ffca6622");
        }
        const pal = companions.get(p.id);
        if (!pal || p.pet === "none") continue;
        const x = pal.x,
          y = pal.y;
        const friend = outside
          ? undefined
          : s.players.find((q) => q !== p && q.pet !== "none" && Math.hypot(q.x - p.x, q.y - p.y) < 40);
        pal.outside = outside;
        pal.buddy = friend;
        pal.moving = p.moving;
        pal.side = friend && p.id < friend.id ? -1 : 1;
        pal.time = t;
        if (pal.sleeping) {
          c.fillStyle = "#ffe5bd";
          c.font = "bold 6px monospace";
          c.fillText("zZ", x + 3, y - 9 - Math.round(t % 3));
          if (friend && t % 6 < 2) heart(x - 4, y - 15);
        }
        if (p.pet === "panda" && t % 13 < 4) {
          line(x - 4, y - 3, x + 6, y - 9, "#b1db73");
          box(x + 3, y - 10, 3, 2, "#8dba59");
        }
        if (p.pet === "pup" && !pal.sleeping)
          line(x - 4, y - 3, x - 8, y - 5 + 2 * Math.sin(t * 15), "#dba271");
        if (p.petName && pal.hover) {
          c.font = "bold 7px sans-serif";
          c.fillStyle = "#ffebc8";
          c.fillText(p.petName, Math.max(1, Math.min(262, x - 10)), y - 17, 55);
        }
      }
      this.effects = this.effects.filter(({ gift, at }) => {
        const age = (Date.now() - at) / 1000;
        const a = s.players.find((p) => p.id === gift.from),
          b = s.players.find((p) => p.id === gift.to);
        if (!a || !b) return false;
        if (gift.kind === "firefly") {
          const k = Math.min(1, age / 2),
            x = a.x + (b.x - a.x) * k,
            y = a.y + (b.y - a.y) * k - 16 - 24 * Math.sin(k * Math.PI);
          glow(x, y, 9, "#ffed5799");
          box(x, y, 2, 2, "#fff397");
          return age < 3;
        }
        if (gift.kind === "pet") {
          const pet = companions.get(b.id);
          if (pet) heart(pet.x - 2, pet.y - 13 - age * 5);
          return age < 2;
        }
        if (gift.kind === "drink") {
          box(b.x - 10, b.y - 10, 5, 5, "#ffb082");
          box(b.x - 9, b.y - 11, 3, 1, "#ffeac6");
          heart(b.x - 10, b.y - 18);
          return age < 12;
        }
        for (const p of [a, b]) {
          box(p.x - 6, p.y - 9, 12, 8, "#b55463");
          for (let i = 0; i < 4; i++) box(p.x - 6 + i * 3, p.y - 9, 1, 8, "#f2b996");
          box(p.x - 6, p.y - 6, 12, 1, "#ffcea9");
        }
        return age < 24;
      });
    }
    c.restore();
    this.front.refresh();
  }
}

// A miniature lantern gate. The two panels slide apart as a walker approaches.
function gate(c: CanvasRenderingContext2D, outside: boolean, x: number, y: number, t: number) {
  const { box, glow } = brushes(c);
  const gx = outside ? 307 : ROOM_GATE.x,
    gy = outside ? 174 : ROOM_GATE.y;
  const open = Math.max(0, Math.min(1, (30 - Math.hypot(x - gx, y - gy)) / 17));
  c.save();
  c.translate(gx, gy);
  if (!outside) c.scale(0.875, 1);
  glow(0, -12, 25, "#ff999939");
  box(-9, -24, 18, 24, "#15343c");
  box(-8, -22, 16, 20, outside ? "#794236" : "#387d70");
  box(-8, -9, 16, 8, outside ? "#d79354" : "#52a48a");
  for (let i = 0; i < 24; i++) {
    const px = ((i * 7) % 16) - 8,
      py = ((i * 11) % 9) - 22;
    box(px, py, 2, 2, i % 3 ? "#e36491" : "#ffbec5");
  }
  for (const sign of [-1, 1]) {
    const start = sign === 1 ? 0 : -8;
    c.save();
    c.beginPath();
    c.rect(start, -22, 8, 22);
    c.clip();
    c.translate(start + sign * open * 8, 0);
    box(0, -22, 8, 22, "#692e3fc9");
    for (let i = 0; i < 3; i++) box(1, -20 + i * 6, 6, 5, "#ffca8977");
    box(3, -22, 1, 22, "#552432");
    box(sign === 1 ? 1 : 6, -10, 1, 2, "#ffe79a");
    c.restore();
    box(sign * 10 - 1, -29, 3, 30, "#401e31");
    box(sign * 10, -27, 1, 26, "#c54944");
    box(sign * 10 - 2, -3, 5, 4, "#372236");
    box(sign * 12 - 2, -21, 4, 6, "#ec6744");
    box(sign * 12 - 1, -20, 2, 4, "#fff4b1");
    glow(sign * 12, -18, 9, "#ffad4c99");
  }
  box(-13, -25, 26, 2, "#c75846");
  box(-15, -29, 30, 3, "#572431");
  box(-16, -30, 32, 2, "#2d1c30");
  box(-13, -28, 26, 1, "#ffac67");
  box(-2, -27, 5, 6, "#783a34");
  box(0, -26, 1, 4, "#ffda92");
  box(-1, -25, 3, 1, "#ffda92");
  glow(0, -24, 6 + Math.sin(t), "#ffc25866");
  c.restore();
}

function drawActivities(c: CanvasRenderingContext2D, outside: boolean, panel?: GamePanel) {
  const { box, glow } = brushes(c);
  if (outside) {
    const lit = panel?.live();
    glow(72, 142, 14, lit ? "#ffaf5bb0" : "#ffabd666");
    box(71, 142, 2, 31, "#472030");
    box(64, 133, 16, 16, "#522436");
    box(65, 134, 14, 14, lit ? "#ffc785" : "#ffcccf");
    c.fillStyle = "#702740";
    c.font = "bold 12px monospace";
    c.fillText("?", 68, 145);
    return;
  }
  const occupied = panel?.occupancy();
  CHESS_TABLES.forEach(({ x, y }, i) => {
    box(x - 15, y + 4, 30, 5, "#33192488");
    for (const sign of [-1, 1]) {
      box(x + sign * 10 - 2, y, 4, 8, "#402032");
      const sx = x + sign * 18;
      box(sx - 4, y - 6, 9, 12, "#40202b");
      box(sx - 3, y - 5, 7, 8, "#a45844");
      box(sx - 3, y - 4, 7, 5, (occupied?.[i] ?? 0) > (sign === -1 ? 0 : 1) ? "#7dd8be" : "#df9b65");
    }
    box(x - 14, y - 17, 28, 21, "#421e29");
    box(x - 13, y - 16, 26, 18, "#aa6442");
    for (let r = 0; r < 8; r++)
      for (let col = 0; col < 8; col++) {
        box(x - 12 + col * 3, y - 15 + r * 2, 3, 2, (r + col) % 2 ? "#61303a" : "#f4cb8f");
      }
    for (const [dx, dy, shade] of [
      [-9, -13, 0],
      [5, -12, 0],
      [-4, -9, 0],
      [9, -6, 1],
      [2, -4, 1],
      [-7, -3, 1],
    ]) {
      const ink = shade ? "#ffefd0" : "#211723";
      box(x + dx - 2, y + dy, 4, 1, ink);
      box(x + dx - 1, y + dy - 4, 2, 4, ink);
      box(x + dx - 2, y + dy - 4, 4, 1, ink);
    }
  });
}
