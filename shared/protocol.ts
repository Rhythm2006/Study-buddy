import type { Delivery, Gift, Home } from "./home";
import type { Pet } from "./pets";
import type { LibraryEvent } from "./books";
import type { Dir } from "./layout";

export interface PlayerState {
  id: string;
  name: string;
  look: number;
  pet: Pet;
  petName: string;
  mug: number;
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  seat: number | null;
  emote: string | null;
  emoteAt: number;
  /** title of the book this player is reading right now, or null */
  reading: string | null;
}

export type TimerMode = "focus" | "break";

export interface TimerState {
  /** true while the clock is counting down */
  running: boolean;
  /** true when a session was frozen because everyone left the table */
  paused: boolean;
  mode: TimerMode;
  /** epoch ms when the current phase ends, 0 unless running */
  endsAt: number;
  /** ms left in the current phase; authoritative while paused or idle */
  remaining: number;
  /** length of the current phase in ms */
  duration: number;
  startedBy: string | null;
}

export interface Snapshot {
  t: "snapshot";
  /** server clock, used to align the shared timer */
  now: number;
  you: string;
  room: string;
  goals:Record<string,{text:string;done:boolean}>;
  track?:number;
  tape?:number;
  pattern?:number[];
  roster: Record<string,string>;
  seatedCount: number;
  players: PlayerState[];
  home: Home;
  seats: (string | null)[];
  timer: TimerState;
}

export type ClientMsg =
  | {t:"key";note:number}
  | {t:"track"; track:number}
  | {t:"tape"; track:number}
  | {t:"pad";pad:number}
  | {t:"phone"; to:string; text:string}
  | {t:"goal";text:string;done:boolean}
  | {t:"jam";url:string}
  | {t:"chat";text:string}
  | import("../party/games").Play
  | { t:"gate"; outside:boolean }
  | { t: "hello"; compact?: boolean; name: string; look: number; pet?: Pet; petName?: string; mug?: number; offset?: number }
  | { t:"gift"; kind:Gift; to:string; text?:string }
  | { t:"decorate"; theme:Home["theme"] }
  | { t: "move"; outside?: boolean; x: number; y: number; dir: Dir; moving: boolean }
  | { t: "sit"; seat: number }
  | { t: "stand" }
  | { t: "emote"; emote: string }
  | { t: "reading"; title: string | null }
  | { t: "timer"; action: "start" | "skip" | "reset" };

export type Positions = {t:"positions"; moves:[string,number,number,Dir,boolean][]};
export type Phone = {t:"phone"; from:string; by:string; text:string};
export type ServerMsg = Phone | {t:"key";note:number} | {t:"jam";jam:import("./jam").Jam|null} | {t:"chat";id:string;text:string} | Positions | import("../party/games").GameView | Snapshot | LibraryEvent | Delivery;
