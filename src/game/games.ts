import { Chess, type Square } from "chess.js";
import type { GameView, Play } from "../../party/games";
import type { Snapshot } from "../../shared/protocol";
import type { Net } from "./net";

const icons = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
const pieceNames = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = "", cls = "") {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  parent.append(el);
  return el;
}

export class GamePanel {
  dialog = add(document.body, "dialog", "", "game-panel");
  private open = document.getElementById("games")!;
  private state?: GameView;
  private room?: Snapshot;
  private tab = "Trivia";
  private source?: Square;
  private promotion = "";
  private answer = -1;
  private offset = 0;
  private clock?: number;

  constructor(private net: Net) {
    this.dialog.setAttribute("aria-label", "Room games");
    this.open.onclick = () => {
      if (this.state?.chess.sides.length === 1) this.tab = "Chess";
      else if (this.state?.quiz.until) this.tab = "Trivia";
      this.dialog.showModal();
      this.draw();
      this.clock = window.setInterval(() => this.countdown(), 250);
    };
    this.dialog.onclose = () => clearInterval(this.clock);
    this.dialog.onkeydown = (e) => e.stopPropagation();
    net.onGames = (s) => {
      if (s.quiz.until !== this.state?.quiz.until && s.quiz.phase === "question") this.answer = -1;
      if (s.chess.position !== this.state?.chess.position) {
        this.source = undefined;
        this.promotion = "";
      }
      this.state = s;
      this.offset = s.now - Date.now();
      this.open.textContent =
        s.chess.sides.length === 1 ? "♞ Join chess" : s.quiz.until ? "✦ Trivia live" : "♞ Games";
      this.draw();
    };
  }
  sync(s: Snapshot) {
    const changed =
      s.you !== this.room?.you || JSON.stringify(s.roster) !== JSON.stringify(this.room?.roster);
    this.room = s;
    if (changed) this.draw();
  }
  private send(msg: Play) {
    if (!this.net.send(msg)) add(this.dialog, "p", "Reconnecting… Please try again.");
  }
  private countdown() {
    const label = this.dialog.querySelector(".clock");
    if (label && this.state)
      label.textContent =
        Math.max(0, Math.ceil((this.state.quiz.until - Date.now() - this.offset) / 1000)) + "s";
  }
  private name(id: string) {
    return this.room?.roster?.[id] ?? "Former player";
  }
  private draw() {
    const d = this.dialog;
    if (!d.open) return;
    d.replaceChildren();
    const bar = add(d, "div", "", "game-bar");
    for (const label of ["Trivia", "Chess"]) {
      const btn = add(bar, "button", label, "btn " + (this.tab === label ? "primary" : "ghost"));
      btn.onclick = () => {
        this.tab = label;
        this.draw();
      };
    }
    const close = add(bar, "button", "Close", "btn ghost");
    close.onclick = () => d.close();
    if (!this.state || !this.room) {
      add(d, "p", "Connecting to the room…");
      return;
    }
    if (this.tab === "Trivia") this.trivia(this.state.quiz, this.room.you);
    else this.chess(this.state.chess, this.room.you);
  }
  private trivia(q: GameView["quiz"], you: string) {
    const d = this.dialog;
    if (!q.until) {
      add(d, "h2", q.phase === "finished" ? "Final scores" : "Five questions together");
      add(
        d,
        "p",
        "Everyone in the room or grove can play. You have 15 seconds per question. Each correct answer earns one point.",
      );
      add(d, "button", q.phase === "finished" ? "Play again" : "Start trivia", "btn primary").onclick = () =>
        this.send({ t: "play", action: "quiz" });
    } else {
      const header = add(
        d,
        "p",
        "Question " + q.number + " / 5   ·   " + q.answered.length + " answered   ·   ",
      );
      add(header, "strong", "", "clock");
      this.countdown();
      add(d, "h2", q.question);
      const grid = add(d, "div", "", "answers");
      q.choices.forEach((opt, i) => {
        const correct = i === q.correct;
        const b = add(
          grid,
          "button",
          (correct ? "✓ " : "") + opt,
          "btn ghost" + (correct ? " right" : this.answer === i ? " picked" : ""),
        );
        b.disabled = q.phase !== "question" || q.answered.includes(you);
        b.onclick = () => {
          this.answer = i;
          this.send({ t: "play", action: "answer", round: q.until, choice: i });
          this.draw();
        };
      });
      add(
        d,
        "p",
        q.phase === "reveal"
          ? this.answer === q.correct
            ? "Correct! +1"
            : "Answer · " + q.choices[q.correct]
          : q.answered.includes(you)
            ? "Answer locked in"
            : "Choose one answer",
      );
    }
    for (const [id, n] of q.scores) {
      const row = add(d, "div", "", "score");
      add(row, "span", this.name(id) + (you === id ? " (you)" : ""));
      add(row, "strong", n + " / 5");
    }
  }
  private chess(state: GameView["chess"], you: string) {
    const d = this.dialog,
      { position, sides, result, last } = state;
    const game = new Chess(position),
      seat = sides.indexOf(you),
      turn = game.turn() === "w" ? 0 : 1;
    const active = seat === turn && sides.length === 2;
    const status =
      result ||
      (!sides.length
        ? "Take a seat to play"
        : sides.length === 1
          ? "Waiting for a second player…"
          : (active ? "Your turn" : this.name(sides[turn]) + " to move") +
            (game.inCheck() ? " · Check" : ""));
    add(d, "h3", status);
    const row = add(d, "div", "", "game-bar");
    add(
      row,
      "span",
      ["White", "Black"]
        .map((side, i) => side + " · " + (sides[i] ? this.name(sides[i]) : "Open"))
        .join("    /    "),
    );
    if (seat >= 0)
      add(row, "button", sides.length === 2 ? "Resign" : "Leave", "btn ghost").onclick = () =>
        this.send({ t: "play", action: "leave" });
    else if (sides.length < 2)
      add(row, "button", sides.length ? "Join Black" : "Join White", "btn primary").onclick = () =>
        this.send({ t: "play", action: "join" });
    const move = (m: string) => {
      this.source = undefined;
      this.promotion = "";
      this.send({ t: "play", action: "move", position, move: m });
    };
    if (this.promotion) {
      const pick = add(d, "div", "Promote to ", "game-bar");
      for (const p of ["q", "r", "b", "n"] as const)
        add(pick, "button", pieceNames[p], "btn ghost").onclick = () => move(this.promotion + p);
    }
    const board = add(d, "div", "", "chessboard");
    const targets = this.source ? game.moves({ square: this.source, verbose: true }) : [];
    for (let i = 0; i < 64; i++) {
      const n = seat === 1 ? 63 - i : i;
      const sq = ("abcdefgh"[n % 8] + (8 - Math.floor(n / 8))) as Square;
      const piece = game.get(sq),
        target = targets.find((m) => m.to === sq);
      const b = add(
        board,
        "button",
        piece ? icons[piece.type] : "",
        "tile " +
          ((i + Math.floor(i / 8)) % 2 ? "dark " : "") +
          (piece?.color === "w" ? "white " : "") +
          (sq === this.source ? "selected" : target ? "target" : ""),
      );
      const desc =
        sq + (piece ? " " + (piece.color === "w" ? "white " : "black ") + pieceNames[piece.type] : "");
      b.title = desc;
      b.dataset.square = sq;
      b.setAttribute("aria-label", desc);
      if (i % 8 === 0) add(b, "small", sq[1], "rank");
      if (i >= 56) add(b, "small", sq[0], "file");
      b.disabled = !active;
      b.onclick = () => {
        this.promotion = "";
        if (target && this.source) {
          if (target.promotion) this.promotion = this.source + sq;
          else return move(this.source + sq);
        } else this.source = piece?.color === game.turn() && sq !== this.source ? sq : undefined;
        this.draw();
      };
    }
    add(
      d,
      "p",
      (last ? "Last move · " + last + "   /   " : "") +
        (seat < 0 && sides.length === 2 ? "Watching live" : "Select a piece, then a highlighted square."),
    );
  }
}
