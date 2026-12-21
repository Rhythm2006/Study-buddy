import { instruments, steps } from "../../shared/night";
import { beatStep, bpm } from "./radio";

export function beatLab(dialog: HTMLDialogElement, press: (pad: number) => void) {
  const grid = document.createElement("div"),
    info = document.createElement("p");
  grid.className = "pads";
  const pads: HTMLButtonElement[] = [];
  for (const instrument of instruments) {
    const label = document.createElement("span");
    label.textContent = instrument;
    grid.append(label);
    for (let i = 0; i < steps; i++) {
      const b = document.createElement("button"),
        pad = pads.length;
      b.setAttribute("aria-label", instrument + " " + (i + 1));
      b.onclick = () => press(pad);
      b.style.setProperty("--pad", ["#ff2451", "#ff8052", "#ffcf6f", "#6fc6ff"][Math.floor(i / 4)]);
      pads.push(b);
      grid.append(b);
    }
  }
  dialog.append(info, grid);
  let last = -1,
    tempo = -1;
  return (now: number, track: number, pattern: number[]) => {
    if (tempo !== bpm[track]) {
      tempo = bpm[track];
      info.textContent = tempo + " BPM  /  Tap steps to build a loop together. Changes play on both floors.";
    }
    const current = beatStep(now, track) % steps;
    pads.forEach((pad, i) => {
      const active = String(!!(pattern[Math.floor(i / steps)] & (1 << (i % steps))));
      if (pad.getAttribute("aria-pressed") !== active) pad.setAttribute("aria-pressed", active);
      if (current !== last) pad.classList.toggle("playing", i % steps === current);
    });
    last = current;
  };
}
