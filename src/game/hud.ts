import { PETS, type Pet } from "../../shared/pets";
import { portrait } from "./art/pets";
import { ROOM_W } from "../../shared/layout";
import type { TimerState } from "../../shared/protocol";
import { characterPreview, LOOKS } from "./art/characters";
import type { NetStatus } from "./net";

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
}

export interface PlateEntry {
  frontSeat?: boolean;
  id: string;
  x: number;
  y: number;
  name: string;
  emote: string | null;
  /** title of the book they're reading, if any (shows 📖) */
  reading: string | null;
  me: boolean;
}

interface Plate {
  root: HTMLDivElement;
  name: HTMLSpanElement;
  bubble: HTMLDivElement;
  position?: string;
  shownName: string;
  shownBubble: string | null;
  shownTitle: string;
  visible: boolean;
}

export class Hud {
  onTimer: (action: "start" | "skip" | "reset") => void = () => {};
  onEmote: (emote: string) => void = () => {};
  onName: (name: string) => void = () => {};
  onPet: (pet: Pet) => void = () => {};
  onPersona: (look: number) => void = () => {};

  private canvas: HTMLCanvasElement | null = null;
  private plates = new Map<string, Plate>();
  private plateLayer = el<HTMLDivElement>("nameplates");

  private dot = el<HTMLElement>("net-dot");
  private roomCode = el<HTMLElement>("room-code");
  private roomAction = el<HTMLElement>("room-action");
  private panel = el<HTMLDivElement>("timer");
  private modeEl = el<HTMLDivElement>("timer-mode");
  private timeEl = el<HTMLDivElement>("timer-time");
  private subEl = el<HTMLDivElement>("timer-sub");
  private hintEl = el<HTMLDivElement>("hint");
  private soundBtn = el<HTMLButtonElement>("sound-btn");
  private nameBtn = el<HTMLButtonElement>("name-btn");
  private startBtn = el<HTMLButtonElement>("start-btn");
  private skipBtn = el<HTMLButtonElement>("skip-btn");
  private stopBtn = el<HTMLButtonElement>("stop-btn");
  private modal = el<HTMLDivElement>("modal");
  private form = el<HTMLFormElement>("name-form");
  private input = el<HTMLInputElement>("name-input");
  private personaBtn = el<HTMLButtonElement>("persona-btn");
  private personaModal = el<HTMLDivElement>("persona-modal");
  private personaGrid = el<HTMLDivElement>("persona-grid");
  private personaDone = el<HTMLButtonElement>("persona-done");
  private personaButtons: HTMLButtonElement[] = [];
  private toastEl = el<HTMLDivElement>("toast");
  private toastTimer: number | null = null;

  private lastHint = "";
  private lastTime = "";
  private lastMode = "";
  private lastSub = "";
  private lastPhaseKey = "";

