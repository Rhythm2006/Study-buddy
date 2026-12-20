export type Dir = "down" | "left" | "right" | "up";

export interface Seat {
  /** feet position of the avatar when seated */
  x: number;
  y: number;
  dir: Dir;
  /** where the avatar steps when standing up */
  stand: { x: number; y: number };
}

export const ROOM_W = 320;
export const ROOM_H = 180;

export const WALK_BOUNDS = { minX: 10, maxX: 310, minY: 70, maxY: 174 };

/** things you cannot walk through (x, y, w, h in room pixels) */
export const BLOCKERS = [
  { x: 114, y: 102, w: 92, h: 38 }, // table
  { x: 18, y: 110, w: 32, h: 30 }, // plant
  { x: 284, y: 118, w: 22, h: 28 }, // lamp
];

export const SEATS: Seat[] = [
  { x: 130, y: 102, dir: "down", stand: { x: 130, y: 88 } },
  { x: 160, y: 102, dir: "down", stand: { x: 160, y: 88 } },
  { x: 190, y: 102, dir: "down", stand: { x: 190, y: 88 } },
  { x: 130, y: 148, dir: "up", stand: { x: 130, y: 162 } },
  { x: 160, y: 148, dir: "up", stand: { x: 160, y: 162 } },
  { x: 190, y: 148, dir: "up", stand: { x: 190, y: 162 } },
  { x: 98, y: 124, dir: "right", stand: { x: 84, y: 124 } },
  { x: 222, y: 124, dir: "left", stand: { x: 236, y: 124 } },
];

/** The bookshelf on the top wall (drawn by room.ts at 242..312 x 4..58). */
export const BOOKSHELF = {
  x: 242,
  y: 4,
  w: 70,
  h: 54,
  /** stand anywhere in this box, under the shelf, to browse it */
  zone: { x1: 234, x2: 314, y1: 68, y2: 96 },
};

export const FOCUS_MS = 25 * 60_000;
export const BREAK_MS = 5 * 60_000;

export const EMOTES = ["👋", "☕", "💛", "✨"] as const;
export type Emote = (typeof EMOTES)[number];

export const PONDS = [160, 480];
export const GROVE_BOUNDS = { minX: 29, maxX: 611, minY: 110, maxY: 374 };
export function groveBlocked(x: number, y: number) {
  return PONDS.some(cx => {
    if (Math.abs(x - cx) <= 46 && y <= 252) return false;
    return ((x - cx) / 107) ** 2 + ((y - 276) / 67) ** 2 < 1;
  });
}

// Preserve indoor seat IDs when the room switches themes.
export const GROVE_SEATS: Seat[] = [306, 334, ...PONDS.flatMap(x => [x - 31, x, x + 31])].map((x, i) => ({
  x, y: i < 2 ? 136 : 260, dir: "down",
  stand: { x, y: i < 2 ? 150 : 242 },
}));
