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
  private table: number | "trivia" = "trivia";
  private selected = new Set(["Science", "Culture", "Geography", "Nature", "Maths"]);
  private custom: string[][] = [];
  private draft: string[] = [];
  private writing = false;
  private notice = "";
  show(place: number | "trivia") {
    this.table = place;
    this.source = undefined;
    this.promotion = "";
    this.notice = "";
    this.dialog.showModal();
    this.draw();
    this.clock = window.setInterval(() => this.countdown(), 250);
  }
  label(place: number | "trivia") {
    if (place === "trivia")
      return this.state?.quiz.until ? "T · Join blossom trivia" : "T · Host blossom trivia";
    const count = this.state?.tables[place].sides.length ?? 0;
    return "C · Chess " + (place + 1) + " · " + count + "/2 seats";
  }
  occupancy() {
    return this.state?.tables.map((t) => t.sides.length) ?? [0, 0];
  }
  live() {
    return !!this.state?.quiz.until;
  }

  private state?: GameView;
  private room?: Snapshot;

  private source?: Square;
  private promotion = "";
  private answer = -1;
  private offset = 0;
  private clock?: number;

  constructor(private net: Net) {
    this.dialog.setAttribute("aria-label", "Room games");
    this.dialog.onclose = () => clearInterval(this.clock);
    this.dialog.onkeydown = (e) => e.stopPropagation();
    net.onGames = (s) => {
      if (s.quiz.until !== this.state?.quiz.until && s.quiz.phase === "question") this.answer = -1;
      if (
        typeof this.table === "number" &&
        s.tables[this.table].position !== this.state?.tables[this.table].position
      ) {
        this.source = undefined;
        this.promotion = "";
      }
      this.state = s;
      this.offset = s.now - Date.now();
      if (this.table === "trivia" && !s.quiz.until && this.dialog.querySelector(".question-form")) return;
      this.draw();
    };
  }
  sync(s: Snapshot) {
    const changed =
      s.you !== this.room?.you || JSON.stringify(s.roster) !== JSON.stringify(this.room?.roster);
    this.room = s;
    if (changed && !this.dialog.querySelector(".question-form")) this.draw();
  }
  private send(msg: Play) {
    if (typeof this.table === "number") msg.table = this.table;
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
    add(bar, "strong", this.table === "trivia" ? "✿ Blossom trivia" : "♞ Chess table " + (this.table + 1));
    const close = add(bar, "button", "Close", "btn ghost");
    close.onclick = () => d.close();
    if (!this.state || !this.room) {
      add(d, "p", "Connecting to the room…");
      return;
    }
    if (this.table === "trivia") this.trivia(this.state.quiz, this.room.you);
    else this.chess(this.state.tables[this.table], this.room.you);
  }
  private trivia(q: GameView["quiz"], you: string) {
    const d = this.dialog;
    if (!q.until) {
      if (q.phase === "finished") {
        add(d, "h2", "Final scores");
        this.scores(q, you);
      }
      add(d, "h2", "Host a round");
      add(
        d,
        "p",
        "Select topics for five automatic questions. Add your own or clear all topics to use only yours. Everyone by the tree can play.",
      );
      const topics = add(d, "div", "", "topics");
      for (const name of q.topics) {
        const b = add(topics, "button", name, "btn " + (this.selected.has(name) ? "primary" : "ghost"));
        b.setAttribute("aria-pressed", String(this.selected.has(name)));
        b.onclick = () => {
          if (this.selected.has(name)) this.selected.delete(name);
          else this.selected.add(name);
          this.draw();
        };
      }
      for (const [i, row] of this.custom.entries()) {
        const line = add(d, "div", "", "score");
        add(line, "span", row[0]);
        add(line, "button", "Remove", "btn ghost").onclick = () => {
          this.custom.splice(i, 1);
          this.draw();
        };
      }
      if (this.writing) {
        const form = add(d, "form", "", "question-form");
        ["Question", "Correct answer", "Wrong answer 1", "Wrong answer 2", "Wrong answer 3"].forEach(
          (title, i) => {
            const field = add(form, "input");
            field.required = true;
            field.placeholder = title;
            field.setAttribute("aria-label", title);
            field.maxLength = i ? 70 : 180;
            field.value = this.draft[i] ?? "";
            field.oninput = () => {
              this.draft[i] = field.value;
            };
          },
        );
        add(form, "button", "Save question", "btn primary");
        const cancel = add(form, "button", "Cancel", "btn ghost");
        cancel.type = "button";
        cancel.onclick = () => {
          this.writing = false;
          this.draft = [];
          this.notice = "";
          this.draw();
        };
        form.onsubmit = (e) => {
          e.preventDefault();
          const row = Array.from(form.querySelectorAll("input"), (f) => f.value.trim());
          if (row.some((v) => !v) || new Set(row.slice(1).map((v) => v.toLowerCase())).size !== 4) {
            this.notice = "Enter a question and four different answers.";
            this.draw();
            return;
          }
          this.custom.push(row);
          this.draft = [];
          this.writing = false;
          this.notice = "";
          this.draw();
        };
      } else {
        const actions = add(d, "div", "", "game-bar");
        if (this.custom.length < 10)
          add(actions, "button", "+ Write question", "btn ghost").onclick = () => {
            this.writing = true;
            this.draw();
          };
        const count = (this.selected.size ? 5 : 0) + this.custom.length;
        const start = add(actions, "button", "Start trivia · " + count, "btn primary");
        start.disabled = !count;
        start.onclick = () => {
          this.send({ t: "play", action: "quiz", topics: [...this.selected], custom: this.custom });
        };
      }
      if (this.notice) add(d, "p", this.notice);
      return;
    } else {
      add(
        d,
        "p",
        (q.host ? "Hosted by " + this.name(q.host) : "Blossom trivia") + " · " + q.scores.length + " playing",
      );
      if (!q.scores.some(([id]) => id === you)) {
        add(d, "button", "Join trivia", "btn primary").onclick = () =>
          this.send({ t: "play", action: "participate" });
      }
      const header = add(
        d,
        "p",
        "Question " + q.number + " / " + q.total + "   ·   " + q.answered.length + " answered   ·   ",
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
    this.scores(q, you);
    if (q.host === you)
      add(d, "button", "End round", "btn ghost").onclick = () => this.send({ t: "play", action: "stop" });
  }
  private scores(q: GameView["quiz"], you: string) {
    const d = this.dialog;
    for (const [id, n] of q.scores) {
      const row = add(d, "div", "", "score");
      add(row, "span", this.name(id) + (you === id ? " (you)" : ""));
      add(row, "strong", n + " / " + q.total);
    }
  }
  private chess(state: GameView["tables"][number], you: string) {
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
    if (seat >= 0) add(d, "p", "Walking away releases your seat and forfeits an active match.");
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