  constructor() {
    this.startBtn.addEventListener("click", () => this.onTimer("start"));
    this.skipBtn.addEventListener("click", () => this.onTimer("skip"));
    this.stopBtn.addEventListener("click", () => this.onTimer("reset"));

    document.querySelectorAll<HTMLButtonElement>(".emote").forEach((btn) => {
      btn.addEventListener("click", () => {
        const e = btn.dataset.emote;
        if (e) this.onEmote(e);
      });
    });

    el<HTMLButtonElement>("room-chip").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(document.body.dataset.invite || location.href);
        this.roomAction.textContent = "copied!";
      } catch {
        this.roomAction.textContent = "copy failed";
      }
      setTimeout(() => {
        this.roomAction.textContent = "copy invite";
      }, 1400);
    });

    this.soundBtn.addEventListener("click", () => {
      const muted = document.body.dataset.muted === "1";
      document.body.dataset.muted = muted ? "0" : "1";
      this.soundBtn.textContent = muted ? "sound on" : "sound off";
      this.onSoundToggled?.(!muted);
    });

    this.nameBtn.addEventListener("click", () => location.assign("/"));

    this.buildPersonaGrid();
    const pets = el<HTMLDivElement>("pet-grid");
    const looksTab = el<HTMLButtonElement>("looks-tab");
    const petsTab = el<HTMLButtonElement>("pets-tab");
    const switchPicker = (showPets: boolean) => {
      pets.hidden = !showPets;
      this.personaGrid.hidden = showPets;
      petsTab.setAttribute("aria-pressed", String(showPets));
      looksTab.setAttribute("aria-pressed", String(!showPets));
      el("picker-title").textContent = showPets ? "choose your companion" : "choose your persona";
    };
    looksTab.onclick = () => switchPicker(false);
    petsTab.onclick = () => switchPicker(true);
    for (const pet of PETS) {
      const button = document.createElement("button");
      button.className = "persona-option";
      button.dataset.pet = pet;
      const label = document.createElement("span");
      label.textContent = pet;
      button.append(portrait(pet), label);
      button.onclick = () => {
        this.setPet(pet);
        this.onPet(pet);
      };
      pets.append(button);
    }
    this.personaBtn.addEventListener("click", () => {
      const active = document.activeElement;
      if (active instanceof HTMLElement) active.blur();
      this.personaModal.classList.remove("hidden");
    });
    this.personaDone.addEventListener("click", () => this.hidePersona());
    this.personaModal.addEventListener("click", (ev) => {
      if (ev.target === this.personaModal) this.hidePersona();
    });

    this.form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const name = this.input.value.trim().slice(0, 18);
      if (!name) {
        this.input.focus();
        return;
      }
      this.onName(name);
    });
  }

  onSoundToggled: ((muted: boolean) => void) | null = null;

  setCanvas(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  setStatus(status: NetStatus) {
    this.dot.classList.toggle("online", status === "online");
    this.dot.classList.toggle("offline", status === "offline");
    document.getElementById("room-chip")?.setAttribute("data-status", status);
  }

  setRoom(code: string) {
    this.roomCode.textContent = code;
  }

  setSoundMuted(muted: boolean) {
    this.soundBtn.textContent = muted ? "sound off" : "sound on";
  }

  setSelfName(name: string) {
    this.nameBtn.textContent = "← Lobby · " + name.slice(0, 10);
  }

  setHint(text: string) {
    if (text === this.lastHint) return;
    this.lastHint = text;
    this.hintEl.textContent = text;
  }

  /** small transient notice at the top-middle of the screen */
  toast(text: string, ms = 3200) {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove("show");
    void this.toastEl.offsetWidth; // restart the slide-in
    this.toastEl.classList.add("show");
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove("show");
      this.toastTimer = null;
    }, ms);
  }

  setTimer(timer: TimerState, offsetMs: number, seatedCount: number) {
    const now = Date.now() + offsetMs;
    const remaining = timer.running ? Math.max(0, timer.endsAt - now) : timer.remaining;
    const totalSec = Math.ceil(remaining / 1000);
    const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const ss = String(totalSec % 60).padStart(2, "0");
    const time = `${mm}:${ss}`;

    const live = timer.running || timer.paused;
    const mode = timer.running
      ? timer.mode === "focus"
        ? "focusing"
        : "on a break"
      : timer.paused
        ? timer.mode === "focus"
          ? "paused"
          : "break paused"
        : "ready to focus";
    const sub = timer.paused
      ? "paused · sit down to continue"
      : `${seatedCount || "nobody"} seated across both areas`;

    if (time !== this.lastTime) {
      this.lastTime = time;
      this.timeEl.textContent = time;
    }
    if (mode !== this.lastMode) {
      this.lastMode = mode;
      this.modeEl.textContent = mode;
    }
    if (sub !== this.lastSub) {
      this.lastSub = sub;
      this.subEl.textContent = sub;
    }

    const key = `${timer.running}-${timer.paused}-${timer.mode}`;
    if (key !== this.lastPhaseKey) {
      this.lastPhaseKey = key;
      this.panel.classList.toggle("focus", live && timer.mode === "focus");
      this.panel.classList.toggle("break", live && timer.mode === "break");
      this.panel.classList.toggle("paused", timer.paused);
      this.startBtn.classList.toggle("hidden", timer.running);
      this.startBtn.textContent = timer.paused
        ? timer.mode === "break"
          ? "resume break"
          : "resume focus"
        : "start focus";
      this.skipBtn.classList.toggle("hidden", !live);
      this.stopBtn.classList.toggle("hidden", !live);
      this.skipBtn.textContent =
        timer.mode === "break" ? (timer.paused ? "end break" : "skip break") : "skip to break";
    }
  }

  /* ---------------- persona picker ---------------- */

  private buildPersonaGrid() {
    LOOKS.forEach((look, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "persona-option";
      btn.dataset.look = String(i);
      btn.title = look.name;
      const img = document.createElement("img");
      img.src = characterPreview(i);
      img.alt = look.name;
      img.draggable = false;
      const label = document.createElement("span");
      label.textContent = look.name;
      btn.append(img, label);
      btn.addEventListener("click", () => {
        this.setPersona(i);
        this.onPersona(i);
      });
      this.personaGrid.appendChild(btn);
      this.personaButtons.push(btn);
    });
  }

  setPet(pet: Pet) {
    document.querySelectorAll<HTMLButtonElement>("[data-pet]").forEach(button => {
      const selected = button.dataset.pet === pet;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  setPersona(look: number) {
    this.personaButtons.forEach((btn, i) => btn.classList.toggle("selected", i === look));
  }

  hidePersona() {
    this.personaModal.classList.add("hidden");
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  }

  get personaOpen() {
    return !this.personaModal.classList.contains("hidden");
  }

  /* ---------------- enter / name modal ---------------- */

  showModal(prefill = "") {
    this.input.value = prefill;
    this.modal.classList.remove("hidden");
    setTimeout(() => {
      this.input.focus();
      this.input.select();
    }, 40);
  }

  hideModal() {
    this.modal.classList.add("hidden");
    this.input.blur();
  }

  get modalOpen() {
    return !this.modal.classList.contains("hidden");
  }

  /* ---------------- floating nameplates + emotes ---------------- */

  private messages=new Map<string,{text:string;until:number}>();
  chat(id:string,text:string){this.messages.set(id,{text,until:performance.now()+6500})}
  updatePlates(entries: PlateEntry[]) {
    const now=performance.now();
    for(const [id,m] of this.messages)if(m.until<=now)this.messages.delete(id);
    const canvas = this.canvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scale = rect.width / ROOM_W;

    const seen = new Set<string>();
    for (const e of entries) {
      seen.add(e.id);
      let plate = this.plates.get(e.id);
      if (!plate) {
        const root = document.createElement("div");
        root.className = "plate" + (e.me ? " me" : "");
        const bubble = document.createElement("div");
        bubble.className = "bubble empty";
        const name = document.createElement("span");
        name.className = "name";
        root.append(bubble, name);
        this.plateLayer.appendChild(root);
        plate = { root, name, bubble, shownName: "", shownBubble: null, shownTitle: "", visible: true };
        this.plates.set(e.id, plate);
      }

      if (plate.shownName !== e.name) {
        plate.shownName = e.name;
        plate.name.textContent = e.name;
      }
      // an emote wins for its four seconds; otherwise reading shows a steady 📖
      const speech=this.messages.get(e.id)?.text;
      plate.bubble.classList.toggle("speech",!!speech);
      const bubbleText = speech ?? e.emote ?? (e.reading ? "📖" : null);
      const bubbleTitle = e.reading ? `reading “${e.reading}”` : "";
      if (plate.shownBubble !== bubbleText) {
        plate.shownBubble = bubbleText;
        plate.bubble.classList.toggle("reading", !e.emote && !!e.reading);
        if (bubbleText) {
          plate.bubble.textContent = bubbleText;
          plate.bubble.classList.remove("empty");
          requestAnimationFrame(() => plate.bubble.classList.add("show"));
        } else {
          plate.bubble.classList.remove("show");
          window.setTimeout(() => {
            if (plate.shownBubble === null) plate.bubble.classList.add("empty");
          }, 220);
        }
      }
      if (plate.shownTitle !== bubbleTitle) {
        plate.shownTitle = bubbleTitle;
        if (bubbleTitle) plate.bubble.title = bubbleTitle;
        else plate.bubble.removeAttribute("title");
      }

      // the local player only shows a plate when they are emoting or reading
      const visible = !e.me || !!bubbleText;
      if (visible !== plate.visible) {
        plate.visible = visible;
        plate.root.style.display = visible ? "" : "none";
      }
      if (!visible) continue;

      const center=rect.left+e.x*scale;
      const sx = speech?Math.max(112,Math.min(window.innerWidth-112,center)):center;
      const byChair = !!e.frontSeat && !speech && !e.emote;
      plate.root.classList.toggle("by-chair", byChair);
      const sy = rect.top + (e.y + (byChair ? 8 : -25)) * scale;
      const position = `translate(${Math.round(sx)}px, ${Math.round(sy)}px) translate(-50%, -100%)`;
      if (plate.position !== position) {
        plate.root.style.transform = position;
        plate.position = position;
      }
    }

    for (const [id, plate] of this.plates) {
      if (!seen.has(id)) {
        plate.root.remove();
        this.plates.delete(id);
      }
    }
  }
}
