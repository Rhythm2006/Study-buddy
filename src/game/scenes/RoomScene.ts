import { Rituals } from "../rituals";
import { reducedMotion } from "../motion";
import { GamePanel } from "../games";
import { groveImage } from "../art/grove";
import { activityAt, ROOM_GATE, TRAIL, groveBlocked, GROVE_BOUNDS, GROVE_SEATS } from "../../../shared/layout";

import { Life } from "../life";
import { Companion } from "../art/pets";
import { petChoice, type Pet } from "../../../shared/pets";
import Phaser from "phaser";
import {
  BLOCKERS,
  BOOKSHELF,
  EMOTES,
  ROOM_H,
  ROOM_W,
  SEATS,
  WALK_BOUNDS,
  type Dir,
} from "../../../shared/layout";
import type { PlayerState, Snapshot, TimerState } from "../../../shared/protocol";
import {
  flipTimer,
  idleTimer,
  pauseTimer,
  startOrResume,
} from "../../../shared/timer";
import { buildRoomTextures, MUG_SPOTS, TABLE_ORIGIN } from "../art/room";
import { buildCharacterTexture, charFrame, LOOKS } from "../art/characters";
import { Ambience } from "../audio";
import { Hud } from "../hud";
import { Net } from "../net";
import { Reader } from "../reader";
import { resolveRoom } from "../room-code";
import { Shelf, type ShelfBook } from "../shelf";

const NAME_KEY = "cozy-study:name";
const LOOK_KEY = "cozy-study:look";
const MUTE_KEY = "cozy-study:muted";

const WALK_SPEED = 58;

const MOTE_COUNT = 26;
const EMOTE_MS = 4000;

interface Remote {
  companion: Companion;
  pet: Pet;
  id: string;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  name: string;
  look: number;
  dir: Dir;
  /** rendered position */
  rx: number;
  ry: number;
  /** target position from the server */
  tx: number;
  ty: number;
  moving: boolean;
  phase: number;
  seat: number | null;
  emote: string | null;
  reading: string | null;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
}

export class RoomScene extends Phaser.Scene {
  private hud!: Hud;
  private life!: Life;
  private net = new Net();
  private rituals=new Rituals(this.net);
  private pins: Phaser.GameObjects.Rectangle[]=[];
  private pondSeat(){
    return this.outside && this.me.seat!==null && this.me.seat>=SEATS.length;
  }
  private games!: GamePanel;
  private audio = new Ambience();

  private room = "";
  private playerName = "";
  private look = 0;
  private pet = petChoice(localStorage.getItem("cozy-study:pet"));
  private companion = new Companion(this);

  private me = {
    id: "",
    x: 160,
    y: 164,
    dir: "up" as Dir,
    moving: false,
    seat: null as number | null,
    anim: 0,
  };
  private meEmote: string | null = null;
  private meEmoteAt = 0;
  /** title of the book the local reader currently has open, or null */
  private readingTitle: string | null = null;
  private shelf!: Shelf;
  private reader!: Reader;
  private pdfButton = document.getElementById("private-pdf")!;
  private atTable() {
    return !this.outside && this.me.seat !== null && this.seats[this.me.seat] === this.me.id;
  }
  private shelfOutline!: Phaser.GameObjects.Rectangle;
  private shelfHover = false;
  private meSprite!: Phaser.GameObjects.Sprite;
  private meShadow!: Phaser.GameObjects.Image;

  private remotes = new Map<string, Remote>();
  private seats: (string | null)[] = SEATS.map(() => null);
  private seatedCount = 0;

  private timer: TimerState = idleTimer();
  private offset = 0;
  private prevTimer: TimerState = idleTimer();
  private washTarget = 0;
  private washColour = 0xffb060;

  private pendingSeatUntil = 0;
  private lastSent = { x: 0, y: 0, dir: "up" as Dir, moving: false, at: 0 };

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  private indoors: Phaser.GameObjects.GameObject[] = [];
  private groveVisible = false;
  private outside = false;
  private get layout() {
    return this.outside ? GROVE_SEATS : SEATS;
  }

  private mugs: Phaser.GameObjects.Image[] = [];
  private motes!: Phaser.GameObjects.Graphics;
  private moteData: Mote[] = [];
  private wash!: Phaser.GameObjects.Rectangle;

