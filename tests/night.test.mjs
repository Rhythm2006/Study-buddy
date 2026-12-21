import test from "node:test";
import assert from "node:assert/strict";
import {
  arrival,
  lounge,
  terrace,
  nightBlocked,
  tapeSeat,
  nearDeck,
  nearPhone,
  togglePad,
  instruments,
} from "../shared/night.ts";

for (const roof of [false, true]) {
  test(`SIDE B ${roof ? "rooftop" : "lounge"} seats and activities have reachable exits`, () => {
    const seats = roof ? terrace : lounge;
    const seen = new Set(),
      queue = [arrival(roof)];
    while (queue.length) {
      const { x, y } = queue.pop();
      if (nightBlocked(x, y, roof) || seen.has(y * 320 + x)) continue;
      seen.add(y * 320 + x);
      queue.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
    }
    assert.equal(new Set(seats.map((p) => p.y * 320 + p.x)).size, seats.length);
    for (const { x, y, stand } of seats) {
      assert.ok(seen.has(stand.y * 320 + stand.x), "stand at " + JSON.stringify(stand));
      assert.ok(Math.hypot(x - stand.x, y - stand.y) < 40);
    }
    assert.ok(seen.has(125 * 320 + 265) && nearDeck(265, 125, roof));
    if (roof) assert.ok(seen.has(124 * 320 + 190) && nearPhone(190, 124));
    assert.ok(nightBlocked(roof ? 236 : 156, roof ? 165 : 145, roof));
  });
}

test("Tape Share covers the sofa and pool, excluding the cocktail chairs", () => {
  assert.deepEqual(
    terrace.map((_, index) => tapeSeat(index)),
    [true, true, true, false, false, true, true, true, true],
  );
  assert.equal(tapeSeat(null), false);
});
test("Beat Lab applies individual pad edits without replacing another player's row", () => {
  const rows = instruments.map(() => 0);
  for (const i of [0, 15, 16, 47, 0]) assert.ok(togglePad(rows, i));
  for (const i of [48, -1, 1.5, "3", null]) assert.equal(togglePad(rows, i), false);
  assert.deepEqual(rows, [32768, 1, 32768]);
});

import { nearLift } from "../shared/night.ts";
test("E reaches either lift from the doorway and leaves seating controls free", () => {
  for (const roof of [false, true]) {
    const { x, y } = arrival(roof);
    assert.ok(nearLift(x, y, roof));
    for (const { stand } of roof ? terrace : lounge) {
      assert.ok(!nearLift(stand.x, stand.y, roof));
    }
  }
});
