import { nightBlocked } from "../../shared/night";

type Point = { x: number; y: number };
// Search only on taps. Compress straight segments to avoid a pause at each cell.
export function route(from: Point, to: Point, roof: boolean) {
  const start = Math.round(from.y / 2) * 160 + Math.round(from.x / 2);
  const parent = new Int16Array(160 * 90);
  const queue = [start];
  parent[start] = -1;
  let end = start,
    best = Infinity;
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i],
      x = (cell % 160) * 2,
      y = Math.floor(cell / 160) * 2;
    const d = (x - to.x) ** 2 + (y - to.y) ** 2;
    if (d < best) {
      best = d;
      end = cell;
      if (d < 2) break;
    }
    for (const delta of [-160, 160, -1, 1]) {
      const next = cell + delta;
      if (!parent[next] && !nightBlocked((next % 160) * 2, Math.floor(next / 160) * 2, roof)) {
        parent[next] = cell;
        queue.push(next);
      }
    }
  }
  const path: Point[] = [];
  let dir = 0;
  while (end !== start) {
    const delta = end - parent[end];
    if (delta !== dir) path.push({ x: (end % 160) * 2, y: Math.floor(end / 160) * 2 });
    dir = delta;
    end = parent[end];
  }
  return path;
}
