import { lounge, terrace, nightBlocked, arrival, nearDeck, nearPhone, tapeSeat, togglePad, instruments } from "../shared/night";
import { invite, type Jam } from "../shared/jam";
import { Directory, SESSION } from "./directory";
export { Directory };
import { Activities } from "./games";
import { newHome, themes, gifts, type Delivery, type Home } from "../shared/home";
import { petChoice } from "../shared/pets";
import { servePdf, storePdf, deletePdf } from "./pdf";
import { getServerByName, Server } from "partyserver";
import type { Connection } from "partyserver";
import { activityAt, CHAT_RANGE, ROOM_GATE, groveBlocked, GROVE_SEATS, GROVE_BOUNDS, SEATS, WALK_BOUNDS, type Dir } from "../shared/layout";
import type {
  ClientMsg,
  PlayerState,
  Snapshot,
  TimerState,
} from "../shared/protocol";
import {
  BOOK_ID_RE,
  BREAK_ONLY_CODE,
  BREAK_ONLY_MESSAGE,
  CLIENT_ID_RE,
  MAX_AUTHOR,
  MAX_BOOK_BYTES,
  MAX_BOOKS_PER_ROOM,
  MAX_NOTE,
  MAX_READING_TITLE,
  MAX_TITLE,
  ROOM_CODE_RE,
  bookKey,
  type BookComment,
  type BookDetail,
  type BookSummary,
  type LibraryEvent,
  type LibraryEventKind,
} from "../shared/books";
import {
  flipTimer,
  idleTimer,
  pauseTimer,
  startOrResume,
} from "../shared/timer";

const TICK_MS = 100;
const DIRS: Dir[] = ["down", "left", "right", "up"];

interface Env {
  Lobby: DurableObjectNamespace<Directory>;
  Main: DurableObjectNamespace<StudyRoom>;
  BOOKS: KVNamespace;
}

interface BookRow {
  id: string;
  title: string;
  author: string;
  uploader_id: string;
  uploader_name: string;
  size: number;
  created_at: number;
  rating_avg: number;
  rating_count: number;
  comment_count: number;
}

interface CommentRow {
  id: string;
  book_id: string;
  author_id: string;
  author_name: string;
  author_look: number;
  body: string;
  created_at: number;
}

interface BookMeta {
  id: string;
  title: string;
  author: string;
  uploaderId: string;
  uploaderName: string;
  size: number;
}

type AddBookResult = { ok: true; book: BookSummary } | { ok: false; error: string };
type RemoveResult = { ok: true; size: number } | { ok: false; error: string };
type SimpleResult = { ok: boolean; error?: string };

/**
 * One Durable Object per room (`/parties/main/<room>`).
 * Holds the player list, seat assignments, the shared timer and the room's
 * bookshelf catalogue (books, ratings, notes) in its SQLite storage.
 */
export class StudyRoom extends Server<Env> {
  private home = newHome();
  private focusMs = 0;
  private lastTick = Date.now();
  private lastGift = new Map<string, number>();
  players = new Map<string, PlayerState>();
  seats: (string | null)[] = SEATS.map(() => null);
  timer: TimerState = idleTimer();
  private loop: ReturnType<typeof setInterval> | null = null;

