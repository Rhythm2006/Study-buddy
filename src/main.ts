import "./lobby.css";
type User = { name: string; id: string; look: number; pet: string; seconds: number };
type Room = {
  world:string;
  code: string;
  title: string;
  mode: string;
  mine: number;
  online: number;
  seen: number;
  invite?: string;
};
type Result = {
  world:string;
  user: User;
  rooms: Room[];
  code: string;
  invite?: string;
  privateGuest?: boolean;
  members: { name: string; uid: string; blocked: number }[];
};
const root = document.querySelector<HTMLElement>("#lobby")!;
const app = document.querySelector<HTMLElement>("#app")!;
let requested = new URLSearchParams(location.search).get("room");
const secret = location.hash.slice(1);
async function api(action: string, data: object = {}): Promise<Result> {
  const response = await fetch("/api/lobby", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Please try again.");
  return result;
}
function error(e: unknown) {
  const message =
    root.querySelector<HTMLElement>("dialog[open] [role=alert]") ??
    root.querySelector<HTMLElement>(":scope > [role=alert], #auth [role=alert]");
  if (message) message.textContent = e instanceof Error ? e.message : "Could not connect.";
}
function click(el: HTMLElement, fn: () => Promise<void>) {
  el.onclick = () => {
    if (el.hasAttribute("disabled")) return;
    el.setAttribute("disabled", "");
    fn()
      .catch(error)
      .finally(() => el.removeAttribute("disabled"));
  };
}
function button(parent: HTMLElement, label: string, fn: () => Promise<void>, style = "") {
  const b = document.createElement("button");
  b.textContent = label;
  b.className = style;
  parent.append(b);
  click(b, fn);
  return b;
}
function form(id: string, fn: (data: Record<string, FormDataEntryValue>) => Promise<void>) {
  const f = root.querySelector<HTMLFormElement>(id)!;
  f.onsubmit = (e) => {
    e.preventDefault();
    const b = f.querySelector("button")!;
    if (b.disabled) return;
    b.disabled = true;
    fn(Object.fromEntries(new FormData(f)))
      .catch(error)
      .finally(() => (b.disabled = false));
  };
}
const brand = '<a class="brand" href="/"><span>✿</span> Study Buddy</a>';
function login(signup = false) {
  root.className = "welcome";
  root.innerHTML = `<header>${brand}</header><div class="intro"><section><small>SAKURA GROVE</small><h1>Study together.<br>Stay a little longer.</h1><p>Share a quiet desk, a bookshelf and a walk under the blossoms.</p></section>
 <form id="auth" class="paper"><h2>${signup ? "Create your account" : "Welcome back"}</h2><p>${requested ? "Sign in to open your room invite." : "Keep your pet, avatar and focus time with you."}</p>
 <label>Username<input name="name" autocomplete="username" maxlength="18" minlength="3" required pattern="[a-zA-Z0-9_\\-]{3,18}" placeholder="e.g. moonreader"></label>
 <label>Password<input name="password" autocomplete="${signup ? "new" : "current"}-password" type="password" minlength="10" maxlength="128" required placeholder="At least 10 characters"></label>
 <div role="alert"></div><button class="gold">${signup ? "Create account" : "Sign in"}</button><button type="button" class="link">${signup ? "Already registered? Sign in" : "New here? Create account"}</button></form></div>`;
  root.querySelector<HTMLButtonElement>(".link")!.onclick = () => login(!signup);
  form("#auth", async (data) => {
    await api(signup ? "signup" : "login", data);
    await start();
  });
}
function inviteUrl(code: string, invite?: string) {
  return location.origin + "/?room=" + code + (invite ? "#" + invite : "");
}
async function manage(room: Room, action = "manage", uid = "") {
  const result = await api(action, { code: room.code, uid });
  const d = root.querySelector<HTMLDialogElement>("dialog")!;
  d.innerHTML = '<h2></h2><p></p><div role="alert"></div>';
  d.querySelector("h2")!.textContent = room.title;
  d.querySelector("p")!.textContent =
    room.mode === "private"
      ? "Only members and people with the invite link can enter. Blocking someone also replaces the link."
      : "Everyone signed in can join except blocked accounts.";
  if (room.mode === "private") {
    button(
      d,
      "Copy invite",
      async () => {
        await navigator.clipboard.writeText(inviteUrl(room.code, result.invite));
        d.querySelector("p")!.textContent = "Invite copied.";
      },
      "gold",
    );
    button(d, "Replace link", async () => {
      if (confirm("Invalidate the old link? Existing members keep access.")) await manage(room, "rotate");
    });
  }
  for (const m of result.members) {
    const row = document.createElement("div");
    row.className = "member";
    row.textContent = m.name;
    d.append(row);
    button(row, m.blocked ? "Restore" : "Block", async () => {
      if (m.blocked || confirm("Block " + m.name + " from this room?"))
        await manage(room, m.blocked ? "restore" : "block", m.uid);
    });
  }
  button(d,"Delete room",async()=>{
    if(!confirm('Permanently delete “'+room.title+'”? Everyone will be disconnected. The room, its shared books and notes will be deleted. This cannot be undone.')) return;
    await api("delete",{code:room.code});
    d.close();
    await start(false);
  },"delete-room");
  button(
    d,
    "Done",
    async () => {
      d.close();
      await start(false);
    },
    "link",
  );
  if (!d.open) d.showModal();
}
let refresh = 0;
function lobby({ user, rooms }: Result) {
  root.className = "directory";
  root.innerHTML = `<header>${brand}<span class="user"></span><button id="logout">Sign out</button></header>
 <div class="hero"><small>THE STUDY LOBBY</small><h1></h1><p></p></div>
 <div class="columns"><section><div class="heading"><h2>Study rooms</h2><button id="refresh">Refresh</button></div>
 <div id="list"></div></section><aside><form class="paper" id="create"><h2>Make a room</h2>
 <label>Room name<input name="title" required maxlength="48" placeholder="Moonlight study club"></label>
 <label>World<select name="world"><option value="sakura">Sakura · Study cottage</option><option value="night">SIDE B · Tokyo, 199X</option></select></label>
 <label>Who can join?<select name="mode"><option value="private">Private · invite link</option><option value="public">Public · anyone signed in</option></select></label>
 <button class="gold">Create room</button><p>After seven consecutive days empty, a room and its PDFs are permanently deleted. A solo visit counts.</p></form>
 <form class="paper" id="join"><label>Room code or invite link<input name="code" required placeholder="Paste an invite"></label><button>Join room</button></form></aside></div><dialog class="paper"></dialog><div role="alert"></div>`;
  root.querySelector(".user")!.textContent = user.name;
  root.querySelector("h1")!.textContent = "Welcome, " + user.name;
  function summary(rooms: Room[]) {
    root.querySelector(".hero p")!.textContent =
      Math.floor(user.seconds / 60) +
      " focus minutes  ·  " +
      rooms.reduce((n, r) => n + r.online, 0) +
      " online across listed rooms";
  }
  click(root.querySelector("#logout")!, async () => {
    await api("logout");
    localStorage.setItem("study:logout", String(Date.now()));
    location.replace("/");
  });
  click(root.querySelector("#refresh")!, async () => start(false));
  function list(all: Room[]) {
    summary(all);
    const list = root.querySelector("#list")!;
    list.replaceChildren();
    if (!all.length)
      list.textContent = "No public rooms yet. Create the first one or join a friend with an invite.";
    for (const r of all) {
      const card = document.createElement("article");
      list.append(card);
      const label = document.createElement("div");
      card.append(label);
      const sub = document.createElement("small");
      sub.textContent =
        (r.world==="night"?"SIDE B · ":"SAKURA · ") + (r.mine ? "YOURS · " : "") +
        (r.mode === "legacy" ? "UNLISTED" : r.mode.toUpperCase()) +
        "  ·  " +
        r.online +
        " online";
      label.append(sub);
      const title = document.createElement("h3");
      title.textContent = r.title;
      label.append(title);
      const detail = document.createElement("p");
      detail.textContent =
        r.code + (r.online ? "" : "  ·  Expires " + new Date(r.seen + 604800000).toLocaleDateString());
      label.append(detail);
      if (r.mine) button(card, "Manage", async () => manage(r));
      button(
        card,
        "Enter",
        async () => {
          location.href = inviteUrl(r.code);
        },
        "gold",
      );
    }
  }
  list(rooms);
  form("#create", async (data) => {
    const r = await api("create", data);
    location.href = inviteUrl(r.code);
  });
  form("#join", async (data) => {
    const raw = String(data.code).trim();
    const url = raw.includes("?") ? new URL(raw, location.origin) : null;
    const code = url?.searchParams.get("room") || raw;
    await api("join", { code, invite: url?.hash.slice(1) });
    location.href = inviteUrl(code.toUpperCase());
  });
  refresh = window.setInterval(async () => {
    if (document.hidden || root.querySelector("dialog[open]")) return;
    try {
      const state = await api("home");
      if (!state.user) location.reload();
      else list(state.rooms);
    } catch (e) {
      error(e);
    }
  }, 20000);
}
async function start(open = true) {
  clearInterval(refresh);
  const state = await api("home");
  if (!state.user) return login();
  if (new URLSearchParams(location.search).has("duplicate")) {
    history.replaceState(null, "", "/");
    lobby(state);
    error(new Error("You’re already in this room. Close the other tab or leave on your other device before joining here."));
    return;
  }
  if (!requested || !open) return lobby(state);
  let membership: Result;
  try {
    membership = await api("join", { code: requested, invite: secret });
  } catch (e) {
    requested = null;
    history.replaceState(null, "", "/");
    lobby(state);
    error(e);
    return;
  }
  const { user } = state;
  history.replaceState(null, "", "/?room=" + membership.code);
  document.body.dataset.invite = inviteUrl(membership.code, membership.invite);
  document.body.dataset.user = user.id;
  if (membership.privateGuest) {
    document.querySelector("#room-action")!.textContent = "private";
    document.querySelector<HTMLButtonElement>("#room-chip")!.disabled = true;
  }
  localStorage.setItem("cozy-study:name", user.name);
  localStorage.setItem("cozy-study:look", String(user.look));
  localStorage.setItem("cozy-study:pet", user.pet);
  root.hidden = true;
  app.hidden = false;
  if(membership.world==="night"){
    document.body.classList.add("night");
    document.querySelector("#modal")!.classList.add("hidden");
    const {enter}=await import("./night");
    enter(membership.code,user.name,!membership.privateGuest);
  }else await import("./room");
}
window.addEventListener("storage", (e) => {
  if (e.key === "study:logout") location.replace("/");
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
start().catch(error);
