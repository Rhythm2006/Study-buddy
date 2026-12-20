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
