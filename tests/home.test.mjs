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
