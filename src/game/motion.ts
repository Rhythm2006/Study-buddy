// Accessibility and performance are independent: Light keeps every animation.
const system = matchMedia("(prefers-reduced-motion: reduce)");
const key = "cozy-study:motion";
let mode = localStorage.getItem(key) ?? "auto";
export const reducedMotion = () => mode === "still" || (mode === "auto" && system.matches);
export const lightMotion = () => mode === "light";

export function installMotion(select: HTMLSelectElement) {
  const enable = document.getElementById("enable-motion")!;
  const update = () => {
    select.value = mode;
    select.options[0].text = system.matches ? "System · reduced motion" : "System · animated";
    enable.hidden = !reducedMotion();
  };
  select.onchange = () => {
    mode = select.value;
    localStorage.setItem(key, mode);
    update();
  };
  enable.onclick = () => {
    select.value = "light";
    select.dispatchEvent(new Event("change"));
  };
  system.addEventListener("change", update);
  update();
}
