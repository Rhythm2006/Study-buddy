import type Phaser from "phaser";
import type { Pet } from "../../../shared/pets";

// Each portrait doubles as the in-room sprite. The last rows are the paws.
const patterns: Record<Pet, [string, string, string]> = {
  cat: ["#ef9e57", "#b45a42", `
..#.....#
.#a#...#a#
.#ap###pa#
.#aababaa#
#aaaaaaaaa#
#a#aaaaa#a#
#apwwnwwpa#
.#awwwwwa#..#
..#aawaa#..#a#
..#awwwa###a#
..#awwwaba##
..#bb#bb##
...##.##`],
  pup: ["#dfab79", "#905048", `
...######
.##baawaa##
#bbaawwwabb#
#bbaawwwabb#
#ba#awwa#ab#
#bapwnnwpab#
.##awwwwa##
...#rrrr#..#
...#awwa###a#
...#awwaaaa#
...#bb#bb##
....##.##`],
  bunny: ["#fff1e4", "#d29da9", `
..##...##
.#aa#.#aa#
.#ap#.#pa#
.#ap#.#pa#
.#aa###aa#
.#aaaaaaa#
#aaaaaaaaa#
#a#aaaaa#a#
#apaanaapa#
.#aaaaaaa#
..#baaab###
..#aaaaba#
..#bb#bb##
...##.##`],
  fox: ["#f17a40", "#9e4237", `
.#.......#
#b#.....#b#
#ap#####pa#
#apaaaaapa#
#aaaaaaaaa#
#a#aaaaa#a#..##
#wwaawaaww#.#ww#
.#wwwnwww#.#wa#
..##www##.#aa#
...#awa###aa#
...#awaaaaa#
...#bb#bb##
....##.##`],
  frog: ["#91ce82", "#449378", `
..###...###
.#aaa###aaa#
.#a#aaaaa#a#
#aaaaaaaaaaa#
#apaannnaapa#
.#aaaaaaaaa#
..#bwwwwwb#
.#aawwwwwaa#
#abaawwwaaba#
.###bb#bb###
....##.##`],
  chick: ["#ffdb73", "#ee913c", `
.....#.#
....#aa#
...######
..#aaaaaa#
.#aaaaaaaa#
.#a#aaaa#a#
.#apabbapa#
..#aaaaaa#
.#bawwwwab#
.#aawwwwaa#
..#baaaab#
...######
...bb..bb`],
  panda: ["#fff4df", "#523b52", `
.###....###
#bbb####bbb#
#bbaaaaaabb#
.#aaaaaaaa#
#abbbaabbba#
#abwbaabwba#
#apbaaaabpa#
.#aaannaaa#
..#aaaaaa#
..#bbbbbb#
..#bwwwwb#
..#bbaabb#
...##..##`],
  none: ["#957c91", "#957c91", `
...#####
..#.....#
.#.......#
#.........#
#.........#
#..aaaaa..#
#.........#
#.........#
.#.......#
..#.....#
...#####`],
};

export function portrait(pet: Pet) {
  const [a, b, pattern] = patterns[pet];
  const colors: Record<string, string> = {
    a, b, "#": pet === "none" ? a : "#372436", p: "#fb9291", n: "#563044", w: "#fff5dc", r: "#db4855",
  };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext("2d")!;
  const rows = pattern.trim().split("\n");
  const left = Math.floor((16 - Math.max(...rows.map(row => row.length))) / 2);
  rows.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell === ".") return;
    ctx.fillStyle = colors[cell];
    ctx.fillRect(left + x, 16 - rows.length + y, 1, 1);
  }));
  return canvas;
}

export class Companion {
  private sprite?: Phaser.GameObjects.Image;
  private x = 0;
  private y = 0;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  destroy() {
    this.sprite?.destroy();
    this.sprite = undefined;
  }

  follow(pet: Pet, x: number, y: number, seated: boolean, dt: number) {
    if (pet === "none") {
      if (this.sprite) this.destroy();
      return;
    }
    const key = "pet-" + pet;
    const tx = x + (x > 297 ? -14 : 14);
    const ty = Math.min(175, y + (seated && y < 110 ? -4 : 3));
    if (!this.sprite || this.sprite.texture.key !== key) {
      this.destroy();
      if (!this.scene.textures.exists(key)) this.scene.textures.addCanvas(key, portrait(pet));
      this.sprite = this.scene.add.image(tx, ty, key).setOrigin(0.5, 1);
      this.x = tx;
      this.y = ty;
    }
    const distance = Math.hypot(tx - this.x, ty - this.y);
    const k = distance > 55 ? 1 : 1 - Math.exp(-dt * 7);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    const time = this.scene.time.now;
    const hop = distance > 2 ? Math.abs(Math.sin(time / 105)) * 2 : 0;
    this.sprite.setPosition(Math.round(this.x), Math.round(this.y - hop))
      .setDepth(this.y + 0.1).setFlipX(this.x > x)
      .setScale(1, seated ? 0.8 : 1 + 0.04 * Math.sin(time / 440));
  }
}
