import { Net } from "./game/net";
import { Reader } from "./game/reader";
import { Shelf } from "./game/shelf";
import { Rituals } from "./game/rituals";
import { studio, clockText } from "./night/scene";
import { cast, items, frame, defaultItem } from "./night/sprites";
import { beatLab } from "./night/lab";
import { route } from "./night/walk";
import { Radio, records } from "./night/radio";
import { lounge, terrace, nightBlocked, nearLift, nearPhone, nearDeck, tapeSeat } from "../shared/night";
import type { PlayerState, Snapshot } from "../shared/protocol";
import "./night/style.css";

export function enter(room: string, name: string, invite: boolean) {
  document.title = "SIDE B · Study Buddy";
  const get = (id: string) => document.getElementById(id)!;
  const canvas = document.createElement("canvas");
  const stage = get("game");
  stage.append(canvas);
  function centerAt(x: number) {
    stage.scrollLeft = (stage.scrollWidth * x) / 320 - stage.clientWidth / 2;
  }
  window.addEventListener("resize", () => centerAt(me?.x ?? 160));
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
  hud.innerHTML = `<header>
    <div class="brand"><i></i><strong>SIDE B</strong><small>TOKYO　199X</small></div>
    <button id="venue">Connecting…</button><button id="listen">♫ Sound off</button>
    <button id="identity">Wardrobe</button><button id="share">Invite</button><a href="/">Lobby</a></header>
  <button id="clock" class="panel focus"><span class="mode"></span><span class="clock">25:00</span><span class="hint"></span></button>
  <footer><div id="guide" role="status"></div>
  <nav><button id="sit">Sit · E</button>
    <button id="local" hidden>My PDF</button><button id="goals">Goals</button><button id="books">Library</button>
    <button id="sayHi">Chat ↵</button><button id="lab">Beat Lab</button><button id="synth">Keys</button>
    <button id="item">Camera</button><button id="action">Toast</button>
    <button id="phone" hidden>Hotline</button><button id="lift">Rooftop ↑</button>
  </nav></footer>`;
  const dialog = document.createElement("dialog");
  dialog.className = "game-panel night-panel";
  document.body.append(dialog);
  const key = "side-b:" + document.body.dataset.user;
  let look = Number(localStorage.getItem(key)) || 0;
  if (!cast[look]) look = 0;
  let item = Number(localStorage.getItem(key + "item") ?? defaultItem[look]);
  if (!items[item]) item = defaultItem[look];
  let updateLab: ReturnType<typeof beatLab> | undefined;
  let message = "",
    until = 0;
  function toast(s: string) {
    message = s;
    until = Date.now() + 3500;
  }
  function panel(title: string, options: string[], choose: (i: number) => void, selected = -1) {
    dialog.replaceChildren();
    dialog.onkeydown = null;
    updateLab = undefined;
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
    if (!dialog.open) dialog.showModal();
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
    get("item").textContent = item === 4 ? "Photo" : items[item];
  }
  get("identity").onclick = () => {
    panel(
      "Wardrobe",
      cast,
      (i) => {
        look = i;
        item = defaultItem[i];
        dress();
        panel(
          "Accessory",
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
    const grid = document.createElement("div");
    grid.className = "lineup";
    const buttons = dialog.querySelectorAll("button");
    cast.forEach((_, i) => {
      const pic = frame(i, defaultItem[i]),
        sprite = document.createElement("canvas");
      sprite.width = pic.width;
      sprite.height = pic.height;
      sprite.getContext("2d")!.drawImage(pic, 0, 0);
      buttons[i].prepend(sprite);
      grid.append(buttons[i]);
    });
    dialog.querySelector("h2")!.after(grid);
  };
  const enableSound = () => {
    if (radio.ctx?.state !== "running") get("listen").click();
  };
  const onTape = () => !!me && roof && tapeSeat(me.seat);
  function tape() {
    if (!onTape()) return toast("Sit on the rooftop sofa or pool edge to share a tape");
    panel(
      "Tape Share · pool & sofa",
      records,
      (i) => {
        net.send({ t: "tape", track: i });
        enableSound();
      },
      state?.tape,
    );
  }
  function camera() {
    const a = document.createElement("a");
    a.download = "SIDE-B-" + Date.now() + ".png";
    a.href = canvas.toDataURL();
    a.click();
    toast("Snapshot saved with visible chat");
  }
  get("item").textContent = item === 4 ? "Photo" : items[item];
  get("item").onclick = () => {
    if (item === 0 || item === 4) camera();
    else if (item === 1) get("listen").click();
    else if (item === 2) tape();
    else if (item === 3) net.send({ t: "emote", emote: "🌹" });
    else get("identity").click();
  };
  get("lab").onclick = () => {
    enableSound();
    panel("Beat Lab", [], () => {});
    updateLab = beatLab(dialog, (pad) => net.send({ t: "pad", pad }));
  };
  const inbox = new Map<string, { by: string; text: string }>();
  net.onPhone = ({ from, by, text }) => {
    inbox.set(from, { by, text });
    get("phone").hidden = false;
    get("phone").textContent = "Hotline •";
    toast(by + " on the hotline · Open Hotline to reply");
  };
  function phone() {
    if (!me || !state) return;
    if (roof && !nearPhone(me.x, me.y)) return toast("Tap the red payphone on the roof");
    const here = new Set(state.players.map((p) => p.id));
    const people = Object.entries(state.roster).filter(([id]) => !here.has(id) && (roof || inbox.has(id)));
    const ids = new Set(people.map(([id]) => id));
    const old = [...inbox].filter(([id]) => !ids.has(id));
    const contacts = [...people, ...old.map(([id, m]) => [id, m.by])];
    panel(
      contacts.length ? "Midnight Hotline" : roof ? "Nobody in the lounge" : "No calls yet",
      contacts.map(([, name]) => name),
      (i) => {
        const [id, by] = contacts[i];
        panel(by, [], () => {});
        const p = document.createElement("p");
        p.textContent = inbox.get(id)?.text ?? "Private text line to the lounge";
        dialog.append(p);
        if (!ids.has(id)) return;
        const form = document.createElement("form");
        form.className = "line";
        form.innerHTML =
          '<input maxlength="120" placeholder="Private message" required><button class="btn primary">Send</button>';
        const field = form.querySelector("input")!;
        form.onsubmit = (e) => {
          e.preventDefault();
          if (!field.value.trim()) return;
          net.send({ t: "phone", to: id, text: field.value });
          dialog.close();
        };
        dialog.append(form);
        field.focus();
      },
    );
    get("phone").textContent = "Hotline";
  }
  get("phone").onclick = phone;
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
  let path: ReturnType<typeof route> = [];
  let arrived: (() => void) | undefined;
  function stop() {
    path = [];
    arrived = undefined;
  }
  function walk(x: number, y: number, then?: () => void) {
    if (!me) return;
    path = route(me, { x, y }, roof);
    arrived = then;
    keys.clear();
  }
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
    stop();
    if (me.seat === null && nearLift(me.x, me.y, roof)) return get("lift").click();
    if (me.seat !== null) net.send({ t: "stand" });
    else {
      const seat = nearest();
      if (seat >= 0) net.send({ t: "sit", seat });
      else toast("Walk closer to a free chair");
    }
  };
  const atDeck = () => me && nearDeck(me.x, me.y, roof);
  function record() {
    if (!me) return;
    if (!atDeck()) {
      if (me.seat !== null) return toast("Stand to walk to the decks");
      walk(265, roof ? 126 : 119, record);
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
  get("venue").onclick = () => (onTape() ? tape() : record());
  get("action").onclick = () => {
    if (onTape()) return tape();
    if (roof && me && nearPhone(me.x, me.y)) return phone();
    if (atDeck()) return record();
    panel("After midnight", ["Midnight toast", "Dance", "Cherry soda", "Take a photo"], (i) => {
      if (i === 3) camera();
      else net.send({ t: "emote", emote: ["🥂", "🎶", "🍒"][i] });
    });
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
      l: "lab",
      b: "books",
      " ": "clock",
    };
    if (action[k]) {
      e.preventDefault();
      if (!get(action[k]).hidden) get(action[k]).click();
    } else {
      keys.add(k);
      stop();
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());
  function hotspot(x: number, y: number) {
    if (roof ? x < 35 && y >= 70 && y < 121 : x > 297 && y > 45 && y < 117) return "lift";
    if (roof) {
      if (x > 180 && x < 199 && y > 84 && y < 116) return "phone";
      if (x > 36 && x < 54 && y > 85 && y < 117) return "vend";
      if (x > 151 && x < 170 && y > 83 && y < 116) return "zoom";
    } else {
      if (x < 38 && y > 80 && y < 111) return "clock";
      if (x < 49 && y >= 111 && y < 142) return "books";
    }
    if (x >= 235 && x < 293 && y > 80 && y < (roof ? 117 : 111)) return "deck";
    const seats = roof ? terrace : lounge;
    const index = seats.findIndex((p) => Math.abs(p.x - x) < 9.5 && y > p.y - 24 && y < p.y + 1);
    if (index >= 0) return index;
    if (roof ? x > 55 && x < 86 && y > 133 && y < 162 : x > 66 && x < 94 && y > 90 && y < 113) return "toast";
    return null;
  }
  const point = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * 320) / r.width, y: ((e.clientY - r.top) * 180) / r.height };
  };
  canvas.onpointermove = (e) => {
    const { x, y } = point(e);
    const hit = hotspot(x, y);
    canvas.style.cursor = hit === null ? "crosshair" : "pointer";
    canvas.title =
      hit === null
        ? ""
        : typeof hit === "number"
          ? "Sit"
          : {
              lift: "Lift",
              deck: "Select record",
              clock: "Focus timer",
              phone: "Midnight Hotline",
              zoom: "Telescope",
              vend: "Vending machine",
              toast: "Midnight toast",
              books: "Library",
            }[hit];
  };
  canvas.onclick = (e) => {
    if (!me || busy()) return;
    const { x, y } = point(e),
      hit = hotspot(x, y);
    if (hit === "lift" || hit === "books" || hit === "clock") {
      get(hit).click();
      return;
    }
    if (hit === "toast") {
      net.send({ t: "emote", emote: "🥂" });
      return;
    }
    if (hit === "vend") {
      net.send({ t: "emote", emote: "🍒" });
      toast("Cherry soda from the vending machine");
      return;
    }
    if (hit === "zoom") {
      panel("Tokyo · observation deck", [], () => {});
      const sky = document.createElement("canvas");
      sky.width = 440;
      sky.height = 260;
      sky.getContext("2d")!.drawImage(canvas, 620, 0, 440, 260, 0, 0, 440, 260);
      dialog.append(sky);
      return;
    }
    if (me.seat !== null) {
      get("sit").click();
      return;
    }
    if (hit === "phone") {
      walk(190, 124, phone);
      return;
    }
    if (hit === "deck") {
      record();
      return;
    }
    if (typeof hit === "number") {
      const seat = (roof ? terrace : lounge)[hit];
      if (state?.seats[hit]) return toast("Someone is sitting here");
      walk(seat.stand.x, seat.stand.y, () => {
        if (state?.seats[hit]) toast("Someone just took this seat");
        else net.send({ t: "sit", seat: hit });
      });
      return;
    }
    walk(x, y);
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
    else {
      stop();
      centerAt(p.x);
    }
    me = p;
    state = s;
    roof = outside;
    get("phone").hidden = !roof && !inbox.size;
    offset = s.now - Date.now();
    goals.sync(s);
    if (reader.isLocal && (roof || p.seat === null)) reader.close();
    get("local").hidden = roof || p.seat === null;
    get("sit").textContent = p.seat === null ? "Sit · E" : "Stand · E";
    get("lift").textContent = roof ? "Lounge ↓" : "Rooftop ↑";
    get("venue").textContent = (onTape() ? "Tape / " : "◉  ") + records[(onTape() ? s.tape : s.track) ?? 0];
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
      stop();
      keys.clear();
    }
    if (p.seat === null) {
      const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
      let x = held("d", "arrowright") - held("a", "arrowleft"),
        y = held("s", "arrowdown") - held("w", "arrowup");
      const target = path.at(-1);
      if (target) {
        x = target.x - p.x;
        y = target.y - p.y;
        if (Math.hypot(x, y) <= dt) {
          p.x = target.x;
          p.y = target.y;
          path.pop();
          x = y = 0;
        }
      }
      const len = Math.hypot(x, y),
        was = p.moving;
      p.moving = !!len;
      if (len) {
        p.dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up";
        const nx = Math.min(310, Math.max(10, p.x + (x * dt) / len)),
          ny = Math.min(174, Math.max(roof ? 78 : 92, p.y + (y * dt) / len));
        const old = p.x,
          oldY = p.y;
        if (!nightBlocked(nx, p.y, roof)) p.x = nx;
        if (!nightBlocked(p.x, ny, roof)) p.y = ny;
        if (old === p.x && oldY === p.y) {
          p.moving = false;
          stop();
        }
      }
      if (p.moving) centerAt(p.x);
      if ((p.moving && t - sent > 80) || was !== p.moving || (target && !len)) {
        sent = t;
        net.send({ t: "move", x: p.x, y: p.y, dir: p.dir, moving: p.moving, outside: roof });
      }
    }
    if (!path.length && arrived) {
      const then = arrived;
      arrived = undefined;
      then();
    }
    const now = Date.now(),
      sync = now + offset;
    const sharing = onTape() && !(dialog.open && updateLab);
    radio.tick(sync, (sharing ? state.tape : state.track) ?? 0, sharing ? [] : state.pattern);
    if (dialog.open) updateLab?.(sync, state.track ?? 0, state.pattern ?? []);
    if (t - info > 180) {
      info = t;
      for (const [id, m] of chat) if (m.end < now) chat.delete(id);
      const timer = state.timer,
        clock = get("clock");
      clock.className = "panel " + timer.mode + (timer.paused ? " paused" : "");
      clock.querySelector(".mode")!.textContent = timer.paused ? "Paused" : timer.mode;
      clock.querySelector(".clock")!.textContent = clockText(timer, sync).padStart(5, "0");
      clock.querySelector(".hint")!.textContent = timer.paused
        ? "Sit down to continue"
        : timer.running
          ? "Session in progress"
          : "Start session";
      const lift = p.seat === null && nearLift(p.x, p.y, roof);
      get("sit").textContent =
        p.seat !== null ? "Stand · E" : lift ? (roof ? "Lounge · E" : "Rooftop · E") : "Sit · E";
      const phoneHere = roof && nearPhone(p.x, p.y);
      get("action").textContent = onTape()
        ? "Tape Share"
        : phoneHere
          ? "Hotline"
          : atDeck()
            ? "Record"
            : "Social";
      get("guide").textContent =
        until > now
          ? message
          : lift
            ? roof
              ? "E  ·  Return to the lounge"
              : "E  ·  Take the lift to the rooftop"
            : onTape()
              ? "Tape Share  /  Choose a track for the pool and sofa"
              : p.seat !== null && !roof
                ? "P  /  Read a private PDF     ·     G  /  Study goals"
                : atDeck()
                  ? "M  /  Change the room record     ·     L  /  Beat Lab"
                  : roof
                    ? "Tap the pool edge to sit   ·   Tap the payphone to message the lounge"
                    : "WASD or tap to walk   ·   E to sit   ·   Enter to chat";
    }
    if (!reader.isOpen) draw(state, roof, now, chat, offset);
  }
  requestAnimationFrame(loop);
}
