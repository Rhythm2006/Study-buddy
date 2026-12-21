import type { Seat } from "./layout";
const row = (xs: number[], y: number, up = false): Seat[] =>
  xs.map((x) => ({ x, y, dir: up ? "up" : "down", stand: { x, y: up ? y + 10 : y - 6 } }));
export const lounge = [...row([90, 125, 160, 195], 124), ...row([90, 125, 160, 195], 156, true)];
export const terrace = [...row([136, 155, 174], 96), ...row([61, 87, 212, 238], 138)];
export function nightBlocked(x: number, y: number, roof: boolean) {
  return !roof && x > 58 && x < 227 && y > 125 && y < 153;
}