  /**
   * Called once before any connection/request is handled. Creates the shelf
   * tables and restores the shared clock from Durable Object storage so a
   * recycle (deploy, eviction) never wipes a session. If nobody is here to
   * keep it going, it comes back paused exactly where it stopped — same rule
   * as everyone standing up.
   */
  async onStart() {
    this.home = await this.ctx.storage.get<Home>("home") ?? newHome();
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS books (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        author TEXT NOT NULL DEFAULT '',
        uploader_id TEXT NOT NULL,
        uploader_name TEXT NOT NULL,
        size INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ratings (
        book_id TEXT NOT NULL,
        rater_id TEXT NOT NULL,
        stars INTEGER NOT NULL,
        rater_name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (book_id, rater_id)
      );
      CREATE TABLE IF NOT EXISTS comments (
        id TEXT PRIMARY KEY,
        book_id TEXT NOT NULL,
        author_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_look INTEGER NOT NULL DEFAULT 0,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);

    if (this.home.theme === "sakura") this.home.theme = "amber";
    const saved = await this.ctx.storage.get<TimerState>("timer");
    if (!saved) return;
    const now = Date.now();
    if (saved.running && now >= saved.endsAt) {
      this.timer = flipTimer(saved, saved.endsAt, false);
    } else if (saved.running) {
      this.timer = pauseTimer(saved, now);
    } else {
      this.timer = saved;
    }
    await this.saveTimer();
  }

  /** single place that mutates the clock, mirroring it to storage */
  private setTimer(next: TimerState) {
    if (next === this.timer) return;
    this.timer = next;
    void this.saveTimer();
  }

  private saveTimer() {
    return this.ctx.storage.put("timer", this.timer);
  }

  /* ================================================================ */
  /* room presence (websocket)                                        */
  /* ================================================================ */

  private compact = new Set<string>();
  private moved = new Set<string>();
  private lastFull = 0;
  private needsSnapshot = false;
  private goals = new Map<string,{text:string;done:boolean}>();
  private jam: Jam|null = null;
  private atPond(id:string){
    return this.outside.has(id) && (this.players.get(id)?.seat ?? -1)>=SEATS.length;
  }
  private syncJam(){
    if(this.jam && !this.atPond(this.jam.host)) this.jam=null;
    const data=JSON.stringify({t:"jam",jam:this.jam});
    for(const c of this.getConnections())if(this.atPond(c.id))c.send(data);
  }
  private lastChat = new Map<string,number>();
  private games = new Activities();
  private outside = new Set<string>();
  private gardenSeats: (string | null)[] = GROVE_SEATS.map(() => null);

  private releaseTable(p:PlayerState){
    const near=activityAt(this.outside.has(p.id),p.x,p.y);
    if(this.games.tables.some((t,i)=>i!==near&&t.leave(p.id))) this.sendGames();
  }

  private sendGames() {
    const data = JSON.stringify(this.games.view(Date.now()));
    for (const c of this.getConnections()) if (this.players.has(c.id)) c.send(data);
  }

  private travel(p: PlayerState, outside: boolean) {
    if (this.outside.has(p.id) === outside) return;
    if (p.seat !== null) {
      (outside ? this.seats : this.gardenSeats)[p.seat] = null;
      p.seat = null;
      this.pauseIfEmpty();
    }
    if(this.games.leave(p.id)) this.sendGames();
    if (outside) this.outside.add(p.id);
    else this.outside.delete(p.id);
    Object.assign(p, { ...(this.night ? arrival(outside) : {x:outside ? 278 : ROOM_GATE.x + 8, y:outside ? 174 : ROOM_GATE.y + 7}), moving: false, dir: "down" });
  }

  private night=false;
  private track=0;
  private tape=1;
  private pattern = instruments.map(()=>0);
  private lastPad = new Map<string,number>();
  private lastKey = new Map<string,number>();
  private activeUsers = new Set<string>();
  private accounts=new Map<string,{id:string,key:string}>();
  private seconds=new Map<string,number>();
  private lastReport=0;
  private get directory(){return this.env.Lobby.getByName("directory")}
  private report(){
    this.lastReport=Date.now();
    const totals:Record<string,number>={};
    for(const [uid,ms] of this.seconds){
      totals[uid]=Math.floor(ms/1000);
      this.seconds.set(uid,ms%1000);
    }
    this.ctx.waitUntil(this.directory.presence(this.name,this.activeUsers.size,totals));
  }
  occupancy(){return this.players.size}
  private closing=false;
  async closeRoom(){
    this.closing=true;
    for(const conn of this.getConnections()) conn.close(4003,"Room deleted");
  }
  private purged=false;
  async hasLegacy(){
    if(this.purged)return false;
    return !!(this.bookCount() || await this.ctx.storage.get("home") || await this.ctx.storage.get("timer"));
  }
  kick(uid:string){
    for(const c of this.getConnections())if(this.accounts.get(c.id)?.id===uid)c.close(4003,"Access ended");
  }
  async purgeBatch(){
    if(this.purged)return "done";
    if(this.players.size)return "busy";
    const row=this.sql<{id:string;size:number}>`SELECT id,size FROM books LIMIT 1`[0];
    if(row){
      await deletePdf(this.env.BOOKS,bookKey(this.name,row.id),row.size);
      this.sql`DELETE FROM books WHERE id=${row.id}`;
      return "more";
    }
    await this.ctx.storage.deleteAll();
    this.purged=true;
    return "done";
  }

  async onConnect(conn: Connection, {request}: {request:Request}) {
    const key=request.headers.get("x-session")??"";
    const user=await this.directory.authorize(key,this.name);
    if(!user||this.closing||this.purged){conn.close(4003,"Access denied");return}
    // Claim the account synchronously after authorization, across both areas.
    if(conn.readyState !== WebSocket.OPEN)return;
    if(this.activeUsers.has(user.id)){
      conn.close(4003,"Already in room");
      return;
    }
    if (user.world==="night" && !this.night) {
      this.night=true;
      this.seats=lounge.map(()=>null);
      this.gardenSeats=terrace.map(()=>null);
    }
    this.activeUsers.add(user.id);
    this.accounts.set(conn.id,{id:user.id,key});
    this.players.set(conn.id, {
      id: conn.id,
      name: user.name,
      look: Math.floor(Math.random() * (this.night?6:8)),
      pet: "none", petName: "", mug: 0,
      x: this.night ? [161,205,139,183,258][(this.players.size)%5] : 160,
      y: this.night ? 114 : 162,
      dir: this.night ? "down" : "up",
      moving: false,
      seat: null,
      emote: null,
      emoteAt: 0,
      reading: null,
    });
    this.report();
    this.startLoop();
    conn.send(JSON.stringify(this.snapshot(conn.id)));
    this.needsSnapshot = true;
    conn.send(JSON.stringify(this.games.view(Date.now())));
  }

  onMessage(sender: Connection, raw: string | ArrayBuffer) {
    if (this.closing || typeof raw !== "string") return;
    let msg: ClientMsg;
    try {
      msg = JSON.parse(raw) as ClientMsg;
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;
    const p = this.players.get(sender.id);
    if (!p) return;
    const now = Date.now();

    const outside = this.outside.has(p.id);
    const seats = outside ? this.gardenSeats : this.seats;
    const layout = this.night ? (outside ? terrace : lounge) : outside ? GROVE_SEATS : SEATS;
    if(this.night && ["decorate","play","jam"].includes(msg.t))return;
    switch (msg.t) {
      case "key": {
        if (!this.night || !Number.isInteger(msg.note) || msg.note < 0 || msg.note > 7 ||
            now - (this.lastKey.get(p.id) ?? 0) < 75) return;
        this.lastKey.set(p.id, now);
        const chord = JSON.stringify({ t:"key", note:msg.note });
        for (const c of this.getConnections()) {
          if (c.id !== p.id && this.players.has(c.id) && this.outside.has(c.id) === outside) c.send(chord);
        }
        return;
      }
      case "pad":
        if (!this.night || now-(this.lastPad.get(p.id)??0)<45) return;
        if (togglePad(this.pattern,msg.pad)) {
          this.lastPad.set(p.id,now);
          this.needsSnapshot=true;
        }
        return;
      case "tape":
        if(this.night && outside && tapeSeat(p.seat) && Number.isInteger(msg.track) && msg.track>=0 && msg.track<3){
          this.tape=msg.track;
          this.needsSnapshot=true;
        }
        return;
      case "phone": {
        if(!this.night || typeof msg.text!=="string" || now-(this.lastChat.get(p.id)??0)<1000)return;
        const target = this.players.get(msg.to);
        if(!target || this.outside.has(target.id)===outside)return;
        const caller=outside?p:target;
        if(!nearPhone(caller.x,caller.y))return;
        const text=cleanText(msg.text,120);
        if(!text)return;
        this.lastChat.set(p.id,now);
        const data=JSON.stringify({t:"phone",from:p.id,by:p.name,text});
        for(const c of this.getConnections())if(c.id===target.id)c.send(data);
        return;
      }
      case "track":
        if(this.night && Number.isInteger(msg.track) && msg.track>=0 && msg.track<3 &&
          nearDeck(p.x,p.y,outside)){
          this.track=msg.track;
          this.needsSnapshot=true;
        }
        return;
      case "goal": {
        if(typeof msg.text!=="string" || typeof msg.done!=="boolean")return;
        const text=cleanText(msg.text,100);
        if(text)this.goals.set(p.id,{text,done:msg.done});
        else this.goals.delete(p.id);
        this.needsSnapshot=true;
        return;
      }
      case "jam": {
        if(!this.atPond(p.id) || (this.jam && this.jam.host!==p.id))return;
        const url=invite(msg.url);
        if(!url && msg.url!=="")return;
        this.jam=url?{host:p.id,url}:null;
        this.syncJam();
        return;
      }
      case "chat": {
        if(typeof msg.text!=="string"||now-(this.lastChat.get(p.id)??0)<1000)return;
        const text=cleanText(msg.text,120);
        if(!text)return;
        this.lastChat.set(p.id,now);
        const data=JSON.stringify({t:"chat",id:p.id,text});
        for(const c of this.getConnections()){
          const q=this.players.get(c.id);
          if(q && outside===this.outside.has(c.id) && Math.hypot(q.x-p.x,q.y-p.y)<=CHAT_RANGE)c.send(data);
        }
        return;
      }
      case "play":
        if(this.games.play(p.id,msg,now,activityAt(outside,p.x,p.y),id=>this.accounts.get(id)?.id??id))this.sendGames();
        else sender.send(JSON.stringify(this.games.view(now)));
        return;
      case "gate":
        if (typeof msg.outside !== "boolean") return;
        this.travel(p,msg.outside);
        break;
      case "hello": {
        if (msg.compact) this.compact.add(p.id);

        p.pet = petChoice(msg.pet);
        p.petName = cleanText(String(msg.petName ?? ""), 16);
        p.mug = Number.isInteger(msg.mug) && msg.mug! >= 0 && msg.mug! < (this.night ? 5 : 4) ? msg.mug! : 0;
        if (this.home.offset === null && typeof msg.offset === "number" && Number.isInteger(msg.offset) && Math.abs(msg.offset) <= 840) {
          this.home.offset = msg.offset;
          void this.ctx.storage.put("home", this.home);
        }
        p.look = Number.isFinite(msg.look) ? Math.abs(msg.look | 0) % (this.night?6:8) : p.look;
        if(!this.night)this.ctx.waitUntil(this.directory.profile(this.accounts.get(p.id)!.id,p.look,p.pet));
        this.needsSnapshot = true;
        return;
      }
      case "decorate":
      case "gift": {
        if (msg.t === "gift") {
          if (now - (this.lastGift.get(p.id) ?? 0) < 700) return;
          this.lastGift.set(p.id, now);
        }
        if (msg.t === "decorate") {
          if (!themes.includes(msg.theme)) return;
          this.travel(p, msg.theme === "sakura");
          if (msg.theme === "sakura" || this.home.theme === msg.theme) break;
          this.home.theme = msg.theme;
          void this.ctx.storage.put("home", this.home);
          break;
        }
        const target = this.players.get(msg.to);
        if (!target || !gifts.includes(msg.kind)) return;
        if (msg.kind === "blanket" && Math.hypot(target.x-p.x,target.y-p.y)>45) return;
        if (msg.kind === "pet" && target.pet === "none") return;
        const privateMail = msg.kind === "note" || msg.kind === "postcard";
        const text = privateMail ? cleanText(String(msg.text ?? ""), 120) : "";
        if (privateMail && !text) return;
        const payload = JSON.stringify({ t:"delivery", kind:msg.kind, from:p.id, to:target.id, by:p.name, text } satisfies Delivery);
        for (const conn of this.getConnections()) {
          if (this.players.has(conn.id) && (!privateMail || conn.id === target.id)) conn.send(payload);
        }
        return;
      }
      case "move": {
        if (msg.outside !== undefined && msg.outside !== outside) return;
        if (p.seat !== null) return;
        if (
          Number.isFinite(msg.x) &&
          Number.isFinite(msg.y) &&
          DIRS.includes(msg.dir)
        ) {
          const bounds = this.night?{...WALK_BOUNDS,minY:outside?78:92}:outside ? GROVE_BOUNDS : WALK_BOUNDS;
          const x = clamp(msg.x, bounds.minX, bounds.maxX);
          const y = clamp(msg.y, bounds.minY, bounds.maxY);
          if (this.night ? nightBlocked(x,y,outside) : outside && groveBlocked(x, y)) return;
          if (x === p.x && y === p.y && msg.dir === p.dir && !!msg.moving === p.moving) return;
          p.x = x;
          p.y = y;
          p.dir = msg.dir;
          p.moving = !!msg.moving;
          this.moved.add(p.id);
          this.releaseTable(p);
        }
        return;
      }
      case "sit": {
        if (p.seat !== null) break;
        const seat = msg.seat | 0;
        if (seat < 0 || seat >= layout.length) break;
        if (seats[seat] !== null) break;
        seats[seat] = p.id;
        p.seat = seat;
        p.x = layout[seat].x;
        p.y = layout[seat].y;
        this.releaseTable(p);
        p.dir = layout[seat].dir;
        p.moving = false;
        p.emote = null;
        p.emoteAt = 0;
        // sitting back down picks the session up right where it paused
        this.resumeIfPaused();
        break;
      }
      case "stand": {
        if (p.seat === null) break;
        Object.assign(p, layout[p.seat].stand);
        seats[p.seat] = null;
        p.seat = null;
        p.emote = null;
        p.emoteAt = 0;
        this.pauseIfEmpty();
        break;
      }
      case "emote": {
        if (typeof msg.emote === "string" && msg.emote.length <= 8) {
          p.emote = msg.emote;
          p.emoteAt = now;
          this.needsSnapshot = true;
        }
        return;
      }
      case "reading": {
        // presence only: the API enforces that files can only be fetched during a break
        p.reading =
          typeof msg.title === "string" && msg.title.trim()
            ? cleanText(msg.title, MAX_READING_TITLE)
            : null;
        break;
      }
      case "timer": {
        this.handleTimer(msg.action, sender.id);
        break;
      }
    }
    if(msg.t==="sit" || msg.t==="stand" || msg.t==="gate")this.syncJam();
    this.broadcast();
  }

  onClose(conn: Connection) {
    const account = this.accounts.get(conn.id);
    if (!account) return; // A rejected socket never owned a player or seat.
    this.activeUsers.delete(account.id);
    this.moved.delete(conn.id);
    const p = this.players.get(conn.id);
    if (p && p.seat !== null) (this.outside.has(conn.id) ? this.gardenSeats : this.seats)[p.seat] = null;
    this.outside.delete(conn.id);
    if (this.games.leave(conn.id)) this.sendGames();
    this.lastChat.delete(conn.id);
    this.lastKey.delete(conn.id);
    this.lastPad.delete(conn.id);
    this.lastGift.delete(conn.id);
    this.players.delete(conn.id);
    this.goals.delete(conn.id);
    if(this.jam?.host===conn.id)this.syncJam();
    this.compact.delete(conn.id);
    this.accounts.delete(conn.id);
    this.report();
    this.pauseIfEmpty();
    if (this.players.size === 0) { this.stopLoop(); this.games = new Activities(); }
    this.broadcast();
  }

  handleTimer(action: "start" | "skip" | "reset", by: string) {
    const now = Date.now();
    if (action === "start") {
      this.setTimer(startOrResume(this.timer, now, by));
    } else if (action === "skip") {
      this.setTimer(flipTimer(this.timer, now, this.anyoneSeated()));
    } else {
      this.setTimer(idleTimer());
    }
  }

  anyoneSeated() {
    return this.seats.some(Boolean) || this.gardenSeats.some(Boolean);
  }

  resumeIfPaused() {
    if (!this.timer.paused) return;
    this.setTimer(startOrResume(this.timer, Date.now(), this.timer.startedBy));
  }

  pauseIfEmpty() {
    if (this.anyoneSeated()) return;
    this.setTimer(pauseTimer(this.timer, Date.now()));
  }

  tick() {
    const now = Date.now();
    if(now-this.lastReport>=30000){
      this.report();
      for(const c of this.getConnections()){
        const a=this.accounts.get(c.id);
        if(a)this.ctx.waitUntil(this.directory.authorize(a.key,this.name).then(u=>{if(!u)c.close(4003,"Access ended")}));
      }
    }
    if (this.games.tick(now)) this.sendGames();
    if (this.timer.running && this.timer.mode === "focus") {
      const elapsed = Math.max(0, Math.min(now, this.timer.endsAt) - this.lastTick);
      for (const p of this.players.values()) {
        if (p.seat === null) continue;
        const uid = this.accounts.get(p.id)!.id;
        this.seconds.set(uid, (this.seconds.get(uid) ?? 0) + elapsed);
        this.focusMs += elapsed;
      }
      if (this.focusMs >= 60000) {
        this.home.minutes += Math.floor(this.focusMs / 60000);
        this.focusMs %= 60000;
        void this.ctx.storage.put("home", this.home);
      }
    }
    this.lastTick = now;
    let changed = false;
    if (this.timer.running && now >= this.timer.endsAt) {
      changed = true;
      this.setTimer(flipTimer(this.timer, now, this.anyoneSeated()));
    }
    // let go of emotes once they have faded
    for (const p of this.players.values()) {
      if (p.emote && now - p.emoteAt > 4000) {
        changed = true;
        p.emote = null;
        p.emoteAt = 0;
      }
    }
    if (this.needsSnapshot || changed || now - this.lastFull >= 15000) this.broadcast();
    else if (this.moved.size) this.flushMoves();
  }

  // Reliable WebSockets preserve ordering. Share one encoded movement batch
  // per area per tick. Full snapshots still cover joins, seat changes and travel.
  private flushMoves() {
    const batches = new Map<boolean, string>();
    for (const outside of [false, true]) {
      const moves = [];
      for (const id of this.moved) {
        const p = this.players.get(id);
        if (p && this.outside.has(id) === outside) moves.push([id,p.x,p.y,p.dir,p.moving]);
      }
      if (moves.length) batches.set(outside, JSON.stringify({t:"positions",moves}));
    }
    this.moved.clear();
    for (const c of this.getConnections()) {
      const batch = batches.get(this.outside.has(c.id));
      if (!batch || !this.players.has(c.id)) continue;
      c.send(this.compact.has(c.id) ? batch : JSON.stringify(this.snapshot(c.id)));
    }
  }

  startLoop() {
    if (this.loop) return;
    this.lastTick = Date.now();
    this.loop = setInterval(() => this.tick(), TICK_MS);
  }

  stopLoop() {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
  }

  snapshot(you: string): Snapshot {
    const outside = this.outside.has(you);
    return {
      t: "snapshot",
      now: Date.now(),
      you,
      room: this.name,
      track:this.night?this.track:undefined,
      tape:this.night && outside?this.tape:undefined,
      pattern:this.night?this.pattern:undefined,
      goals:Object.fromEntries(this.goals),
      roster: Object.fromEntries([...this.players.values()].map(p => [p.id,p.name])),
      seatedCount: this.seats.filter(Boolean).length + this.gardenSeats.filter(Boolean).length,
      players: [...this.players.values()].filter(p => this.outside.has(p.id) === outside),
      home: outside ? {...this.home,theme:"sakura"} : this.home,
      seats: outside ? this.gardenSeats : this.seats,
      timer: this.timer,
    };
  }

  broadcast() {
    this.needsSnapshot = false;
    this.lastFull = Date.now();
    this.moved.clear();
    const frames = new Map<boolean,string>();
    for (const conn of this.getConnections()) {
      if (!this.players.has(conn.id)) continue;
      const outside = this.outside.has(conn.id);
      let frame = frames.get(outside);
      if (!frame) {
        const snapshot = this.snapshot(conn.id);
        // Only the recipient ID varies within an area.
        frame = JSON.stringify({...snapshot,you:undefined}).slice(0,-1);
        frames.set(outside,frame);
      }
      conn.send(frame + ',"you":' + JSON.stringify(conn.id) + '}');
    }
  }

  /* ================================================================ */
  /* bookshelf (Durable Object RPC, called by the Worker /api routes) */
  /* ================================================================ */

  private broadcastLibrary(kind: LibraryEventKind, actorId: string, by: string, title: string) {
    const payload = JSON.stringify({ t: "library", kind, actorId, by, title } satisfies LibraryEvent);
    for (const conn of this.getConnections()) {
      if (!this.players.has(conn.id)) continue;
      conn.send(payload);
    }
  }

  private safeClientId(raw: unknown): string {
    const id = String(raw ?? "");
    return CLIENT_ID_RE.test(id) ? id : "";
  }

  private rowToSummary(r: BookRow, myRating: number | null): BookSummary {
    return {
      id: r.id,
      title: r.title,
      author: r.author,
      uploaderName: r.uploader_name,
      size: Number(r.size) || 0,
      createdAt: Number(r.created_at) || 0,
      ratingAvg: Number(r.rating_avg) || 0,
      ratingCount: Number(r.rating_count) || 0,
      commentCount: Number(r.comment_count) || 0,
      myRating,
    };
  }

  private myRatings(clientId: string): Map<string, number> {
    const map = new Map<string, number>();
    const cid = this.safeClientId(clientId);
    if (!cid) return map;
    const rows = this.sql<{ book_id: string; stars: number }>`
      SELECT book_id, stars FROM ratings WHERE rater_id = ${cid}`;
    for (const r of rows) map.set(r.book_id, Number(r.stars));
    return map;
  }

  listBooks(clientId: string): BookSummary[] {
    const rows = this.sql<BookRow>`
      SELECT b.id, b.title, b.author, b.uploader_id, b.uploader_name, b.size, b.created_at,
        (SELECT COALESCE(AVG(stars), 0) FROM ratings r WHERE r.book_id = b.id) AS rating_avg,
        (SELECT COUNT(*) FROM ratings r WHERE r.book_id = b.id) AS rating_count,
        (SELECT COUNT(*) FROM comments c WHERE c.book_id = b.id) AS comment_count
      FROM books b
      ORDER BY b.created_at DESC`;
    const mine = this.myRatings(clientId);
    return rows.map((r) => this.rowToSummary(r, mine.get(r.id) ?? null));
  }

  getBookDetail(bookId: string, clientId: string): BookDetail | null {
    const book = this.listBooks(clientId).find((b) => b.id === bookId);
    if (!book) return null;
    const cid = this.safeClientId(clientId);
    const owner = this.sql<{ uploader_id: string }>`
      SELECT uploader_id FROM books WHERE id = ${bookId}`;
    const rows = this.sql<CommentRow>`
      SELECT id, book_id, author_id, author_name, author_look, body, created_at
      FROM comments WHERE book_id = ${bookId} ORDER BY created_at ASC`;
    const comments: BookComment[] = rows.map((c) => ({
      id: c.id,
      bookId: c.book_id,
      authorName: c.author_name,
      authorLook: Number(c.author_look) || 0,
      body: c.body,
      createdAt: Number(c.created_at) || 0,
      mine: !!cid && c.author_id === cid,
    }));
    return { book, comments, mine: !!cid && owner[0]?.uploader_id === cid };
  }

  bookCount(): number {
    const rows = this.sql<{ n: number }>`SELECT COUNT(*) AS n FROM books`;
    return Number(rows[0]?.n) || 0;
  }

  addBook(meta: BookMeta): AddBookResult {
    if (!BOOK_ID_RE.test(String(meta?.id ?? ""))) return { ok: false, error: "invalid book id" };
    if (!CLIENT_ID_RE.test(String(meta?.uploaderId ?? ""))) return { ok: false, error: "invalid client id" };
    if (this.bookCount() >= MAX_BOOKS_PER_ROOM) {
      return { ok: false, error: `the shelf is full (${MAX_BOOKS_PER_ROOM} books max) — remove one to make room` };
    }
    const title = cleanText(meta.title, MAX_TITLE) || "untitled";
    const author = cleanText(meta.author, MAX_AUTHOR);
    const uploaderName = cleanName(meta.uploaderName);
    const size = Math.max(0, Math.min(MAX_BOOK_BYTES, Number(meta.size) || 0));
    const now = Date.now();
    this.sql`
      INSERT INTO books (id, title, author, uploader_id, uploader_name, size, created_at)
      VALUES (${meta.id}, ${title}, ${author}, ${meta.uploaderId}, ${uploaderName}, ${size}, ${now})`;
    this.broadcastLibrary("added", meta.uploaderId, uploaderName, title);
    return {
      ok: true,
      book: {
        id: meta.id,
        title,
        author,
        uploaderName,
        size,
        createdAt: now,
        ratingAvg: 0,
        ratingCount: 0,
        commentCount: 0,
        myRating: null,
      },
    };
  }

  removeBook(bookId: string, clientId: string, byName: string): RemoveResult {
    const rows = this.sql<{ uploader_id: string; title: string; size: number }>`
      SELECT uploader_id, title, size FROM books WHERE id = ${bookId}`;
    const b = rows[0];
    if (!b) return { ok: false, error: "not-found" };
    const cid = this.safeClientId(clientId);
    if (!cid || b.uploader_id !== cid) {
      return { ok: false, error: "only the person who added this book can remove it" };
    }
    this.sql`DELETE FROM ratings WHERE book_id = ${bookId}`;
    this.sql`DELETE FROM comments WHERE book_id = ${bookId}`;
    this.sql`DELETE FROM books WHERE id = ${bookId}`;
    this.broadcastLibrary("removed", cid, cleanName(byName), b.title);
    return { ok: true, size: b.size };
  }

  rateBook(
    bookId: string,
    clientId: string,
    byName: string,
    stars: number,
  ): { ok: boolean; error?: string; ratingAvg?: number; ratingCount?: number; myRating?: number } {
    const cid = this.safeClientId(clientId);
    if (!cid) return { ok: false, error: "invalid client id" };
    const s = Math.round(Number(stars));
    if (!Number.isFinite(s) || s < 1 || s > 5) return { ok: false, error: "pick 1 to 5 stars" };
    const b = this.sql<{ title: string }>`SELECT title FROM books WHERE id = ${bookId}`[0];
    if (!b) return { ok: false, error: "not-found" };
    const by = cleanName(byName);
    this.sql`
      INSERT INTO ratings (book_id, rater_id, stars, rater_name, created_at)
      VALUES (${bookId}, ${cid}, ${s}, ${by}, ${Date.now()})
      ON CONFLICT(book_id, rater_id) DO UPDATE SET
        stars = excluded.stars, rater_name = excluded.rater_name, created_at = excluded.created_at`;
    const agg = this.sql<{ avg: number; n: number }>`
      SELECT COALESCE(AVG(stars), 0) AS avg, COUNT(*) AS n FROM ratings WHERE book_id = ${bookId}`[0];
    this.broadcastLibrary("rated", cid, by, b.title);
    return {
      ok: true,
      ratingAvg: Number(agg?.avg) || 0,
      ratingCount: Number(agg?.n) || 0,
      myRating: s,
    };
  }

  addComment(
    bookId: string,
    clientId: string,
    byName: string,
    look: number,
    body: string,
  ): { ok: boolean; error?: string; comment?: BookComment } {
    const cid = this.safeClientId(clientId);
    if (!cid) return { ok: false, error: "invalid client id" };
    const text = cleanNote(body, MAX_NOTE);
    if (!text) return { ok: false, error: "write a note first" };
    const b = this.sql<{ title: string }>`SELECT title FROM books WHERE id = ${bookId}`[0];
    if (!b) return { ok: false, error: "not-found" };
    const by = cleanName(byName);
    const authorLook = Math.abs(Number(look) | 0) % 8;
    const id = crypto.randomUUID();
    const now = Date.now();
    this.sql`
      INSERT INTO comments (id, book_id, author_id, author_name, author_look, body, created_at)
      VALUES (${id}, ${bookId}, ${cid}, ${by}, ${authorLook}, ${text}, ${now})`;
    this.broadcastLibrary("commented", cid, by, b.title);
    return {
      ok: true,
      comment: { id, bookId, authorName: by, authorLook, body: text, createdAt: now, mine: true },
    };
  }

  removeComment(bookId: string, commentId: string, clientId: string, byName: string): SimpleResult {
    const rows = this.sql<{ author_id: string; book_id: string }>`
      SELECT author_id, book_id FROM comments WHERE id = ${commentId}`;
    const c = rows[0];
    if (!c || c.book_id !== bookId) return { ok: false, error: "not-found" };
    const cid = this.safeClientId(clientId);
    if (!cid || c.author_id !== cid) return { ok: false, error: "you can only remove your own notes" };
    this.sql`DELETE FROM comments WHERE id = ${commentId}`;
    const b = this.sql<{ title: string }>`SELECT title FROM books WHERE id = ${bookId}`[0];
    this.broadcastLibrary("uncommented", cid, cleanName(byName), b?.title ?? "a book");
    return { ok: true };
  }

  /** the PDF itself may only be fetched while the room's shared timer is on a break */
  allowRead(bookId: string): { ok: boolean; error?: string; size?: number } {
    const b = this.sql<{ size: number }>`SELECT size FROM books WHERE id = ${bookId}`[0];
    if (!b) return { ok: false, error: "not-found" };
    if (this.timer.mode !== "break") return { ok: false, error: BREAK_ONLY_CODE };
    return { ok: true, size: b.size };
  }
}

/* ================================================================== */
/* Worker HTTP API: /api/rooms/:room/books…                            */
/* ================================================================== */

interface RoomRpc {
  listBooks(clientId: string): Promise<BookSummary[]>;
  getBookDetail(bookId: string, clientId: string): Promise<BookDetail | null>;
  bookCount(): Promise<number>;
  addBook(meta: BookMeta): Promise<AddBookResult>;
  removeBook(bookId: string, clientId: string, byName: string): Promise<RemoveResult>;
  rateBook(
    bookId: string,
    clientId: string,
    byName: string,
    stars: number,
  ): Promise<{ ok: boolean; error?: string; ratingAvg?: number; ratingCount?: number; myRating?: number }>;
  addComment(
    bookId: string,
    clientId: string,
    byName: string,
    look: number,
    body: string,
  ): Promise<{ ok: boolean; error?: string; comment?: BookComment }>;
  removeComment(bookId: string, commentId: string, clientId: string, byName: string): Promise<SimpleResult>;
  allowRead(bookId: string): Promise<{ ok: boolean; error?: string; size?: number }>;
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function apiError(status: number, error: string, code?: string): Response {
  return json(code ? { error, code } : { error }, status);
}

/** translate a DO `{ ok:false, error }` into an HTTP error */
function fail(error: string | undefined): Response {
  if (error === "not-found") return apiError(404, "that book isn't on the shelf anymore");
  return apiError(400, error || "that didn't work");
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const len = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(len) && len > 64 * 1024) return {};
  try {
    const v = (await request.json()) as unknown;
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

type Identity={id:string;name:string};
async function handleApi(request: Request, env: Env, url: URL,user:Identity): Promise<Response> {
  // /api/rooms/:room/books[/:bookId[/file | /rating | /comments[/:commentId]]]
  const parts = url.pathname
    .split("/")
    .filter(Boolean)
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return "";
      }
    });
  if (parts[0] !== "api" || parts[1] !== "rooms" || parts.length < 4 || parts[3] !== "books") {
    return apiError(404, "not found");
  }
  const roomCode = parts[2];
  if (!ROOM_CODE_RE.test(roomCode)) return apiError(400, "that doesn't look like a room code");
  // getServerByName (not a bare idFromName stub) so onStart() has definitely run
  // before our custom RPC methods touch the Durable Object's SQLite tables
  const stub = (await getServerByName(env.Main, roomCode)) as unknown as RoomRpc;
  const method = request.method.toUpperCase();
  const bookId = parts[4];
  const tail = parts[5];

  try {
    /* ---------------- shelf ---------------- */

    if (parts.length === 4 && method === "GET") {
      return json({ books: await stub.listBooks(user.id) });
    }

    if (parts.length === 4 && method === "POST") {
      return await handleUpload(request, env, stub, roomCode,user);
    }

    if (!bookId || !BOOK_ID_RE.test(bookId)) return apiError(400, "invalid book id");

    /* ---------------- one book ---------------- */

    if (parts.length === 5 && method === "GET") {
      const detail = await stub.getBookDetail(bookId, user.id);
      return detail ? json(detail) : apiError(404, "that book isn't on the shelf anymore");
    }

    if (parts.length === 5 && method === "DELETE") {
      const body = await readJson(request);
      const clientId = user.id;
      const res = await stub.removeBook(bookId, clientId, user.name);
      if (!res.ok) return fail(res.error);
      const key = bookKey(roomCode, bookId);
      await deletePdf(env.BOOKS, key, res.size);
      return json({ ok: true });
    }

    /* ---------------- the PDF (break time only) ---------------- */

    if (parts.length === 6 && tail === "file" && (method === "GET" || method === "HEAD")) {
      const allow = await stub.allowRead(bookId);
      if (!allow.ok) {
        return allow.error === BREAK_ONLY_CODE
          ? apiError(403, BREAK_ONLY_MESSAGE, BREAK_ONLY_CODE)
          : fail(allow.error);
      }
      if (!allow.size) return apiError(404, "missing book size");
      return await servePdf(request, env.BOOKS, bookKey(roomCode, bookId), allow.size);
    }

    /* ---------------- ratings ---------------- */

    if (parts.length === 6 && tail === "rating" && method === "POST") {
      const body = await readJson(request);
      const res = await stub.rateBook(bookId, user.id, user.name, Number(body.stars));
      return res.ok ? json(res) : fail(res.error);
    }

    /* ---------------- notes ---------------- */

    if (parts.length === 6 && tail === "comments" && method === "POST") {
      const body = await readJson(request);
      const res = await stub.addComment(
        bookId,
        user.id,
        user.name,
        Number(body.look ?? 0),
        String(body.body ?? ""),
      );
      return res.ok ? json(res, 201) : fail(res.error);
    }

    if (parts.length === 7 && tail === "comments" && method === "DELETE") {
      const commentId = parts[6];
      if (!BOOK_ID_RE.test(commentId)) return apiError(400, "invalid note id");
      const body = await readJson(request);
      const res = await stub.removeComment(bookId, commentId, user.id, user.name);
      return res.ok ? json({ ok: true }) : fail(res.error);
    }

    return apiError(404, "not found");
  } catch (e) {
    console.error("bookshelf api failed", e);
    return apiError(500, "the bookshelf stumbled — try again");
  }
}

async function handleUpload(request: Request, env: Env, stub: RoomRpc, roomCode: string,user: Identity): Promise<Response> {
  const mb = Math.round(MAX_BOOK_BYTES / (1024 * 1024));
  const len = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(len) && len > MAX_BOOK_BYTES + 512 * 1024) {
    return apiError(413, `that PDF is too big — ${mb} MB max`);
  }
  if ((await stub.bookCount()) >= MAX_BOOKS_PER_ROOM) {
    return apiError(409, `the shelf is full (${MAX_BOOKS_PER_ROOM} books max) — remove one to make room`);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return apiError(400, "couldn't read the upload — try again");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return apiError(400, "choose a PDF file first");
  if (file.size === 0) return apiError(400, "that file is empty");
  if (file.size > MAX_BOOK_BYTES) return apiError(413, `that PDF is too big — ${mb} MB max`);

  const bytes = new Uint8Array(await file.arrayBuffer());
  // trust the bytes, not the extension or mime type: every PDF starts with "%PDF-"
  const isPdf =
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d; // -
  if (!isPdf) return apiError(415, "only PDF files can go on the shelf");

  const clientId = user.id;
  if (!CLIENT_ID_RE.test(clientId)) return apiError(400, "invalid client id");
  const name = user.name;
  const [clientTitle, clientAuthor] = [
    String(form.get("title") ?? ""),
    String(form.get("author") ?? ""),
  ];
  const title = cleanText(clientTitle || stripPdfExt(file.name), MAX_TITLE) || "untitled";
  const author = cleanText(clientAuthor, MAX_AUTHOR);

  const id = `v1-${crypto.randomUUID()}`;
  const key = bookKey(roomCode, id);
  await storePdf(env.BOOKS, key, bytes);
  const session = sessionKey(request);
  if (!(await env.Lobby.getByName("directory").authorize(session,roomCode))) {
    await deletePdf(env.BOOKS,key,bytes.length);
    return apiError(403,"Room access ended during upload.");
  }
  const res = await stub.addBook({ id, title, author, uploaderId: clientId, uploaderName: name, size: file.size });
  if (!res.ok) {
    await deletePdf(env.BOOKS, key, bytes.length);
    return apiError(409, res.error);
  }
  return json(res, 201);
}

function sessionKey(request:Request){
  return (request.headers.get("cookie")??"").split(/;\s*/).find(c=>c.startsWith(SESSION+"="))?.slice(SESSION.length+1)??"";
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin=request.headers.get("origin");
    if (origin && origin!==url.origin && !(url.hostname==="localhost" && /^http:\/\/(localhost|127\.0\.0\.1):5173$/.test(origin))) return apiError(403,"Invalid origin");
    const key=sessionKey(request);
    const directory=env.Lobby.getByName("directory");
    if(url.pathname==="/api/lobby"){
      if(request.method!=="POST"||!request.headers.get("content-type")?.startsWith("application/json"))return apiError(400,"Expected JSON");
      return directory.fetch(new Request(url,{method:"POST",headers:{"x-session":key,"cf-connecting-ip":request.headers.get("cf-connecting-ip")??"local"},body:JSON.stringify(await readJson(request))}));
    }
    const socket=/^\/parties\/main\/([A-Z0-9]{1,12})$/.exec(url.pathname);
    const code=socket?.[1]??/^\/api\/rooms\/([A-Z0-9]{1,12})\/books(?:\/|$)/.exec(url.pathname)?.[1];
    if(!code)return apiError(404,"Unknown route");
    const user=await directory.authorize(key,code);
    if(!user)return apiError(403,"Sign in and join this room first.");
    if(!socket)return handleApi(request,env,url,user as Identity);
    if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return apiError(400,"Expected websocket");
    url.search="";
    const ws=new Request(url,request);
    ws.headers.set("x-session",key);
    ws.headers.delete("x-partykit-props");
    return env.Main.getByName(code).fetch(ws);
  },
} satisfies ExportedHandler<Env>;

/* ================================================================== */
/* helpers                                                             */
/* ================================================================== */

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function cleanName(raw: unknown) {
  const s = String(raw ?? "")
    .replace(/[\u0000-\u001f]/g, "")
    .trim()
    .slice(0, 18);
  return s || "someone";
}

/** single-line text: strip control chars, collapse whitespace */
function cleanText(raw: unknown, max: number) {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

/** multi-line note text: keep newlines, drop other controls */
function cleanNote(raw: unknown, max: number) {
  return String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max)
    .trim();
}

function stripPdfExt(filename: string) {
  const base = String(filename ?? "").replace(/^.*[\\/]/, "");
  return base.replace(/\.pdf$/i, "").replace(/_+/g, " ");
}
