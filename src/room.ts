import Phaser from "phaser";
import { ROOM_H, ROOM_W } from "../shared/layout";
import { RoomScene } from "./game/scenes/RoomScene";

const game = new Phaser.Game({
  // Direct 2D drawing avoids uploading the two dynamic canvas textures
  // to WebGL on every refresh, especially costly on software GL.
  type: Phaser.CANVAS,
  parent: "game",
  width: ROOM_W,
  height: ROOM_H,
  transparent: true,
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  banner: false,
  disableContextMenu: true,
  scale: {
    mode: Phaser.Scale.NONE,
    autoCenter: Phaser.Scale.NO_CENTER,
  },
  audio: { noAudio: true },
  scene: [RoomScene],
});

/**
 * The game renders at 320x180. Blow it up by whole-number multiples only so
 * every pixel stays square and crisp at any window size.
 */
function fitCanvas() {
  const canvas = document.querySelector<HTMLCanvasElement>("#game canvas");
  if (!canvas) return;
  const raw = Math.min(window.innerWidth / ROOM_W, window.innerHeight / ROOM_H);
  const zoom = raw >= 1 ? Math.floor(raw) : raw;
  canvas.style.width = `${Math.round(ROOM_W * zoom)}px`;
  canvas.style.height = `${Math.round(ROOM_H * zoom)}px`;
}

window.addEventListener("resize", fitCanvas);
window.addEventListener("orientationchange", () => setTimeout(fitCanvas, 120));
game.events.once(Phaser.Core.Events.READY, fitCanvas);
requestAnimationFrame(fitCanvas);
setTimeout(fitCanvas, 60);
