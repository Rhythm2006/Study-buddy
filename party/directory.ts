import type { StudyRoom } from "./server";
import { DurableObject } from "cloudflare:workers";
import { getServerByName } from "partyserver";
import { ROOM_CODE_RE } from "../shared/books";
import { petChoice } from "../shared/pets";

const DAY = 86400000;
export const SESSION = "study_session";
const token = () => crypto.randomUUID().replaceAll("-", "");
const utf = new TextEncoder();
async function derive(password: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", utf.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bytes = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: utf.encode(salt), iterations: 100000 },
    key,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
function reply(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (cookie !== undefined)
    headers.set(
      "Set-Cookie",
      SESSION + "=" + cookie + "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=" + (cookie ? 2592000 : 0),
    );
  return Response.json(data, { status, headers });
}
const fail = (error: string, status = 400) => reply({ error }, status);

export class Directory extends DurableObject<{ Main: DurableObjectNamespace<StudyRoom> }> {
  constructor(ctx: DurableObjectState, env: { Main: DurableObjectNamespace<StudyRoom> }) {
    super(ctx, env);
    ctx.storage.sql.exec(`
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE,salt TEXT,hash TEXT,look INTEGER DEFAULT 0,pet TEXT DEFAULT 'none',seconds INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY,uid TEXT,expires INTEGER);
 CREATE TABLE IF NOT EXISTS limits(ip TEXT PRIMARY KEY,n INTEGER,until INTEGER);
 CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,title TEXT,owner TEXT,mode TEXT,invite TEXT,online INTEGER,seen INTEGER,deleting INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS members(code TEXT,uid TEXT,blocked INTEGER DEFAULT 0,PRIMARY KEY(code,uid));
 CREATE INDEX IF NOT EXISTS by_user ON members(uid);
 CREATE INDEX IF NOT EXISTS by_seen ON rooms(seen);
 `);
    if (!this.rows("PRAGMA table_info(rooms)").some(c => c.name === "world"))
      this.rows("ALTER TABLE rooms ADD COLUMN world TEXT NOT NULL DEFAULT 'sakura'");
  }
  private rows(query: string, ...params: (string | number)[]) {
    return this.ctx.storage.sql.exec(query, ...params).toArray() as Record<string, any>[];
  }
  private user(key: string) {
    return this.rows(
      "SELECT id,name,look,pet,seconds,expires FROM users JOIN sessions ON uid=id WHERE key=? AND expires>?",
      key,
      Date.now(),
    )[0];
  }
  private room(code: string) {
    return this.rows("SELECT * FROM rooms WHERE code=? AND deleting=0", code)[0];
  }
  private membership(code: string, uid: string) {
    return this.rows("SELECT blocked FROM members WHERE code=? AND uid=?", code, uid)[0];
  }
  authorize(key: string, code: string): { id: string; name: string; world:string } | null {
    const u = this.user(key);
    const room=this.room(code);
    if (!u || !room || this.membership(code, u.id)?.blocked !== 0) return null;
    return { id: u.id, name: u.name, world:room.world };
  }
  profile(uid: string, look: number, pet: string) {
    if (Number.isInteger(look) && look >= 0 && look < 8)
      this.rows("UPDATE users SET look=?,pet=? WHERE id=?", look, petChoice(pet), uid);
  }
  presence(code: string, online: number, focus: Record<string, number>) {
    this.rows("UPDATE rooms SET online=?,seen=? WHERE code=? AND deleting=0", online, Date.now(), code);
    for (const [uid, seconds] of Object.entries(focus))
      this.rows("UPDATE users SET seconds=seconds+? WHERE id=?", seconds, uid);
  }
  private async schedule() {
    const time = Date.now() + 60000;
    if (((await this.ctx.storage.getAlarm()) ?? Infinity) > time) await this.ctx.storage.setAlarm(time);
  }
  async alarm() {
    const now = Date.now();
    this.rows("DELETE FROM sessions WHERE expires<=?", now);
    this.rows("DELETE FROM limits WHERE until<=?", now);
    // Check the actual room before expiring, even after an interrupted presence update.
    const due = this.rows(
      "SELECT * FROM rooms WHERE deleting>0 OR seen<=? ORDER BY deleting DESC,seen LIMIT 1",
      now - 7 * DAY,
    )[0];
    if (due) {
      await this.ctx.storage.setAlarm(now + 60000);
      const stub = await getServerByName(this.env.Main, due.code);
      if (due.deleting===2) {
        await stub.closeRoom();
      }
      const active = await stub.occupancy();
      if (active) this.presence(due.code, active, {});
      else {
        this.rows(
          "UPDATE rooms SET deleting=1 WHERE code=? AND seen=? AND online=? AND deleting=0 ",
          due.code,
          due.seen,
          due.online,
        );
        if (this.rows("SELECT code FROM rooms WHERE code=? AND deleting>0", due.code).length) {
          const result = await stub.purgeBatch();
          if (result === "busy")
            this.rows("UPDATE rooms SET deleting=0,seen=? WHERE code=? AND deleting=1", Date.now(), due.code);
          if (result === "done") {
            this.rows("DELETE FROM members WHERE code=?", due.code);
            this.rows("DELETE FROM rooms WHERE code=?", due.code);
          }
        }
      }
    }
    const next = this.rows("SELECT MIN(CASE WHEN deleting>0 THEN 0 ELSE seen END) AS first FROM rooms")[0].first;
    if (next != null) await this.ctx.storage.setAlarm(Math.max(Date.now() + 10000, next + 7 * DAY));
    else if (this.rows("SELECT 1 FROM sessions LIMIT 1").length) await this.ctx.storage.setAlarm(now + DAY);
  }
  async fetch(req: Request) {
    const b = (await req.json()) as Record<string, unknown>;
    if (!b || typeof b !== "object") return fail("Invalid request");
    const key = req.headers.get("x-session") || "",
      now = Date.now();
    const action = b.action;
    if (action === "logout") {
      this.rows("DELETE FROM sessions WHERE key=?", key);
      return reply({}, 200, "");
    }
    if (action === "signup" || action === "login") {
      const name = String(b.name ?? "").trim(),
        password = String(b.password ?? "");
      if (!/^[a-z0-9_-]{3,18}$/i.test(name) || password.length < 10 || password.length > 128)
        return fail("Use 3–18 letters, digits, underscores or hyphens and a password of 10–128 characters.");
      const ip = req.headers.get("cf-connecting-ip") || "local";
      this.rows("DELETE FROM limits WHERE ip=? AND until<=?", ip, now);
      this.rows("INSERT INTO limits VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET n=n+1", ip, now + 600000);
      if (this.rows("SELECT n FROM limits WHERE ip=?", ip)[0].n > 20)
        return fail("Too many attempts. Try again in ten minutes.", 429);
      const old = this.rows("SELECT * FROM users WHERE name=?", name)[0];
      const salt = old?.salt ?? token();
      const hash = await derive(password, salt);
      let uid = old?.id;
      if (action === "signup") {
        if (old || this.rows("SELECT id FROM users WHERE name=?", name).length)
          return fail("That username is taken.");
        uid = token();
        this.rows("INSERT INTO users(id,name,salt,hash) VALUES(?,?,?,?)", uid, name, salt, hash);
      } else if (!old || !crypto.subtle.timingSafeEqual(utf.encode(old.hash), utf.encode(hash)))
        return fail("Username or password incorrect.", 401);
      const sid = token();
      this.rows("DELETE FROM sessions WHERE key=?", key);
      this.rows("INSERT INTO sessions VALUES(?,?,?)", sid, uid, now + 30 * DAY);
      await this.schedule();
      return reply({ user: this.user(sid) }, 200, sid);
    }
    const user = this.user(key);
    if (!user) return action === "home" ? reply({ user: null }) : fail("Please sign in again.", 401);
    const uid = user.id;
    if (action === "home") {
      const rooms = this.rows(
        `SELECT r.code,title,mode,world,owner=? AS mine,CASE WHEN seen>? THEN online ELSE 0 END AS online,seen,
 CASE WHEN owner=? AND mode='private' THEN invite END AS invite
 FROM rooms r LEFT JOIN members m ON r.code=m.code AND m.uid=? WHERE deleting=0 AND (mode='public' OR m.blocked=0) AND COALESCE(m.blocked,0)=0 ORDER BY mine DESC,online DESC,seen DESC LIMIT 150`,
        uid,
        now - 120000,
        uid,
        uid,
      );
      return reply({ user, rooms });
    }
    let code = String(b.code ?? "").toUpperCase();
    if (action === "create") {
      const title = String(b.title ?? "").trim();
      if (!title || title.length > 48) return fail("Choose a room name up to 48 characters.");
      if (this.rows("SELECT COUNT(*) AS n FROM rooms WHERE owner=? AND deleting=0", uid)[0].n >= 10)
        return fail("You already own ten rooms.");
      code = token().slice(0, 12).toUpperCase();
      this.rows(
        "INSERT INTO rooms VALUES(?,?,?,?,?,0,?,0,?)",
        code,
        title,
        uid,
        b.mode === "public" ? "public" : "private",
        token(),
        now,
        b.world === "night" ? "night" : "sakura",
      );
      this.rows("INSERT INTO members VALUES(?,?,0)", code, uid);
      await this.schedule();
      return reply({ code });
    }
    if (!ROOM_CODE_RE.test(code)) return fail("Enter a valid room code.");
    let room = this.room(code);
    if (!room && action === "join" && !this.rows("SELECT 1 FROM rooms WHERE code=?", code).length) {
      const stub = await getServerByName(this.env.Main, code);
      if (await stub.hasLegacy()) {
        this.rows(
          "INSERT OR IGNORE INTO rooms VALUES(?,?,?, 'legacy','',0,?,0,'sakura')",
          code,
          "Study room " + code,
          "",
          now,
        );
        await this.schedule();
        room = this.room(code);
      }
    }
    if (!room) return fail("Room not found or expired.", 404);
    if (action === "join") {
      const member = this.membership(code, uid);
      if (member?.blocked || (!member && room.mode === "private" && b.invite !== room.invite))
        return fail("Ask the owner for a current private invite.", 403);
      this.rows("INSERT OR IGNORE INTO members VALUES(?,?,0)", code, uid);
      return reply({
        code,
        invite: room.owner === uid && room.mode === "private" ? room.invite : null,
        world: room.world,
        privateGuest: room.mode === "private" && room.owner !== uid,
      });
    }
    if (room.owner !== uid) return fail("Only the owner can manage this room.", 403);
    if (action === "delete") {
      // Hide immediately and persist the cleanup job before contacting the room.
      this.rows("UPDATE rooms SET deleting=2 WHERE code=? AND owner=?",code,uid);
      await this.schedule();
      const stub=await getServerByName(this.env.Main,code);
      await stub.closeRoom();
      return reply({deleted:true});
    }
    if (action === "rotate") this.rows("UPDATE rooms SET invite=? WHERE code=?", token(), code);
    else if (action === "block" || action === "restore") {
      const target = String(b.uid);
      if (target === uid) return fail("You own this room.");
      this.rows(
        "UPDATE members SET blocked=? WHERE code=? AND uid=?",
        action === "block" ? 1 : 0,
        code,
        target,
      );
      if (action === "block") {
        this.rows("UPDATE rooms SET invite=? WHERE code=?", token(), code);
        const stub = await getServerByName(this.env.Main, code);
        await stub.kick(target);
      }
    } else if (action !== "manage") return fail("Unknown action.");
    return reply({
      members: this.rows(
        "SELECT uid,name,blocked FROM members JOIN users ON id=uid WHERE code=? AND uid<>?",
        code,
        uid,
      ),
      invite: this.room(code)?.invite,
    });
  }
}
