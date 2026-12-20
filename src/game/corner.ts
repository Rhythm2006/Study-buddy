import { installMotion } from "./motion";
import { groveImage } from "./art/grove";
import type Phaser from "phaser";
import type { Net } from "./net";
import type { Ambience } from "./audio";
import type { Snapshot } from "../../shared/protocol";
import { themes, climate, type Gift, type Delivery } from "../../shared/home";
import { tracks, presets } from "./sounds";
import { SEATS } from "../../shared/layout";

type Memory = { kind: string; body: string; date: string; pending?: boolean };
export class Corner {
  panel = document.createElement("dialog");
  snapshot?: Snapshot;
  petName = localStorage.getItem("cozy:petName") || "";
  mug = Number(localStorage.getItem("cozy:mug"));
  key: string;
  memories: Memory[];
  seat: number;
  net: Net;
  toast: (s: string) => void;
  constructor(scene: Phaser.Scene, room: string, net: Net, audio: Ambience, toast: (s: string) => void) {
    this.net = net;
    this.toast = toast;
    this.key = "cozy:album:" + document.body.dataset.user + ":" + room;
    this.seat = Number(localStorage.getItem(this.key + ":seat") ?? -1);
    this.memories = JSON.parse(localStorage.getItem(this.key) || "[]");
    this.panel.id = "corner";
    this.panel.innerHTML = `
 <header><strong>Cozy corner</strong><button id="finish" aria-label="Close">×</button></header>
 <nav></nav>
 <section><small id="sky"></small>
 <label>Garden animations<select id="motion"><option value="auto">System</option><option value="full">Full</option><option value="light">Light · slower laptops</option><option value="still">Reduced motion</option></select></label>
 <label>Pet name<input maxlength="16" id="pet-name" placeholder="Name your companion"></label>
 <label>Favourite mug<select id="mug"><option>Honey</option><option>Mint</option><option>Berry</option><option>Bluebell</option></select></label>
 <label>Favourite chair<select id="chair"><option value="-1">No preference</option>${SEATS.map((_, i) => `<option value="${i}">${["North left", "North middle", "North right", "South left", "South middle", "South right", "West", "East"][i]}</option>`).join("")}</select></label>
 <small>Your chair glows when free. Walk over and press E.</small>
 <h3>Indoor décor · shared / Sakura · personal</h3><div id="themes"></div>
 <small>Choose sakura to study under the cherry tree. Amber, rose and pine bring everyone indoors.</small>
 </section>
 <section hidden><label>Send to<select id="who"></select></label>
 <div id="gifts"></div><small>Stand close to share a blanket. Click any pet in the room to give it a heart.</small>
 <input id="letter" maxlength="120" placeholder="Write a kind message…" aria-label="Message">
 <div id="mail"></div><small>Sticky notes appear during a break. Postcards arrive right away. Only the recipient gets your message.</small></section>
 <section hidden><div id="presets"></div><div id="mix"></div><small>Saved on this device. Use the sound button to unmute.</small></section>
 <section hidden><button id="photo">Take room photo</button><small>Last 12 memories on this device · photos include the room and avatars</small><div id="album"></div></section>
 <footer role="status"></footer>`;
    document.body.append(this.panel);
    installMotion(this.panel.querySelector<HTMLSelectElement>("#motion")!);
    const get = <T extends HTMLElement = HTMLElement>(id: string) => this.panel.querySelector<T>("#" + id)!;
    const button = (host: HTMLElement, label: string, click: () => void) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.onclick = click;
      host.append(b);
      return b;
    };
    const nav = this.panel.querySelector("nav")!;
    ["Home", "Friends", "Sounds", "Album"].forEach((name, i) =>
      button(nav, name, () => {
        this.panel.querySelectorAll("section").forEach((s, j) => (s.hidden = i !== j));
        nav.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
        this.status("");
        this.album();
      }),
    );
    const input = get<HTMLInputElement>("pet-name");
    input.value = this.petName;
    input.onchange = () => {
      this.petName = input.value.trim();
      localStorage.setItem("cozy:petName", this.petName);
      net.personalize(this.petName, this.mug);
    };
    const mug = get<HTMLSelectElement>("mug");
    mug.selectedIndex = this.mug;
    mug.onchange = () => {
      this.mug = mug.selectedIndex;
      localStorage.setItem("cozy:mug", String(this.mug));
      net.personalize(this.petName, this.mug);
    };
    const chair = get<HTMLSelectElement>("chair");
    chair.value = String(this.seat);
    chair.onchange = () => {
      this.seat = Number(chair.value);
      localStorage.setItem(this.key + ":seat", chair.value);
    };
    net.personalize(this.petName, this.mug);
    for (const theme of themes) {
      const choice = button(get("themes"), theme, () => {
        if (!net.send({ t: "decorate", theme })) this.status("Connect to change the room");
      });
      if (theme === "sakura") {
        choice.id = "sakura";
        choice.style.backgroundImage = `linear-gradient(90deg, #1e1228cb, transparent),url("${groveImage.src}")`;
      }
    }
    let sentAt = 0;
    const letter = get<HTMLInputElement>("letter");
    for (const [kind, label] of Object.entries({
      drink: "☕ Warm drink",
      firefly: "✧ Firefly",
      blanket: "Blanket",
      pet: "Pet their pal",
      note: "Sticky note",
      postcard: "Postcard",
    })) {
      const mail = kind === "note" || kind === "postcard";
      button(get(mail ? "mail" : "gifts"), label, () => {
        const to = get<HTMLSelectElement>("who").value;
        const player = this.snapshot?.players.find((p) => p.id === to),
          me = this.snapshot?.players.find((p) => p.id === this.snapshot?.you);
        if (!player || !me) return this.status("Invite a friend to join the room first");
        if (kind === "pet" && player.pet === "none") return this.status("They have no pet with them");
        if (kind === "blanket" && Math.hypot(me.x - player.x, me.y - player.y) > 45)
          return this.status("Move a little closer first");
        if (mail && !letter.value.trim()) return this.status("Write a message first");
        if (Date.now() - sentAt < 1000) return this.status("Give it a moment before sending again");
        if (net.send({ t: "gift", kind: kind as Gift, to, text: mail ? letter.value.trim() : "" })) {
          sentAt = Date.now();
          if (mail) letter.value = "";
          this.status("Sent to " + player.name);
        } else this.status("Waiting for a connection");
      });
    }
    const sliders = tracks.map((name, i) => {
      const row = document.createElement("label");
      row.textContent = name;
      const slider = document.createElement("input");
      slider.type = "range";
      slider.value = String(audio.mix.levels[i]);
      slider.oninput = () => {
        audio.mix.set(i, Number(slider.value));
        void audio.start();
      };
      row.append(slider);
      get("mix").append(row);
      return slider;
    });
    for (const [name, levels] of Object.entries(presets))
      button(get("presets"), name, () => {
        levels.forEach((v, i) => {
          sliders[i].value = String(v);
          audio.mix.set(i, v);
        });
        void audio.start();
        this.status(name + " saved");
      });
    get("photo").onclick = () =>
      scene.game.renderer.snapshot((image) => {
        if (image instanceof HTMLImageElement) {
          const thumb = document.createElement("canvas");
          thumb.width = 320;
          thumb.height = 180;
          const ctx = thumb.getContext("2d")!;
          if (this.snapshot?.home.theme === "sakura" && groveImage.naturalWidth) {
            ctx.drawImage(groveImage, 0, 0, 320, 180);
          }
          ctx.drawImage(image, 0, 0, 320, 180);
          this.remember("Photo", thumb.toDataURL());
          this.album();
        }
      });
    get("finish").onclick = () => this.panel.close();
    document.getElementById("cozy-open")!.onclick = () => {
      this.panel.showModal();
      nav.querySelector("button")!.click();
      this.refresh();
    };
  }
  status(s: string) {
    this.panel.querySelector("footer")!.textContent = s;
  }
  refresh() {
    const s = this.snapshot;
    if (!s || !this.panel.open) return;
    const outside = s.home.theme === "sakura";
    const chair = this.panel.querySelector<HTMLSelectElement>("#chair")!;
    if (chair.dataset.theme !== s.home.theme) {
      chair.dataset.theme = s.home.theme;
      while (chair.options.length > SEATS.length + 1) chair.remove(chair.options.length - 1);
      if (outside) for (let i = 8; i < 14; i++) chair.add(new Option("", String(i)));
      chair.value = String(this.seat);
      Array.from(chair.options).slice(1).forEach((option,i)=>{
        option.dataset.indoor ??= option.text;
        option.text = outside ? (i < 3 ? "Bench " + (i + 1) : i < 8 ? "Grass " + (i - 2) : i < 11 ? "Lotus dock " + (i - 7) : "Koi dock " + (i - 10)) : option.dataset.indoor;
      });
    }
    const { hour, weather } = climate(s.now, s.home.offset ?? 0);
    this.panel.querySelector("#sky")!.textContent =
      `${Math.floor(hour)}:${String(Math.floor(hour * 60) % 60).padStart(2, "0")} · ${outside ? "cherry grove" : weather} · ${s.home.minutes} focus minutes together`;
    this.panel
      .querySelectorAll("#themes button")
      .forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === s.home.theme)));
    const select = this.panel.querySelector<HTMLSelectElement>("#who")!;
    const friends = s.players.filter((p) => p.id !== s.you);
    const signature = JSON.stringify(friends.map((p) => [p.id, p.name, p.petName]));
    if (select.dataset.list !== signature) {
      select.dataset.list = signature;
      const prev = select.value;
      select.replaceChildren(
        ...friends.map((p) => new Option(p.name + (p.petName ? " · " + p.petName : ""), p.id)),
      );
      if (!friends.length) select.add(new Option("No friends here yet", ""));
      if (friends.some((p) => p.id === prev)) select.value = prev;
    }
  }
  receive(d: Delivery) {
    const pending = d.kind === "note" && this.snapshot?.timer.mode !== "break";
    this.remember((d.kind === "note" ? "Note" : "Postcard") + " from " + d.by, d.text, pending);
    if (!pending) {
      this.toast("New mail in Cozy corner · Album");
      this.album();
    }
  }
  reveal() {
    if (!this.memories.some((m) => m.pending)) return;
    this.memories.forEach((m) => (m.pending = false));
    this.save();
    this.album();
    this.toast("A note is waiting in Cozy corner · Album");
  }
  remember(kind: string, body: string, pending = false) {
    this.memories.unshift({ kind, body, pending, date: new Date().toLocaleString() });
    this.memories = this.memories.slice(0, 12);
    this.save();
  }
  save() {
    try {
      localStorage.setItem(this.key, JSON.stringify(this.memories));
    } catch {
      this.status("Storage full · saved for this visit only");
    }
  }
  album() {
    const album = this.panel.querySelector("#album")!;
    album.replaceChildren();
    for (const m of this.memories.filter((m) => !m.pending)) {
      const row = document.createElement("article");
      row.textContent = m.kind + " · " + m.date;
      if (m.kind === "Photo") {
        const img = new Image();
        img.src = m.body;
        img.alt = "Room memory";
        row.append(img);
      } else {
        const p = document.createElement("p");
        p.textContent = m.body;
        row.append(p);
      }
      album.append(row);
    }
  }
}
