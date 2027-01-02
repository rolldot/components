import type { Moment } from "./action";
import { Film, type Quality, type Shot } from "./film";
import type { Shape } from "./shape";
import type { Split } from "./split";
import { meshesFor } from "./stage";
import { printBench, printPieces, type Setting, type Wording } from "./words";

/** So many milliseconds the preview gives way to a driver that is still busy with the shaders. Then it waits for it. */
const PATIENCE = 10_000;
/** The quick picture of a film that plays, and the finished one of a render or of a film that stands still. */
export const LIVE: Quality = { samples: 4, map: 1024, domes: 3 };
export const FINE: Quality = { samples: 96, map: 2048, domes: 2 };

/** What stands between a new canvas and its first picture, in steps small enough not to hold the page up. */
export class Setup {
  readonly film: Film;
  private jobs: (() => void)[] = [];
  private shape = "";
  private bench = "";
  private words = "";
  private sound = false;
  private rehearsed = false;
  private readonly since = performance.now();
  private readonly paper = document.createElement("canvas");

  constructor(canvas: HTMLCanvasElement) {
    this.film = new Film(canvas);
  }

  /** Bodies, for the shape of the picture. */
  build(shape: Shape) {
    const key = JSON.stringify(shape);
    if (this.shape === key) return;
    this.shape = key;
    for (const [name, make] of Object.entries(meshesFor(shape)))
      this.jobs.push(() => this.film.mesh(name, make()));
  }

  /** Works for about `ms` milliseconds, and without a number until it is done. True once everything is there. */
  work(ms = Number.POSITIVE_INFINITY): boolean {
    if (!this.sound) {
      if (
        Number.isFinite(ms) &&
        !this.film.compiled &&
        performance.now() - this.since < PATIENCE
      )
        return false;
      this.film.check();
      this.sound = true;
    }
    const start = performance.now();
    while (this.jobs.length) {
      this.jobs.shift()?.();
      if (this.jobs.length && performance.now() - start > ms) return false;
    }
    return true;
  }

  /** Prints what is not on its sheet yet. */
  print(
    now: Moment,
    split: Split,
    shape: Shape,
    setting: Setting,
    wording: Wording,
    size: number,
    face: unknown,
  ) {
    const { film } = this;
    const paper = this.paper;
    const fine = size > 2600 ? 4096 : size > 1400 ? 2048 : 1024;
    const same = JSON.stringify([
      fine,
      shape,
      split,
      wording,
      this.faces(face),
    ]);
    if (this.bench !== same) {
      const [w, h] = [Math.max(2048, fine), Math.max(2048, fine) / 4];
      film.sheet(0, w, h, 1);
      film.sheet(1, fine, fine / 2, 3);
      [paper.width, paper.height] = [w, h];
      printBench(paper, split, shape, setting, wording);
      film.print(0, 0, paper);
      film.dry(0);
      this.bench = same;
      this.words = "";
    }
    const words = JSON.stringify([now.part, now.dollars, now.percents, now.q]);
    if (this.words === words) return;
    [paper.width, paper.height] = [fine, fine / 2];
    printPieces(paper, now, shape, setting, wording, (k) =>
      film.print(1, k, paper),
    );
    film.dry(1);
    this.words = words;
  }

  private steps: (() => void)[] | null = null;
  private asked = 0;
  /** Draws every kind of picture once before the film is seen, one in each frame. True once the graphics card is done with it. */
  rehearse(shots: readonly Shot[]): boolean {
    if (this.rehearsed) return true;
    const { film } = this;
    this.steps ??= [
      ...shots.map((shot) => () => film.rehearse([shot], [LIVE])),
      () => film.rehearse(shots.slice(-1), [FINE]),
    ];
    const step = this.steps.shift();
    if (step) {
      step();
      this.asked = performance.now();
      return false;
    }
    this.rehearsed = film.rehearsed || performance.now() - this.asked > 2000;
    return this.rehearsed;
  }

  private face: unknown;
  private arrived = 0;
  /** A typeface that arrives late has everything printed again. */
  private faces(face: unknown) {
    if (this.face !== face) this.arrived++;
    this.face = face;
    return this.arrived;
  }
}