  create() {
    // debug handle (`window.__room` in DevTools) — also used by end-to-end checks
    (window as unknown as { __room?: RoomScene }).__room = this;
    this.room = resolveRoom();
    const { bulbs } = buildRoomTextures(this);

    this.add.image(0, 0, "room-bg").setOrigin(0, 0).setDepth(0);

    const board=this.add.rectangle(181,38,40,26,0x552d30).setInteractive({useHandCursor:true});
    this.add.rectangle(181,38,36,22,0xbf8255);
    this.add.rectangle(181,38,34,20,0x985935);
    for(let i=0;i<8;i++){
      const x=169+8*(i%4),y=i<4?33:42;
      this.pins.push(this.add.rectangle(x,y,6,7,0x81472e));
      this.add.rectangle(x,y-3,2,2,0xe37964);
    }
    board.on("pointerdown",()=>{if(!this.outside&&!this.typing())this.rituals.goals()});
    /* ---------------- furniture ---------------- */
    this.add.image(TABLE_ORIGIN.x, TABLE_ORIGIN.y, "table").setOrigin(0, 0).setDepth(140);

    for (let i = 0; i < SEATS.length; i++) {
      const spot = MUG_SPOTS[i];
      this.mugs.push(
        this.add.image(spot.x, spot.y, "mug").setOrigin(0, 0).setDepth(141).setVisible(false),
      );
    }
    this.add.image(156, 111, "candle").setOrigin(0, 0).setDepth(142);
    const candleGlow = this.add
      .image(160, 115, "glow-soft")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(143)
      .setAlpha(0.5)
      .setScale(0.55);
    this.tweens.add({
      targets: candleGlow,
      alpha: { from: 0.4, to: 0.64 },
      duration: 640,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    // chair backs: top row sits behind the table, bottom row in front of sitters
    SEATS.forEach((seat, i) => {
      if (i < 3) {
        this.add.image(seat.x - 7, seat.y - 12, "chair").setOrigin(0, 0).setDepth(101);
      } else if (i < 6) {
        this.add.image(seat.x - 7, seat.y, "chair").setOrigin(0, 0).setDepth(159);
      } else {
        this.add.image(seat.x - 7, seat.y - 11, "chair").setOrigin(0, 0).setDepth(123);
      }
    });

    this.add.image(17, 108, "plant").setOrigin(0, 0).setDepth(142);
    this.add.image(282, 98, "lamp").setOrigin(0, 0).setDepth(152);

    const lampGlow = this.add
      .image(294, 110, "glow-warm")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(145)
      .setAlpha(0.55);
    this.tweens.add({
      targets: lampGlow,
      alpha: { from: 0.5, to: 0.66 },
      duration: 2600,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    this.add
      .image(68, 32, "glow-cool")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(15)
      .setAlpha(0.16)
      .setScale(0.9);

    bulbs.forEach((b, i) => {
      const g = this.add
        .image(b.x, b.y, "glow-soft")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(30)
        .setAlpha(0.24)
        .setScale(0.28);
      this.tweens.add({
        targets: g,
        alpha: { from: 0.1, to: 0.4 },
        duration: 1400 + (i % 5) * 380,
        yoyo: true,
        repeat: -1,
        delay: (i * 173) % 900,
        ease: "Sine.easeInOut",
      });
    });

    // interactive bookshelf hotspot (click or walk up and press E)
    this.shelfOutline = this.add
      .rectangle(
        BOOKSHELF.x + BOOKSHELF.w / 2,
        BOOKSHELF.y + BOOKSHELF.h / 2,
        BOOKSHELF.w + 2,
        BOOKSHELF.h + 2,
        0xffd9a0,
        0,
      )
      .setStrokeStyle(1, 0xffd9a0, 0)
      .setDepth(28)
      .setInteractive({ useHandCursor: true });
    this.shelfOutline.on("pointerover", () => {
      if (!this.typing()) this.shelfHover = true;
    });
    this.shelfOutline.on("pointerout", () => {
      this.shelfHover = false;
    });
    this.shelfOutline.on("pointerdown", () => {
      if (this.typing()) return;
      this.shelfHover = false;
      this.shelf.open();
    });

    // the cat loafing by the lamp
    const cat = this.add.image(241, 162, "cat").setOrigin(0.5, 1).setDepth(162);
    this.tweens.add({
      targets: cat,
      scaleY: { from: 1, to: 1.05 },
      duration: 1900,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    /* ---------------- weather + dust ---------------- */
    this.motes = this.add.graphics().setDepth(850).setBlendMode(Phaser.BlendModes.ADD);
    for (let i = 0; i < MOTE_COUNT; i++) {
      this.moteData.push({
        x: 16 + Math.random() * 288,
        y: 68 + Math.random() * 106,
        vx: (Math.random() - 0.5) * 4,
        vy: -1.5 - Math.random() * 3.5,
        phase: Math.random() * Math.PI * 2,
        speed: 0.35 + Math.random() * 0.7,
      });
    }

    this.wash = this.add
      .rectangle(ROOM_W / 2, ROOM_H / 2, ROOM_W, ROOM_H, 0xffb060, 1)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(870);

    this.add.image(0, 0, "vignette").setOrigin(0, 0).setDepth(880);

    // All objects built so far belong to the indoor scene.
    this.indoors = this.children.getChildren().slice();
    this.game.canvas.style.backgroundSize = "100% 100%";
    document.getElementById("grove-books")!.onclick = () => {
      if (!this.typing()) this.shelf.open();
    };

    /* ---------------- local player ---------------- */
    this.playerName = (localStorage.getItem(NAME_KEY) ?? "").slice(0, 18);
    const savedLook = localStorage.getItem(LOOK_KEY);
    this.look =
      savedLook === null
        ? Math.floor(Math.random() * LOOKS.length)
        : Math.abs(parseInt(savedLook, 10) || 0) % LOOKS.length;
    if (savedLook === null) localStorage.setItem(LOOK_KEY, String(this.look));

    const meKey = buildCharacterTexture(this, this.look);
    this.meShadow = this.add.image(this.me.x, this.me.y - 1, "shadow").setDepth(this.me.y - 0.5);
    this.meSprite = this.add.sprite(this.me.x, this.me.y, meKey, 0).setOrigin(0.5, 1).setDepth(this.me.y);

    /* ---------------- input ---------------- */
    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.keys = kb.addKeys({
      up: "W",
      down: "S",
      left: "A",
      right: "D",
      sit: "E",
      space: "SPACE",
      one: "ONE",
      two: "TWO",
      three: "THREE",
      four: "FOUR",
    }, false) as Record<string, Phaser.Input.Keyboard.Key>;
    // Never preventDefault() on window keydown — otherwise Phaser swallows
    // w, a, s, d, e, space, 1-4 and arrow keys inside inputs and note boxes.
    kb.clearCaptures();

    /* ---------------- HUD + audio ---------------- */
    this.hud = new Hud();
    this.hud.setCanvas(this.game.canvas);
    this.hud.setRoom(this.room);
    this.hud.setSelfName(this.playerName || "you");

    const muted = localStorage.getItem(MUTE_KEY) === "1";
    document.body.dataset.muted=muted?"1":"0";
    this.audio.setMuted(muted);
    this.hud.setSoundMuted(muted);
    this.hud.onSoundToggled = (m) => {
      this.audio.setMuted(m);
      localStorage.setItem(MUTE_KEY, m ? "1" : "0");
      if (!m) void this.audio.start();
    };

    this.hud.onEmote = (e) => this.doEmote(e);
    this.hud.onTimer = (a) => this.doAction(a);
    this.hud.onName = (name) => this.setName(name);
    this.hud.onPersona = (look) => this.applyLook(look);
    this.hud.setPersona(this.look);
    this.hud.setPet(this.pet);
    this.hud.onPet = pet => {
      this.pet = pet;
      localStorage.setItem("cozy-study:pet", pet);
      this.net.setHello(this.playerName || "someone", this.look, pet);
    };

    /* ---------------- bookshelf + reader ---------------- */
    this.reader = new Reader();
    const picker = document.querySelector<HTMLInputElement>("#private-file")!;
    const chooseFile = () => {
      if (this.atTable() && !this.typing()) picker.click();
    };
    this.pdfButton.onclick = chooseFile;
    // Open the file picker during the trusted key event, before the next game frame.
    const pickKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "p" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) chooseFile();
    };
    window.addEventListener("keydown", pickKey);
    this.events.once("shutdown", () => window.removeEventListener("keydown", pickKey));
    picker.onchange = () => {
      const file = picker.files?.[0];
      picker.value = "";
      if (!file || !this.atTable() || this.typing()) return;
      if (!file.size || !/\.pdf$/i.test(file.name)) {
        this.hud.toast("Choose a non-empty PDF file.");
        return;
      }
      void this.reader.openLocal(file);
    };
    this.reader.onReadStart = (title) => {
      this.readingTitle = title;
      this.net.send({ t: "reading", title });
    };
    this.reader.onReadEnd = () => {
      if (this.readingTitle === null) return;
      this.readingTitle = null;
      this.net.send({ t: "reading", title: null });
    };
    this.reader.onPageTurn = () => this.audio.blip();
    this.shelf = new Shelf({
      room: this.room,
      playerName: () => this.playerName || "someone",
      look: () => this.look,
      canRead: () => this.timer.mode === "break",
      openReader: (book) => this.openBook(book),
      toast: (text) => this.hud.toast(text),
    });

    const wake = () => void this.audio.start();
    this.input.once("pointerdown", wake);
    kb.once("keydown", wake);

    // discrete actions listen to keydown so quick taps are never dropped between frames
    kb.on("keydown-F", (ev: KeyboardEvent) => {
      if (!ev.repeat && !this.typing() && this.outside && this.me.seat !== null && this.me.seat >= SEATS.length)
        this.doEmote("🐟");
    });
    kb.on("keydown-E", (ev: KeyboardEvent) => {
      if (ev.repeat || this.typing()) return;
      if (this.me.seat !== null) this.standUp();
      else if (this.nearGate()) this.travel();
      else if (this.nearBookshelf() && this.nearestFreeSeat() === -1) this.shelf.open();
      else this.trySit();
    });
    kb.on("keydown-SPACE", (ev: KeyboardEvent) => {
      if (ev.repeat || this.typing()) return;
      if (!this.timer.running) this.doAction("start");
    });
    (["ONE", "TWO", "THREE", "FOUR"] as const).forEach((code, i) => {
      kb.on(`keydown-${code}`, (ev: KeyboardEvent) => {
        if (ev.repeat || this.typing()) return;
        this.doEmote(EMOTES[i]);
      });
    });

    /* ---------------- network ---------------- */
    this.hud.setStatus("connecting");
    this.life = new Life(this,this.room,this.net,this.audio,text=>this.hud.toast(text));
    this.life.wave=()=>this.doEmote("👋");
    this.companion.onPet = () => this.petFriend(this.me.id);
    this.net.onStatus = (s) => this.hud.setStatus(s);
    this.games = new GamePanel(this.net);
    this.life.activities=this.games;
    this.activity.onclick=()=>this.pondSeat()?this.rituals.music():this.openActivity();
    kb.on("keydown-G",()=>{if(!this.typing()&&!this.outside)this.rituals.goals()});
    kb.on("keydown-M",()=>{if(!this.typing()&&this.pondSeat())this.rituals.music()});
    kb.on("keydown-C",()=>{if(!this.outside)this.openActivity()});
    kb.on("keydown-T",()=>{if(this.outside)this.openActivity()});
    const form=document.getElementById("nearby")!;
    const input=document.querySelector<HTMLInputElement>("#say")!;
    const closeChat=()=>{form.hidden=true;input.value="";input.blur()};
    const chat=()=>{if(!this.typing()){form.hidden=false;input.focus()}};
    document.getElementById("chat-open")!.onclick=chat;
    document.getElementById("dismiss-chat")!.onclick=closeChat;
    window.addEventListener("keydown",e=>{if(e.key==="Enter" && !e.repeat && !this.typing() && !(e.target instanceof HTMLButtonElement)){e.preventDefault();chat()}});
    form.onkeydown=e=>{e.stopPropagation();if(e.key==="Escape")closeChat()};
    form.onsubmit=e=>{e.preventDefault();if(input.value.trim())this.net.send({t:"chat",text:input.value});closeChat()};
    this.net.onChat=(id,text)=>this.hud.chat(id,text);
    document.getElementById("gate")!.onclick = () => this.travel();
    this.net.onPositions = ({moves}) => {
      for (const [id,x,y,dir,moving] of moves) {
        const p=this.livePlayers.get(id);
        if (!p || p.seat !== null) continue;
        Object.assign(p,{x,y,dir,moving});
        const r=this.remotes.get(id);
        if (r) this.updateRemote(r,p);
      }
    };
    this.net.onSnapshot = (s) => this.applySnapshot(s);
    this.net.onLibrary = (ev) => this.shelf.onLibraryEvent(ev);
    this.net.connect(this.room, this.playerName || "someone", this.look, this.pet);

    this.hud.hideModal();

    this.hud.setTimer(this.timer, this.offset, 0);
  }

  /* ================================================================ */
  /* actions                                                          */
  /* ================================================================ */

  private petFriend(to:string) {
    if (!this.typing()) this.net.send({t:"gift",kind:"pet",to});
  }

  private setName(name: string) {
    this.playerName = name;
    localStorage.setItem(NAME_KEY, name);
    this.hud.hideModal();
    this.hud.setSelfName(name);
    this.net.setHello(name, this.look, this.pet);
    void this.audio.start();
  }

  private serverNow() {
    return Date.now() + this.offset;
  }

  private doAction(action: "start" | "skip" | "reset") {
    if (this.net.online) {
      this.net.send({ t: "timer", action });
      return;
    }
    const now = this.serverNow();
    if (action === "start") {
      this.timer = startOrResume(this.timer, now, this.me.id || "me");
    } else if (action === "skip") {
      this.timer = flipTimer(this.timer, now, this.anyoneSeated());
    } else {
      this.timer = idleTimer();
    }
  }

  /** whether anyone is at the table (including our optimistic local seat) */
  private anyoneSeated() {
    return this.me.seat !== null || this.seats.some((id) => id !== null && id !== this.me.id);
  }

  private applyLook(look: number) {
    if (look === this.look) return;
    this.look = look;
    localStorage.setItem(LOOK_KEY, String(look));
    this.hud.setPersona(look);
    this.meSprite.setTexture(buildCharacterTexture(this, this.look));
    this.net.setHello(this.playerName || "someone", this.look, this.pet);
    this.audio.blip();
  }

  private doEmote(emote: string) {
    this.meEmote = emote;
    this.meEmoteAt = Date.now();
    this.net.send({ t: "emote", emote });
  }

  private trySit() {
    const seat = this.nearestFreeSeat();
    if (seat === -1) return;
    const s = this.layout[seat];
    this.me.seat = seat;
    this.me.x = s.x;
    this.me.y = s.y;
    this.me.dir = s.dir;
    this.me.moving = false;
    this.pendingSeatUntil = performance.now() + 500;
    if (this.net.online) {
      this.net.send({ t: "sit", seat });
    } else {
      this.seats[seat] = this.me.id || "me";
      // sitting back down picks the paused session up right where it stopped
      if (this.timer.paused) {
        this.timer = startOrResume(this.timer, this.serverNow(), this.timer.startedBy);
      }
    }
  }

  private standUp() {
    const seat = this.me.seat;
    if (seat === null) return;
    const stand = this.layout[seat].stand;
    this.me.seat = null;
    this.me.x = stand.x;
    this.me.y = stand.y;
    this.me.moving = false;
    this.pendingSeatUntil = performance.now() + 500;
    if (this.net.online) {
      this.net.send({ t: "stand" });
    } else {
      this.seats[seat] = null;
      // walking away mid-session freezes the clock where it stands
      if (!this.anyoneSeated()) this.timer = pauseTimer(this.timer, this.serverNow());
    }
    this.lastSent = { x: 0, y: 0, dir: "up", moving: false, at: 0 };
  }

  private nearestFreeSeat(): number {
    let best = -1;
    let bestD = 27;
    for (let i = 0; i < this.layout.length; i++) {
      const owner = this.seats[i];
      if (owner && owner !== this.me.id) continue;
      const s = this.layout[i];
      const d = Phaser.Math.Distance.Between(this.me.x, this.me.y, s.x, s.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /* ================================================================ */
  /* snapshots from the room server                                   */
  /* ================================================================ */

  private companions = new Map<string,Companion>();
  private livePlayers = new Map<string,PlayerState>();
  private applySnapshot(s: Snapshot) {
    this.livePlayers = new Map(s.players.map(p=>[p.id,p]));
    const outside = s.home.theme === "sakura";
    const changed = this.outside !== outside;
    if (changed) {
      this.outside = outside;
      document.getElementById("gate")!.textContent = outside ? "↩ Study room" : "🌸 Sakura gate";
      this.cameras.main.fadeIn(350, 46, 23, 40);
      this.indoors.forEach(obj => {
        if ("visible" in obj) obj.visible = !outside;
      });

      document.getElementById("grove-books")!.hidden = !outside;
      this.shelfHover = false;
      this.pendingSeatUntil = 0;
    }
    this.rituals.sync(s);
    const notes=Object.values(s.goals??{});
    this.pins.forEach((pin,i)=>pin.setFillStyle(notes[i]?.done?0x9bdca8:notes[i]?i%2?0xffc5cb:0xffdf92:0x81472e));
    if(!outside || s.seats.indexOf(s.you)<SEATS.length){
      this.rituals.jam=null;
      if(this.rituals.dialog.dataset.page==="music")this.rituals.dialog.close();
    }
    this.games.sync(s);
    this.life.sync(s);
    this.offset = s.now - Date.now();
    this.timer = s.timer;
    this.seats = s.seats;
    const isNewConn = this.me.id !== s.you;
    this.me.id = s.you;
    if (this.reader.isLocal && (outside || !s.seats.includes(s.you))) this.reader.close();
    // a fresh connection starts with no "reading" presence on the server — restore it
    if (isNewConn && this.readingTitle) {
      this.net.send({ t: "reading", title: this.readingTitle });
    }

    let seated = 0;
    const seen = new Set<string>();
    for (const p of s.players) {
      if (p.seat !== null) seated++;
      if (p.id === s.you) {
        if (changed || (isNewConn && outside)) {
          Object.assign(this.me, { x:p.x, y:p.y, seat:p.seat, dir:p.dir, moving:false });
        } else this.adoptServerSeat(p);
        continue;
      }
      seen.add(p.id);
      let r = this.remotes.get(p.id);
      if (!r) {
        r = this.createRemote(p);
        r.companion.onPet = () => this.petFriend(p.id);
        this.remotes.set(p.id, r);
      }
      this.updateRemote(r, p);
    }
    this.companions.clear();
    this.companions.set(this.me.id,this.companion);
    for(const r of this.remotes.values())if(seen.has(r.id))this.companions.set(r.id,r.companion);
    this.seatedCount = s.seatedCount ?? seated;

    for (const [id, r] of this.remotes) {
      if (!seen.has(id)) {
        r.companion.destroy();
        const goodbye=this.add.text(r.rx-5,r.ry-28,"👋",{fontSize:"10px"}).setDepth(840);
        this.tweens.add({targets:[r.sprite,goodbye],alpha:0,y:"-=5",duration:1100,onComplete:()=>{goodbye.destroy();r.sprite.destroy()}});
        if(r.seat!==null){
          const light=this.add.image(r.rx,r.ry,"glow-warm").setScale(.32).setAlpha(.45).setDepth(810)
          this.tweens.add({targets:light,alpha:0,duration:1200,onComplete:()=>light.destroy()})
        }
        r.shadow.destroy();
        this.remotes.delete(id);
      }
    }
  }

  private adoptServerSeat(p: PlayerState) {
    if (p.seat === this.me.seat) return;
    if (performance.now() < this.pendingSeatUntil) return;
    this.me.seat = p.seat;
    if (p.seat !== null) {
      this.me.x = p.x;
      this.me.y = p.y;
      this.me.dir = p.dir;
      this.me.moving = false;
    }
  }

  private createRemote(p: PlayerState): Remote {
    const key = buildCharacterTexture(this, p.look);
    const shadow = this.add.image(p.x, p.y - 1, "shadow").setDepth(p.y - 0.5);
    const sprite = this.add.sprite(p.x, p.y, key, 0).setOrigin(0.5, 1).setDepth(p.y);
    return {
      id: p.id,
      pet: petChoice(p.pet),
      companion: new Companion(this),
      sprite,
      shadow,
      name: p.name,
      look: p.look,
      dir: p.dir,
      rx: p.x,
      ry: p.y,
      tx: p.x,
      ty: p.y,
      moving: p.moving,
      phase: 0,
      seat: p.seat,
      emote: p.emote,
      reading: p.reading ?? null,
    };
  }

  private updateRemote(r: Remote, p: PlayerState) {
    r.name = p.name;
    r.pet = petChoice(p.pet);
    r.dir = p.dir;
    r.moving = p.moving;
    r.emote = p.emote;
    r.reading = p.reading ?? null;
    if (p.look !== r.look) {
      r.look = p.look;
      r.sprite.setTexture(buildCharacterTexture(this, p.look));
    }
    r.tx = p.x;
    r.ty = p.y;
    if (p.seat !== null || r.seat !== null) {
      // sitting or standing is a teleport, not a walk
      if (p.seat !== r.seat || Phaser.Math.Distance.Between(r.rx, r.ry, p.x, p.y) > 30) {
        r.rx = p.x;
        r.ry = p.y;
      }
    }
    r.seat = p.seat;
  }

  /* ================================================================ */
  /* frame loop                                                       */
  /* ================================================================ */

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000;

    this.trackPhase();
    // keep the shelf's read buttons and the reader's break-over nudge in step with the clock
    const onBreak = this.timer.mode === "break";
    this.shelf.updateTimer(onBreak);
    this.reader.setBreakActive(onBreak);
    this.handleInput(dt);
    const garden = this.outside && this.me.x >= TRAIL;
    const entrance = this.outside && !garden;
    if (this.groveVisible !== entrance) {
      this.groveVisible = entrance;
      this.game.canvas.style.backgroundImage = entrance ? `url("${groveImage.src}")` : "";
    }
    const ox = garden ? Phaser.Math.Clamp(Math.round(this.me.x) - 160, TRAIL, 640) : 0;
    const oy = garden ? Phaser.Math.Clamp(Math.round(this.me.y) - 62, 0, 220) : 0;
    this.cameras.main.setScroll(ox, oy);
    this.updateMe(dt);
    this.updateRemotes(dt);
    if (!this.outside) this.updateMugs();
    this.life.draw(this.serverNow(), this.companions, ox, oy);
    if(onBreak)this.life.corner.reveal();
    if (!this.outside) {
      this.updateWeather(dt, time);
      this.updateWash(dt);
      this.updateShelfHighlight(time);
    }
    const near=activityAt(this.outside,this.me.x,this.me.y);
    if (this.pdfButton.hidden === this.atTable()) this.pdfButton.hidden = !this.atTable();
    const music=this.pondSeat();
    const hide=near===null&&!music;
    if(this.activity.hidden!==hide)this.activity.hidden=hide;
    if(music){
      const label=this.rituals.jam?"♫ Join Jam · M":"♫ Spotify Jam · M";
      if(this.activity.textContent!==label)this.activity.textContent=label;
    }
    if(near!==null){
      const label=this.games.label(near);
      if(this.activity.textContent!==label)this.activity.textContent=label;
    }
    this.updateHints();
    this.sendMove();

    if (this.meEmote && Date.now() - this.meEmoteAt > EMOTE_MS) this.meEmote = null;

    this.hud.setTimer(this.timer, this.offset, this.seatedCount);
    this.hud.updatePlates(this.plateEntries());
  }

  private trackPhase() {
    const prev = this.prevTimer;
    const cur = this.timer;
    const now = this.serverNow();

    const phaseOf = (t: TimerState) => (t.running ? t.mode : t.paused ? `paused-${t.mode}` : "idle");

    if (prev.running && prev.mode === "focus" && cur.mode === "break" && (cur.running || cur.paused)) {
      this.audio.chime("focus");
    }
    if (prev.running && prev.mode === "break" && !cur.running && !cur.paused && prev.endsAt <= now + 400) {
      this.audio.chime("break");
    }

    // the warm/teal room wash only glows while the clock is actually moving
    if (phaseOf(cur) !== phaseOf(prev)) {
      this.washColour = cur.mode === "break" ? 0x5fb0a0 : 0xffb060;
      this.washTarget = cur.running ? (cur.mode === "focus" ? 0.055 : 0.035) : 0;
      this.wash.setFillStyle(this.washColour, 1);
    }

    this.prevTimer = { ...cur };
  }

  private activity=document.getElementById("activity")!;
  private openActivity(){
    if(this.typing())return;
    const near=activityAt(this.outside,this.me.x,this.me.y);
    if(near===null)return;
    // Deliver the latest position before the action, even between movement ticks.
    if(this.me.seat===null)this.net.send({t:"move",x:this.me.x,y:this.me.y,dir:this.me.dir,moving:false,outside:this.outside});
    this.games.show(near);
  }
  private nearGate() {
    return this.me.seat === null && (this.outside
      ? Math.abs(this.me.x - 307) < 9
      : Math.hypot(this.me.x - ROOM_GATE.x, this.me.y - ROOM_GATE.y) < 16);
  }

  private travel() {
    if (!this.net.send({t:"gate",outside:!this.outside})) this.hud.toast("Connect to use the gate");
  }

  private typing() {
    if(this.rituals.dialog.open)return true;
    if (this.games?.dialog.open) return true;
    if (this.life?.corner.panel.open) return true;
    if (this.hud.modalOpen || this.hud.personaOpen) return true;
    if (this.shelf?.isOpen || this.reader?.isOpen) return true;
    const a = document.activeElement;
    return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA");
  }

  /** the wall bookshelf's walk-up zone (top-right corner of the room) */
  private nearBookshelf() {
    if (this.outside) return false;
    const z = BOOKSHELF.zone;
    return this.me.x >= z.x1 && this.me.x <= z.x2 && this.me.y >= z.y1 && this.me.y <= z.y2;
  }

  /** open a book in the full-screen reader. Strictly break-time only. */
  private openBook(book: ShelfBook) {
    if (this.timer.mode !== "break") {
      this.hud.toast("reading opens during breaks — sit tight until the timer says break");
      return;
    }
    this.shelf.close();
    void this.reader.open(book, this.room);
  }

  private handleInput(dt: number) {
    if (this.typing()) {
      this.me.moving = false;
      return;
    }
    const k = this.keys;
    const c = this.cursors;

    const left = c.left.isDown || k.left.isDown;
    const right = c.right.isDown || k.right.isDown;
    const up = c.up.isDown || k.up.isDown;
    const down = c.down.isDown || k.down.isDown;

    if (this.me.seat !== null) {
      // seated means locked in: only E lifts you out of the chair
      this.me.moving = false;
      return;
    }

    let vx = (right ? 1 : 0) - (left ? 1 : 0);
    let vy = (down ? 1 : 0) - (up ? 1 : 0);
    if (vx !== 0 && vy !== 0) {
      vx *= Math.SQRT1_2;
      vy *= Math.SQRT1_2;
    }
    this.me.moving = !!(vx || vy);
    if (!this.me.moving) return;

    this.me.dir = vx !== 0 ? (vx < 0 ? "left" : "right") : vy < 0 ? "up" : "down";
    const dx = vx * WALK_SPEED * dt;
    const dy = vy * WALK_SPEED * dt;

    const bounds = this.outside ? GROVE_BOUNDS : WALK_BOUNDS;
    const nx = Phaser.Math.Clamp(this.me.x + dx, bounds.minX, bounds.maxX);
    if (!this.blocked(nx, this.me.y)) this.me.x = nx;
    // Guide walkers back onto the narrow bench path at the west edge.
    if (this.outside && vx < 0 && nx < TRAIL && this.me.x >= TRAIL) {
      this.me.y = 174;
      this.me.x = nx;
    }
    const ny = Phaser.Math.Clamp(this.me.y + dy, bounds.minY, bounds.maxY);
    if (!this.blocked(this.me.x, ny)) this.me.y = ny;

    this.me.anim += dt * 9;
  }

  private blocked(x: number, y: number) {
    if (this.outside) return groveBlocked(x, y);
    // feet collision box: 8 wide, 5 tall
    for (const b of BLOCKERS) {
      if (x + 4 > b.x && x - 4 < b.x + b.w && y > b.y && y - 5 < b.y + b.h) return true;
    }
    return false;
  }

  private restingFrame() {
    return 12 + (reducedMotion() ? 0 :
      [0, 1, 0, 2][Math.floor(performance.now() / 360) % 4]);
  }

  private updateMe(dt: number) {
    this.companion.follow(this.pet, this.me.x, this.me.y, this.me.seat !== null, dt);
    const m = this.me;
    const frame =
      m.seat !== null ? charFrame(m.dir, false, 0) : charFrame(m.dir, m.moving, Math.floor(m.anim));
    this.meSprite.setFrame(this.outside && m.seat !== null ? this.restingFrame() : frame);
    this.meShadow.setVisible(!this.outside || m.seat === null);
    this.meSprite.setPosition(m.x, m.y);
    this.meSprite.setDepth(m.y + (m.seat !== null ? 0.2 : 0));
    this.meShadow.setPosition(m.x, m.y - 1);
    this.meShadow.setDepth(m.y - 0.5);
  }

  private updateRemotes(dt: number) {
    for (const r of this.remotes.values()) {
      const k = 1 - Math.exp(-dt * 15);
      const dx = r.tx - r.rx;
      const dy = r.ty - r.ry;
      if (Math.abs(dx) + Math.abs(dy) > 48) {
        r.rx = r.tx;
        r.ry = r.ty;
      } else {
        r.rx += dx * k;
        r.ry += dy * k;
      }
      const moving = r.seat === null && (r.moving || Math.abs(dx) + Math.abs(dy) > 0.6);
      if (moving) r.phase += dt * 9;
      r.shadow.setVisible(!this.outside || r.seat === null);
      r.sprite.setFrame(this.outside && r.seat !== null ? this.restingFrame() : charFrame(r.dir, moving, Math.floor(r.phase)));
      r.sprite.setPosition(r.rx, r.ry);
      r.companion.follow(r.pet, r.rx, r.ry, r.seat !== null, dt);
      r.sprite.setDepth(r.ry + (r.seat !== null ? 0.2 : 0));
      r.shadow.setPosition(r.rx, r.ry - 1);
      r.shadow.setDepth(r.ry - 0.5);
    }
  }

  private updateMugs() {
    for (let i = 0; i < this.mugs.length; i++) {
      const taken = this.seats[i] !== null || this.me.seat === i;
      if (this.mugs[i].visible !== taken) this.mugs[i].setVisible(taken);
    }
  }

  private updateWeather(dt: number, time: number) {
    const t = time / 1000;

    this.motes.clear();
    for (const m of this.moteData) {
      m.x += m.vx * dt + Math.sin(t * m.speed + m.phase) * 4 * dt;
      m.y += m.vy * dt;
      if (m.y < 66) {
        m.y = 174;
        m.x = 16 + Math.random() * 288;
      }
      if (m.x < 8) m.x = 312;
      if (m.x > 312) m.x = 8;
      const a = 0.09 + 0.16 * (0.5 + 0.5 * Math.sin(t * m.speed * 1.6 + m.phase));
      this.motes.fillStyle(0xffd9a0, a);
      this.motes.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
  }

  private updateWash(dt: number) {
    const cur = this.wash.alpha;
    if (Math.abs(cur - this.washTarget) < 0.001) return;
    const next = cur + (this.washTarget - cur) * Math.min(1, dt * 3.5);
    this.wash.setAlpha(next);
  }

  private updateShelfHighlight(time: number) {
    if (this.typing()) {
      this.shelfHover = false;
      this.shelfOutline.setStrokeStyle(1, 0xffd9a0, 0);
      this.shelfOutline.setFillStyle(0xffd9a0, 0);
      return;
    }
    const near = this.me.seat === null && this.nearBookshelf();
    const onBreak = this.timer.mode === "break";
    const pulse = 0.5 + 0.5 * Math.sin(time / 450);
    if (this.shelfHover) {
      this.shelfOutline.setStrokeStyle(1, 0xffd9a0, 0.72);
      this.shelfOutline.setFillStyle(0xffd9a0, 0.08);
    } else if (near) {
      this.shelfOutline.setStrokeStyle(1, onBreak ? 0x8fd6c6 : 0xffd9a0, 0.45 + 0.25 * pulse);
      this.shelfOutline.setFillStyle(onBreak ? 0x6fb3a3 : 0xffd9a0, 0.04);
    } else if (onBreak) {
      this.shelfOutline.setStrokeStyle(1, 0x8fd6c6, 0.2 + 0.25 * pulse);
      this.shelfOutline.setFillStyle(0x6fb3a3, 0.02);
    } else {
      this.shelfOutline.setStrokeStyle(1, 0xffd9a0, 0);
      this.shelfOutline.setFillStyle(0xffd9a0, 0);
    }
  }

  private updateHints() {
    if (this.shelf.isOpen || this.reader.isOpen) return; // the overlay covers the hint bar anyway
    if(this.games.dialog.open || !document.getElementById("nearby")!.hidden)return;
    if (this.typing()) {
      this.hud.setHint(
        this.hud.modalOpen ? "pick a name to step inside" : "pick a persona — everyone will see it right away",
      );
      return;
    }
    const t = this.timer;
    if (this.nearGate()) {
      this.hud.setHint(this.outside ? "E to return to the study room" : "E to open the Sakura gate");
      return;
    }
    const near = this.nearestFreeSeat() !== -1;
    if (this.outside) {
      this.hud.setHint(this.me.seat !== null
        ? this.me.seat >= SEATS.length ? "F to feed koi · E to stand · Space to focus" : "E to stand · Space to focus · 1–4 to react"
        : this.me.x < TRAIL ? (near ? "E to sit · ← Trivia by tree · ponds →" : "← Trivia by tree · ponds →")
        : near ? "E to sit together" : "← Bench · Lotus pond · Falls · Koi pond →");
      return;
    }
    const nearShelf = this.me.seat === null && !near && this.nearBookshelf();
    if (this.me.seat !== null) {
      if (t.running && t.mode === "break") {
        this.hud.setHint("on a break · E to stand up · the bookshelf is open (top-right)");
      } else if (t.running) {
        this.hud.setHint("focusing · E to stand up (pauses the timer) · 1-4 to react");
      } else if (t.paused) {
        this.hud.setHint("paused · Space to resume · E to stand up");
      } else {
        this.hud.setHint("Space to start a focus session · E to stand up · 1-4 to react");
      }
    } else if (nearShelf) {
      this.hud.setHint(
        t.mode === "break"
          ? "break time · press E to browse the bookshelf and read"
          : t.paused
            ? "press E to browse the bookshelf · sit at the table to resume the timer"
            : "press E to browse the bookshelf · reading opens during breaks",
      );
    } else if (t.paused) {
      this.hud.setHint(
        near
          ? "press E to sit back down and resume the timer"
          : "paused · sit at the table to pick up where you left off",
      );
    } else if (near) {
      this.hud.setHint("press E to sit at the table");
    } else if (t.running) {
      this.hud.setHint(
        t.mode === "break"
          ? "break time · the bookshelf is open — walk up to it (top-right) and press E"
          : "WASD to walk · E to sit · 1-4 to react",
      );
    } else {
      this.hud.setHint("G for study goals · E to sit · Enter to chat · Chess in corners");
    }
  }

  private sendMove() {
    if (!this.net.online) return;
    const m = this.me;
    if (m.seat !== null) return;
    const now = performance.now();
    const changed =
      m.x !== this.lastSent.x ||
      m.y !== this.lastSent.y ||
      m.dir !== this.lastSent.dir ||
      m.moving !== this.lastSent.moving;
    if (!changed) return;
    if (now - this.lastSent.at < 80) return;
    this.lastSent = { x: m.x, y: m.y, dir: m.dir, moving: m.moving, at: now };
    this.net.send({
      t: "move", outside: this.outside,
      x: Math.round(m.x * 10) / 10,
      y: Math.round(m.y * 10) / 10,
      dir: m.dir,
      moving: m.moving,
    });
  }

  private plateEntries() {
    const list = [];
    for (const r of this.remotes.values()) {
      list.push({ id: r.id, x: r.rx, y: r.ry, name: r.name, emote: r.emote, reading: r.reading, me: false });
    }
    list.push({
      id: this.me.id || "me",
      x: this.me.x,
      y: this.me.y,
      name: this.playerName || "you",
      emote: this.meEmote,
      reading: this.readingTitle,
      me: true,
    });
    const { scrollX, scrollY } = this.cameras.main;
    return list.map(p => ({ ...p, x: p.x - scrollX, y: p.y - scrollY }))
      .filter(p => p.x >= 0 && p.x <= 320 && p.y >= 0 && p.y <= 200);
  }
}
