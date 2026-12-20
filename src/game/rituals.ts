import type { Snapshot } from "../../shared/protocol";
import { invite, type Jam } from "../../shared/jam";
import type { Net } from "./net";

export class Rituals {
  dialog = document.createElement("dialog");
  private state?: Snapshot;
  jam: Jam | null = null;
  private list = document.createElement("div");
  constructor(private net: Net) {
    this.dialog.className = "game-panel rituals";
    this.dialog.onkeydown = (e) => e.stopPropagation();
    document.body.append(this.dialog);
    net.onJam = (j) => {
      const changed = JSON.stringify(j) !== JSON.stringify(this.jam);
      this.jam = j;
      if (changed && this.dialog.open && this.dialog.dataset.page === "music") this.music();
    };
  }
  sync(s: Snapshot) {
    this.state = s;
    if (this.dialog.open && this.dialog.dataset.page === "goals") this.renderGoals(s);
  }
  private renderGoals(s: Snapshot) {
    const rows = Object.entries(s.goals ?? {}).map(([id, g]) => {
      const note = document.createElement("article");
      const name = document.createElement("strong");
      name.textContent = (g.done ? "✓ " : "") + (s.roster[id] || "Friend");
      note.append(name, document.createElement("br"), g.text);
      if (g.done) note.className = "complete";
      return note;
    });
    this.list.replaceChildren(...rows);
    if (!rows.length) this.list.textContent = "Pin the first goal for this session.";
  }
  private open(page: string, title: string) {
    const d = this.dialog;
    d.dataset.page = page;
    d.innerHTML = '<div class="game-bar"><strong></strong><button class="btn ghost">Close</button></div>';
    d.querySelector("strong")!.textContent = title;
    d.querySelector("button")!.onclick = () => d.close();
    if (!d.open) d.showModal();
    return d;
  }
  goals() {
    const s = this.state;
    if (!s) return;
    const d = this.open("goals", "Study goals");
    this.renderGoals(s);
    const mine = s.goals?.[s.you];
    const form = document.createElement("form");
    form.className = "question-form";
    form.innerHTML =
      '<p>Visible to everyone in this room until you disconnect.</p><input maxlength="100" required aria-label="Your study goal" placeholder="What will you finish today?"><button class="btn primary">Pin goal</button>';
    const input = form.querySelector("input")!;
    input.value = mine?.text ?? "";
    const save = (text: string, done = false) => {
      if (this.net.send({ t: "goal", text, done })) d.close();
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (input.value.trim()) save(input.value);
    };
    if (mine) {
      for (const label of [mine.done ? "Reopen" : "Mark done", "Remove"]) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn ghost";
        btn.textContent = label;
        btn.onclick = () => save(label === "Remove" ? "" : mine.text, !mine.done);
        form.append(btn);
      }
    }
    this.list.className = "pins";
    d.append(form, this.list);
  }
  music() {
    const d = this.open("music", "♫ Pond listening party");
    const help = document.createElement("p");
    help.textContent =
      "Spotify Premium is required to host or listen remotely. Playback and the shared queue run in Spotify.";
    d.append(help);
    if (this.jam) {
      const p = document.createElement("p");
      p.textContent = (this.state?.roster[this.jam.host] ?? "A friend") + " shared a Jam for both ponds.";
      const a = document.createElement("a");
      a.href = this.jam.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.className = "btn primary";
      a.textContent = "Join in Spotify ↗";
      d.append(p, a);
      if (this.state?.you === this.jam.host) {
        const stop = document.createElement("button");
        stop.className = "btn ghost";
        stop.textContent = "Remove invite";
        stop.onclick = () => this.net.send({ t: "jam", url: "" });
        d.append(stop);
      }
      return;
    }
    const f = document.createElement("form");
    f.className = "question-form";
    f.innerHTML =
      '<p>Play a song in Spotify, tap the device icon, then Start a Jam → Invite → Copy link. Everyone seated at either pond can open it until you stand up. End the Jam in Spotify.</p><input required type="url" maxlength="512" aria-label="Spotify Jam invite" placeholder="https://spotify.link/…"><button class="btn primary">Share Jam</button>';
    const input = f.querySelector("input")!;
    input.oninput = () => input.setCustomValidity("");
    f.onsubmit = (e) => {
      e.preventDefault();
      const url = invite(input.value);
      if (url) this.net.send({ t: "jam", url });
      else {
        input.setCustomValidity("Paste a Spotify Jam invite link.");
        input.reportValidity();
      }
    };
    d.append(f);
  }
}
