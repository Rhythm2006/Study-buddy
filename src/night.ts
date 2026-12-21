import { Net } from "./game/net";
import { Reader } from "./game/reader";
import { Shelf } from "./game/shelf";
import { Rituals } from "./game/rituals";
import { studio, cast, items } from "./night/scene";
import { Radio, records } from "./night/radio";
import { lounge, terrace, nightBlocked } from "../shared/night";
import type { PlayerState, Snapshot } from "../shared/protocol";
import "./night/style.css";

export function enter(room: string, name: string, invite: boolean) {
  document.title = "After Hours · Study Buddy";
  const get = (id: string) => document.getElementById(id)!;
  const canvas = document.createElement("canvas");
  get("game").append(canvas);
  const draw = studio(canvas),
    net = new Net(),
    radio = new Radio(),
    reader = new Reader(),
    goals = new Rituals(net);
  let state: Snapshot | undefined,
    me: PlayerState | undefined,
    roof = false,
    offset = 0;
  const chat = new Map<string, { text: string; end: number }>();
  const hud = get("hud");
  get("app").append(get("private-file"));
  hud.innerHTML = `<header><div><small>HONG KONG　 /　 1997</small><strong>After Hours</strong></div>
 <button id="venue">Connecting…</button><button id="listen">♫ Sound off</button>
 <button id="identity">Wardrobe</button><button id="share">Invite</button><a href="/">Lobby</a></header>
 <footer><div id="guide"></div><nav><button id="clock">Focus</button><button id="sit">Sit · E</button>
 <button id="local" hidden>My PDF</button><button id="goals">Goals</button><button id="books">Library</button>
 <button id="sayHi">Chat ↵</button><button id="synth">Keys</button><button id="item">Camera</button><button id="action">Dance</button>
 <button id="lift">Rooftop ↑</button></nav></footer>`;
  const dialog = document.createElement("dialog");
  dialog.className = "game-panel night-panel";
  document.body.append(dialog);
  const key = "night:" + document.body.dataset.user;
  let look = Number(localStorage.getItem(key)) || 0,
    item = Number(localStorage.getItem(key + "item")) || 0;
  let message = "",
    until = 0;
  function toast(s: string) {
    message = s;
    until = Date.now() + 3500;
  }
  function panel(title: string, options: string[], choose: (i: number) => void, selected = -1) {
    dialog.replaceChildren();
    const h = document.createElement("h2");
    h.textContent = title;
    dialog.append(h);
    for (const [i, str] of [...options, "Close"].entries()) {
      const btn = document.createElement("button");
      btn.className = "btn " + (i === selected ? "primary" : "ghost");
      btn.textContent = str;
      btn.onclick = () => {
        dialog.close();
        if (i < options.length) choose(i);
      };
      dialog.append(btn);
    }
    dialog.showModal();
  }
  const shelf = new Shelf({
    room,
    playerName: () => name,
    look: () => look,
    canRead: () => state?.timer.mode === "break",
    openReader: (b) => {
      if (state?.timer.mode === "break") void reader.open(b, room);
    },
    toast,
  });
  net.onLibrary = (e) => shelf.onLibraryEvent(e);
  reader.onReadStart = (title) => net.send({ t: "reading", title });
  reader.onReadEnd = () => net.send({ t: "reading", title: null });
  const picker = get("private-file") as HTMLInputElement;
  get("local").onclick = () => picker.click();
  picker.onchange = () => {
    const f = picker.files?.[0];
    picker.value = "";
    if (f && me && me.seat !== null && !roof) void reader.openLocal(f);
  };
  get("books").onclick = () => shelf.open();
  get("goals").onclick = () => goals.goals();
  get("share").hidden = !invite;
  get("share").onclick = async () => {
    try {
      await navigator.clipboard.writeText(document.body.dataset.invite!);
      toast("Invite copied");
    } catch {
      prompt("Room invite", document.body.dataset.invite);
    }
  };
  get("listen").onclick = async () => {
    get("listen").textContent = (await radio.toggle()) ? "♫ Sound on" : "♫ Sound off";
  };
  function dress() {
    localStorage.setItem(key, String(look));
    localStorage.setItem(key + "item", String(item));
    net.setHello(name, look, "none");
    net.personalize("", item);
    get("item").textContent = items[item];
  }
  get("identity").onclick = () =>
    panel(
      "Choose your character",
      cast,
      (i) => {
        look = i;
        dress();
        panel(
          "Carry something",
          items,
          (j) => {
            item = j;
            dress();
          },
          item,
        );
      },
      look,
    );
  get("item").textContent = items[item];
  get("item").onclick = () => {
    if (item === 0) {
      const a = document.createElement("a");
      a.download = "After-Hours-" + Date.now() + ".png";
      a.href = canvas.toDataURL();
      a.click();
    } else if (item === 1) get("listen").click();
    else if (item === 2) goals.goals();
    else net.send({ t: "emote", emote: "🌹" });
  };
  const form = get("nearby") as HTMLFormElement,
    input = get("say") as HTMLInputElement;
  get("sayHi").onclick = () => {
    form.hidden = false;
    input.focus();
  };
  get("dismiss-chat").onclick = () => {
    form.hidden = true;
    input.value = "";
    input.blur();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (input.value.trim()) net.send({ t: "chat", text: input.value });
    get("dismiss-chat").click();
  };
  net.onChat = (id, text) => chat.set(id, { text, end: Date.now() + 6000 });
  get("clock").onclick = () =>
    panel("Study session", ["Start or resume", "Next phase", "Reset timer"], (i) =>
      net.send({ t: "timer", action: (["start", "skip", "reset"] as const)[i] }),
    );
  get("lift").onclick = () => net.send({ t: "gate", outside: !roof });
  const keys = new Set<string>();
  let target: { x: number; y: number } | undefined;
  function nearest() {
    if (!me || !state) return -1;
    const p = me;
    let best = 40,
      index = -1;
    (roof ? terrace : lounge).forEach((s, i) => {
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d < best && !state?.seats[i]) {
        index = i;
        best = d;
      }
    });
    return index;
  }
  get("sit").onclick = () => {
    if (!me) return;
    target = undefined;
    if (me.seat !== null) net.send({ t: "stand" });
    else {
      const seat = nearest();
      if (seat >= 0) net.send({ t: "sit", seat });
      else toast("Walk closer to a free chair");
    }
  };
  const atDeck = () => me && Math.hypot(me.x - (roof ? 284 : 77), me.y - 105) < 35;
  function record() {
    if (!atDeck()) {
      toast(roof ? "Walk to the DJ booth on the right" : "Walk to the vinyl player on the left");
      return;
    }
    panel(
      "Choose the room record",
      records,
      (i) => {
        if (me) net.send({ t: "move", x: me.x, y: me.y, dir: me.dir, moving: false, outside: roof });
        net.send({ t: "track", track: i });
        if (radio.ctx?.state !== "running") get("listen").click();
      },
      state?.track,
    );
  }
  get("venue").onclick = record;
  get("action").onclick = () => {
    if (atDeck()) record();
    else if (roof) net.send({ t: "emote", emote: "🎶" });
    else
      panel("A round at the bar", ["🍸 Martini", "☕ Espresso", "🥂 Cheers", "🍒 Cherry soda"], (i) =>
        net.send({ t: "emote", emote: ["🍸", "☕", "🥂", "🍒"][i] }),
      );
  };
  net.onKey = (note) => radio.play(note);
  get("synth").onclick = () => {
    if (radio.ctx?.state !== "running") get("listen").click();
    panel("Electric piano", [], () => {});
    const info = document.createElement("p");
    info.textContent = "Play with 1–8. Everyone on this floor with sound on can hear you.";
    dialog.append(info);
    const keyboard = document.createElement("div");
    keyboard.className = "night-keys";
    for (const [i, n] of ["C", "D", "E", "G", "A", "B", "C′", "D′"].entries()) {
      const b = document.createElement("button");
      b.textContent = n;
      b.onclick = () => {
        radio.play(i);
        net.send({ t: "key", note: i });
        b.animate([{ background: "#eda547" }, { background: "#ffe6be" }], { duration: 300 });
      };
      keyboard.append(b);
    }
    dialog.append(keyboard);
    dialog.onkeydown = (e) => {
      if (!e.repeat && /^[1-8]$/.test(e.key)) keyboard.querySelectorAll("button")[Number(e.key) - 1].click();
    };
    dialog.onclose = () => {
      dialog.onkeydown = null;
    };
  };
  const busy = () => dialog.open || goals.dialog.open || reader.isOpen || shelf.isOpen || !form.hidden;
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !form.hidden) get("dismiss-chat").click();
    if (busy() || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (e.repeat || e.target instanceof HTMLInputElement) return;
    const action: Record<string, string> = {
      e: "sit",
      g: "goals",
      enter: "sayHi",
      p: "local",
      m: "venue",
      b: "books",
      " ": "clock",
    };
    if (action[k]) {
      e.preventDefault();
      if (!get(action[k]).hidden) get(action[k]).click();
    } else {
      keys.add(k);
      target = undefined;
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());
  canvas.onpointerdown = (e) => {
    if (!me || busy()) return;
    const r = canvas.getBoundingClientRect(),
      x = ((e.clientX - r.left) * 320) / r.width,
      y = ((e.clientY - r.top) * 180) / r.height;
    if (x < 46 && y < 108) {
      get("lift").click();
      return;
    }
    if (me.seat !== null) {
      get("sit").click();
      return;
    }
    target = { x: Math.max(10, Math.min(310, x)), y: Math.max(104, Math.min(174, y)) };
  };
  net.onStatus = (status) => {
    if (status !== "online") {
      toast("Reconnecting…");
      state = undefined;
      me = undefined;
    }
  };
  net.onSnapshot = (s) => {
    const p = s.players.find((p) => p.id === s.you);
    if (!p) return;
    const outside = s.home.theme === "sakura";
    if (me && me.id === p.id && me.seat === null && p.seat === null && roof === outside)
      Object.assign(p, { x: me.x, y: me.y, moving: me.moving, dir: me.dir });
    else target = undefined;
    me = p;
    state = s;
    roof = outside;
    offset = s.now - Date.now();
    goals.sync(s);
    if (reader.isLocal && (roof || p.seat === null)) reader.close();
    get("local").hidden = roof || p.seat === null;
    get("sit").textContent = p.seat === null ? "Sit · E" : "Stand · E";
    get("lift").textContent = roof ? "Lounge ↓" : "Rooftop ↑";
    get("venue").textContent = "◉  " + records[s.track ?? 0];
    shelf.updateTimer(s.timer.mode === "break");
    reader.setBreakActive(s.timer.mode === "break");
  };
  net.onPositions = ({ moves }) => {
    for (const [id, x, y, dir, moving] of moves) {
      const p = state?.players.find((p) => p.id === id);
      if (p && p !== me) Object.assign(p, { x, y, dir, moving });
    }
  };
  net.personalize("", item);
  net.connect(room, name, look, "none");
  let last = 0,
    sent = 0,
    info = 0;
  function loop(t: number) {
    requestAnimationFrame(loop);
    if (t - last < 30 || !state || !me) return;
    const dt = Math.min(70, t - last) * 0.06;
    last = t;
    const p = me;
    if (busy()) {
      target = undefined;
      keys.clear();
    }
    if (p.seat === null) {
      const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
      let x = held("d", "arrowright") - held("a", "arrowleft"),
        y = held("s", "arrowdown") - held("w", "arrowup");
      if (target) {
        x = target.x - p.x;
        y = target.y - p.y;
        if (Math.hypot(x, y) < 3) {
          target = undefined;
          x = y = 0;
        }
      }
      const len = Math.hypot(x, y),
        was = p.moving;
      p.moving = !!len;
      if (len) {
        p.dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up";
        const nx = Math.min(310, Math.max(10, p.x + (x * dt) / len)),
          ny = Math.min(174, Math.max(104, p.y + (y * dt) / len));
        const old = p.x;
        if (!nightBlocked(nx, p.y, roof)) p.x = nx;
        if (!nightBlocked(p.x, ny, roof)) p.y = ny;
        else if (old === p.x) target = undefined;
      }
      if ((len && t - sent > 80) || was !== p.moving) {
        sent = t;
        net.send({ t: "move", x: p.x, y: p.y, dir: p.dir, moving: p.moving, outside: roof });
      }
    }
    const now = Date.now();
    radio.tick(now + offset, state.track ?? 0);
    if (t - info > 180) {
      info = t;
      for (const [id, m] of chat) if (m.end < now) chat.delete(id);
      const clock = state.timer,
        n = Math.ceil(Math.max(0, clock.running ? clock.endsAt - now - offset : clock.remaining) / 1000);
      get("clock").textContent =
        clock.mode + "  " + Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
      get("action").textContent = atDeck() ? "Change record" : roof ? "Dance" : "Drinks";
      get("guide").textContent =
        until > now
          ? message
          : p.seat !== null
            ? roof
              ? "Skyline terrace   ·   Enter to chat"
              : "Private reading · P     /     Shared goals · G"
            : atDeck()
              ? "M   /   Choose a record for everyone"
              : nearest() >= 0
                ? "E   /   Sit with friends"
                : "Walk with WASD or tap the floor     ·     M for music";
    }
    if (!reader.isOpen) draw(state, roof, now, chat);
  }
  requestAnimationFrame(loop);
}
