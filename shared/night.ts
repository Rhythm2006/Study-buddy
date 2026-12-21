import type { Dir, Seat } from "./layout";

// All coordinates use the same 320 × 180 stage as the cottage.
function seat(x: number, y: number, sx: number, sy: number, dir: Dir = "down"): Seat {
  return { x, y, dir, stand: { x: sx, y: sy } };
}
export const lounge = [
  seat(101, 157, 73, 145, "right"),
  seat(132, 145, 132, 114),
  seat(163, 145, 163, 114),
  seat(195, 145, 195, 114),
  seat(226, 157, 255, 145, "left"),
  seat(65, 108, 62, 119),
  seat(97, 108, 99, 119),
  seat(116, 108, 117, 119),
];
export const terrace = [
  ...[96, 115, 134].map((x) => seat(x, 121, x, 127)),
  seat(49, 164, 50, 137, "right"),
  seat(96, 164, 96, 137, "left"),
  seat(210, 163, 210, 138),
  ...[232, 254, 276].map((x) => seat(x, 160, x, 135)),
];
export const byPool = (index: number | null) => index !== null && index >= 5;
export const tapeSeat = (index: number | null) => index !== null && (index < 3 || byPool(index));
export const nearDeck = (x: number, y: number, roof: boolean) =>
  Math.hypot(x - 265, y - (roof ? 117 : 111)) < 36 || (!roof && Math.hypot(x - 43, y - 126) < 35);
export const nearPhone = (x: number, y: number) => Math.hypot(x - 190, y - 116) < 27;
export const arrival = (roof: boolean) => (roof ? { x: 22, y: 130 } : { x: 297, y: 123 });
export function nearLift(x: number, y: number, roof: boolean) {
  const door = arrival(roof);
  return Math.hypot(x - door.x, y - door.y) <= 23 || (roof ? x < 36 && y <= 130 : x > 292 && y <= 124);
}
export function nightBlocked(x: number, y: number, roof: boolean) {
  if (x < 10 || x > 310 || y > 174 || y < (roof ? 78 : 92)) return true;
  if (roof)
    return (
      (x < 55 && y < 123) ||
      (x > 81 && x < 148 && y >= 103 && y <= 121) ||
      (x > 152 && x < 171 && y > 103 && y < 119) ||
      (x > 181 && x < 199 && y > 102 && y < 119) ||
      (x > 223 && x < 309 && y > 95 && y < 120) ||
      (x > 31 && x < 113 && y > 143 && y < 168) ||
      (x > 179 && y >= 144 + Math.max(0, 234 - x) ** 2 / 125)
    );
  return (
    (x < 55 && y < 145) ||
    (x < 132 && y < 111) ||
    (x > 64 && x < 96 && y < 122) ||
    (x > 218 && y < 114) ||
    (x > 80 && x < 248 && y > 132 && y < 163) ||
    (x > 118 && x < 210 && y > 123 && y <= 132)
  );
}

// A single byte per action. The authoritative room toggles one pad at a time.
export const instruments = ["Kick", "Clap", "Hat"];
export const steps = 16;
export function togglePad(pattern: number[], pad: number) {
  if (!Number.isInteger(pad) || pad < 0 || pad >= steps * instruments.length) return false;
  pattern[Math.floor(pad / steps)] ^= 1 << (pad % steps);
  return true;
}
