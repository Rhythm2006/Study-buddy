import test from "node:test";
import assert from "node:assert/strict";
import { climate, newHome } from "../shared/home.ts";
import { petChoice } from "../shared/pets.ts";

test("room clock uses the same offset for all visitors", () => {
  assert.equal(climate(Date.UTC(2026, 0, 1, 21), -330).hour, 2.5);
  assert.equal(climate(Date.UTC(2026, 0, 1, 21), -330).night, true);
  assert.equal(climate(Date.UTC(2026, 0, 1, 21), 480).night, false);
});
test("weather and rare events rotate and respect conditions", () => {
  const events = new Set(),
    skies = new Set();
  for (let i = 0; i < 144 * 14; i++) {
    const now = Date.UTC(2026, 0, 1) + i * 600000;
    const { night, event, weather } = climate(now, 0);
    events.add(event);
    skies.add(weather);
    if (event === "star" || event === "aurora") assert.ok(night);
    if (event === "kitten") assert.ok(["drizzle", "storm"].includes(weather));
    assert.equal(climate(now + 19000, 0).event, "");
  }
  assert.equal(skies.size, 6);
  assert.equal(events.size, 7);
});
test("new rooms start independently and invalid pets are ignored", () => {
  const a = newHome();
  a.minutes = 20;
  assert.equal(newHome().minutes, 0);
  assert.equal(petChoice("unknown"), "none");
});

import { GROVE_BOUNDS, GROVE_SEATS, SEATS } from "../shared/layout.ts";
test("the grove preserves every seat and gives each player a reachable path", () => {
  assert.equal(GROVE_SEATS.length, SEATS.length + 6);
  assert.equal(new Set(GROVE_SEATS.map(s => s.x)).size, GROVE_SEATS.length);
  for (const { x, y, stand } of GROVE_SEATS) {
    assert.ok(stand.x >= GROVE_BOUNDS.minX && stand.x <= GROVE_BOUNDS.maxX);
    assert.ok(stand.y >= GROVE_BOUNDS.minY && stand.y <= GROVE_BOUNDS.maxY);
    assert.ok(Math.hypot(stand.x - x, stand.y - y) < 27);
  }
});

import { groveBlocked, PONDS } from "../shared/layout.ts";
test("both docks connect to the main path and keep walkers out of the ponds", () => {
  for (const x of PONDS) {
    assert.ok(groveBlocked(x, 276));
    assert.ok(groveBlocked(x + 60, 245));
    assert.equal(groveBlocked(x, 350), false);
  }
  for (const { stand } of GROVE_SEATS) {
    for (let y = Math.min(174, stand.y); y <= Math.max(174, stand.y); y++)
      assert.equal(groveBlocked(stand.x, y), false);
  }
});

test("the original bench and grass seats stay connected to the waterfall trail", () => {
  assert.deepEqual(GROVE_SEATS.slice(0, 8).map(s => [s.x, s.y]), [
    [109, 169], [129, 169], [149, 169], [184, 174],
    [211, 174], [238, 174], [265, 174], [292, 174],
  ]);
  for (let x = 77; x <= 800; x++) assert.equal(groveBlocked(x, 174), false);
  assert.equal(groveBlocked(640, 276), true);
  assert.equal(groveBlocked(640, 320), false);
});
