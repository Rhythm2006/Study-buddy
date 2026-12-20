import { test } from "node:test";
import assert from "node:assert/strict";
import { Games } from "../party/games.ts";

test("chess enforces turns, seats, legality, checkmate and replay", () => {
  const g = new Games();
  const join = (id) => g.play(id, { t: "play", action: "join" }, 0);
  const move = (id, move) => g.play(id, { t: "play", action: "move", position: g.board.fen(), move }, 0);
  assert.ok(join("a"));
  assert.equal(move("a", "a2a4"), false);
  assert.ok(join("b"));
  assert.equal(join("c"), false);
  assert.equal(move("b", "e2e4"), false);
  assert.equal(move("a", "f2f5"), false);
  for (const [id, m] of [
    ["a", "f2f3"],
    ["b", "e7e5"],
    ["a", "g2g4"],
    ["b", "d8h4"],
  ])
    assert.ok(move(id, m));
  assert.match(g.result, /Black wins by checkmate/);
  assert.ok(join("c"));
  assert.ok(join("b"));
  assert.equal(g.board.history().length, 0);
  assert.ok(g.leave("b"));
  assert.match(g.result, /White wins/);
});

test("trivia hides answers, rejects duplicate and stale votes and scores five rounds", () => {
  const g = new Games();
  const quiz = { t: "play", action: "quiz" };
  assert.ok(g.play("a", quiz, 0));
  assert.equal(g.play("b", quiz, 1), false);
  for (let i = 0; i < 5; i++) {
    const q = g.view(0).quiz;
    assert.equal(q.correct, -1);
    const correct = q.choices.indexOf(g.deck[i][1]);
    const vote = { t: "play", action: "answer", choice: correct, round: q.until };
    assert.ok(g.play("b", vote, q.until - 1));
    assert.equal(g.play("b", vote, q.until - 1), false);
    assert.equal(g.play("a", vote, q.until), false);
    g.tick(q.until);
    assert.equal(g.view(0).quiz.correct, correct);
    g.tick(g.until);
    assert.equal(g.play("a", vote, q.until + 5000), false);
  }
  assert.equal(g.phase, "finished");
  assert.equal(g.scores.get("b"), 5);
  assert.ok(g.play("b", quiz, 150000));
  assert.equal(g.scores.get("b"), 0);
});

import { Activities } from "../party/games.ts";
import { activityAt } from "../shared/layout.ts";

test("two independent boards with four seats enforce proximity and one seat per account", () => {
  const a = new Activities();
  const account = (id) => (id === "clone" ? "a" : id);
  const join = (id, table, near = table) =>
    a.play(id, { t: "play", action: "join", table }, 0, near, account);
  assert.equal(join("x", 0, activityAt(false, 160, 162)), false);
  assert.equal(activityAt(false, 74, 117), null);
  assert.equal(activityAt(false, 250, 117), null);
  assert.ok(join("a", 0, activityAt(false, 64, 164)));
  assert.equal(join("clone", 1), false);
  assert.ok(join("b", 0));
  assert.equal(join("e", 0), false);
  assert.ok(join("c", 1, activityAt(false, 262, 87)));
  assert.ok(join("d", 1));
  assert.equal(join("e", 1), false);
  const position = a.view(0).tables[0].position;
  const msg = { t: "play", action: "move", table: 0, position, move: "e2e4" };
  assert.equal(a.play("a", msg, 0, 1, account), false);
  assert.ok(a.play("a", msg, 0, 0, account));
  assert.equal(a.view(1).tables[1].position, position);
  assert.ok(a.leave("a"));
  assert.deepEqual(a.view(1).tables[1].sides, ["c", "d"]);
});

test("one hosted trivia game accepts a crowd and supports automatic and custom questions", () => {
  const a = new Activities();
  const place = activityAt(true, 108, 174);
  const play = (id, action, data = {}, near = place) =>
    a.play(id, { t: "play", action, ...data }, 0, near, (x) => x);
  assert.equal(play("a", "quiz", {}, activityAt(true, 480, 252)), false);
  assert.equal(play("a", "quiz", { topics: [], custom: [["Q", "a", "a", "c", "d"]] }), false);
  const custom = [["What is 1+1?", "2", "3", "4", "5"]];
  assert.ok(play("a", "quiz", { topics: ["Geography", "Maths"], custom }));
  assert.equal(a.view(0).quiz.total, 6);
  assert.ok(a.trivia.deck.some((row) => row[0] === custom[0][0]));
  assert.ok(a.trivia.deck.some((row) => row[0].includes("×") || row[0].includes("prime")));
  assert.equal(play("b", "quiz"), false);
  for (let i = 0; i < 32; i++) assert.ok(play("friend" + i, "participate"));
  assert.equal(a.view(0).quiz.scores.length, 33);
  assert.equal(play("b", "stop"), false);
  assert.ok(play("a", "stop"));
  assert.ok(play("b", "quiz", { topics: [], custom }));
  assert.equal(a.view(0).quiz.total, 1);
});
