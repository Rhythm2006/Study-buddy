import { BREAK_MS, FOCUS_MS } from "./layout";
import type { TimerState } from "./protocol";

/**
 * Pure timer transitions, shared by the room server and the client's solo
 * fallback so both behave identically.
 *
 *   idle --start--> focus --(time up)--> break --(time up)--> idle
 *     ^               |                    |
 *     |               +--(everyone stands)---+--> paused (same phase, frozen)
 *     |                                        |
 *     +------------ reset ---------------------+--(someone sits)--> resumes
 */

export function idleTimer(): TimerState {
  return {
    running: false,
    paused: false,
    mode: "focus",
    endsAt: 0,
    remaining: FOCUS_MS,
    duration: FOCUS_MS,
    startedBy: null,
  };
}

export function remainingMs(t: TimerState, now: number): number {
  return t.running ? Math.max(0, t.endsAt - now) : t.remaining;
}

/** start a fresh focus session, or resume a paused one from where it stopped */
export function startOrResume(t: TimerState, now: number, by: string | null): TimerState {
  if (t.running) return t;
  if (t.paused) {
    return { ...t, paused: false, running: true, endsAt: now + Math.max(0, t.remaining) };
  }
  return {
    running: true,
    paused: false,
    mode: "focus",
    endsAt: now + FOCUS_MS,
    remaining: FOCUS_MS,
    duration: FOCUS_MS,
    startedBy: by,
  };
}

/** freeze the clock exactly where it is */
export function pauseTimer(t: TimerState, now: number): TimerState {
  if (!t.running) return t;
  return { ...t, running: false, paused: true, endsAt: 0, remaining: Math.max(0, t.endsAt - now) };
}

/** focus -> break, break -> idle. A phase with nobody seated starts out paused. */
export function flipTimer(t: TimerState, now: number, seated: boolean): TimerState {
  if (t.mode !== "focus") return idleTimer();
  return {
    running: seated,
    paused: !seated,
    mode: "break",
    endsAt: seated ? now + BREAK_MS : 0,
    remaining: BREAK_MS,
    duration: BREAK_MS,
    startedBy: null,
  };
}
