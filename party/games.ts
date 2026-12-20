import { Chess } from "chess.js";

// Keep solutions on the worker until the reveal.
const bank = [
  ["Which planet has the shortest day?", "Jupiter", "Venus", "Mars", "Mercury"],
  ["Which element has the symbol K?", "Potassium", "Krypton", "Calcium", "Iron"],
  [
    "Which artist painted The Starry Night?",
    "Vincent van Gogh",
    "Claude Monet",
    "Frida Kahlo",
    "Salvador Dalí",
  ],
  ["How many hearts does an octopus have?", "Three", "One", "Two", "Four"],
  ["Which river runs through Budapest?", "Danube", "Rhine", "Nile", "Seine"],
  ["Which chess piece can jump over others in a normal move?", "Knight", "Queen", "Bishop", "Rook"],
  ["What is the Japanese tradition of flower viewing called?", "Hanami", "Origami", "Kintsugi", "Ikebana"],
  ["What is the largest moon of Saturn?", "Titan", "Europa", "Io", "Triton"],
  ["Which country is home to Machu Picchu?", "Peru", "Chile", "Mexico", "Brazil"],
  ["Who wrote Pride and Prejudice?", "Jane Austen", "Emily Brontë", "Mary Shelley", "Virginia Woolf"],
  ["Which animal is a mammal?", "Dolphin", "Shark", "Penguin", "Trout"],
  ["What is the smallest prime number?", "2", "0", "1", "3"],
  ["Which instrument measures air pressure?", "Barometer", "Thermometer", "Anemometer", "Hygrometer"],
  ["What kind of fish are koi?", "Carp", "Salmon", "Catfish", "Trout"],
  ["What is the capital of Canada?", "Ottawa", "Toronto", "Vancouver", "Montreal"],
  ["How many keys does a standard modern piano have?", "88", "76", "96", "64"],
  ["Which metal is liquid at 20°C?", "Mercury", "Silver", "Gold", "Tin"],
  ["What does a light-year measure?", "Distance", "Time", "Brightness", "Speed"],
  ["Which ocean contains the Mariana Trench?", "Pacific", "Indian", "Atlantic", "Arctic"],
  ["Which language gives us the word ‘piano’?", "Italian", "French", "German", "Greek"],
];
function shuffle<T>(items: T[]) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export type Play =
  | { t: "play"; action: "join" | "leave" | "quiz" }
  | { t: "play"; action: "move"; move: string; position: string }
  | { t: "play"; action: "answer"; choice: number; round: number };

export class Games {
  board = new Chess();
  sides: string[] = [];
  result = "";
  deck: string[][] = [];
  index = 0;
  choices: string[] = [];
  phase: "idle" | "question" | "reveal" | "finished" = "idle";
  until = 0;
  votes = new Map<string, number>();
  scores = new Map<string, number>();
  private ask(now: number) {
    this.choices = shuffle(this.deck[this.index].slice(1));
    this.phase = "question";
    this.until = now + 15000;
    this.votes.clear();
  }
  tick(now: number) {
    if (!this.until || now < this.until) return false;
    if (this.phase === "question") {
      this.phase = "reveal";
      for (const [id, v] of this.votes)
        if (this.choices[v] === this.deck[this.index][1]) this.scores.set(id, (this.scores.get(id) ?? 0) + 1);
      this.until = now + 4500;
    } else if (this.index === this.deck.length - 1) {
      this.phase = "finished";
      this.until = 0;
    } else {
      this.index++;
      this.ask(now);
    }
    return true;
  }
  leave(id: string) {
    if (!this.sides.includes(id)) return false;
    this.result =
      this.sides.length === 2 ? (this.sides[0] === id ? "Black" : "White") + " wins by resignation" : "";
    this.sides = [];
    return true;
  }
  play(id: string, msg: Play, now: number) {
    switch (msg.action) {
      case "quiz":
        if (this.until) return false;
        this.deck = shuffle(bank).slice(0, 5);
        this.index = 0;
        this.scores.clear();
        this.scores.set(id, 0);
        this.ask(now);
        return true;
      case "answer":
        if (
          this.phase !== "question" ||
          msg.round !== this.until ||
          now >= this.until ||
          this.votes.has(id) ||
          !Number.isInteger(msg.choice) ||
          msg.choice < 0 ||
          msg.choice > 3
        )
          return false;
        this.votes.set(id, msg.choice);
        if (!this.scores.has(id)) this.scores.set(id, 0);
        return true;
      case "join":
        if (this.sides.includes(id) || this.sides.length === 2) return false;
        if (!this.sides.length) {
          this.board.reset();
          this.result = "";
        }
        this.sides.push(id);
        return true;
      case "leave":
        return this.leave(id);
      case "move": {
        const side = this.board.turn() === "w" ? 0 : 1;
        if (
          this.sides.length !== 2 ||
          this.sides[side] !== id ||
          msg.position !== this.board.fen() ||
          typeof msg.move !== "string" ||
          !/^([a-h][1-8]){2}[qrbn]?$/.test(msg.move)
        )
          return false;
        try {
          this.board.move({ from: msg.move.slice(0, 2), to: msg.move.slice(2, 4), promotion: msg.move[4] });
        } catch {
          return false;
        }
        if (this.board.isGameOver()) {
          this.result = this.board.isCheckmate()
            ? (side === 0 ? "White" : "Black") + " wins by checkmate"
            : "Draw";
          this.sides = [];
        }
        return true;
      }
      default:
        return false;
    }
  }
  view(now: number) {
    const q = this.deck[this.index];
    return {
      t: "games" as const,
      now,
      chess: {
        position: this.board.fen(),
        sides: this.sides,
        result: this.result,
        last: this.board.history().at(-1),
      },
      quiz: {
        phase: this.phase,
        number: this.index + 1,
        until: this.until,
        question: q?.[0],
        choices: this.choices,
        correct: this.phase === "reveal" ? this.choices.indexOf(q[1]) : -1,
        answered: [...this.votes.keys()],
        scores: [...this.scores.entries()].sort((a, b) => b[1] - a[1]),
      },
    };
  }
}
export type GameView = ReturnType<Games["view"]>;
