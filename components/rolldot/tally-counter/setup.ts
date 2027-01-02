import { counterMeshes, type Strip } from "./counter";
import type { Film } from "./film";
import type { Plan } from "./plan";
import { type Page, printTo } from "./prints";

/** Everything that is built and printed for a film. */
export type Print = {
  plan: Plan;
  label: Strip | null;
  line: Strip | null;
  figures: readonly Page[];
  words: readonly Page[];
  /** How many pixels high a figure is printed. */
  fine: number;
};

/** So many milliseconds the preview gives way to a driver that is still busy with the shaders. Then it waits for it. */
const PATIENCE = 10_000;
/** So often in a row it may stop half way. Where something changes with every frame it would never get done otherwise. */
const PAUSES = 60;

/** What stands between a new canvas and its first picture, in steps small enough not to hold the page up. */
export class Setup {
  /** What is still to be done, by its name: what is wanted twice is only done once. */
  private readonly jobs = new Map<string, () => void>();
  /** What every body and every page was wanted for last. */
  private readonly wanted = new Map<string, unknown>();
  private print: Print | null = null;
  private pauses = 0;
  /** The shaders are there and have been checked. */
  private sound = false;
  private readonly since = performance.now();
  private canvas: HTMLCanvasElement | null = null;

  constructor(readonly film: Film) {}

  /** Says what has to be there. Asked in every frame, and only what is new is done again. */
  want(print: Print) {
    if (this.print === print) return;
    this.print = print;
    const { plan, label, line, figures, words, fine } = print;
    const housing = JSON.stringify(plan);
    for (const [name, make] of Object.entries(counterMeshes(plan, label, line)))
      this.ask(
        `mesh ${name}`,
        housing +
          (name === "label"
            ? JSON.stringify(label)
            : name === "line"
              ? JSON.stringify(line)
              : ""),
        () => this.film.mesh(name, make()),
      );
    this.sheet(0, figures, fine, fine);
    this.sheet(1, words, fine * 2, fine / 2);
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
    for (const [name, job] of this.jobs) {
      this.jobs.delete(name);
      job();
      if (
        this.jobs.size &&
        performance.now() - start > ms &&
        ++this.pauses < PAUSES
      )
        return false;
    }
    this.pauses = 0;
    return true;
  }

  private ask(name: string, what: unknown, job: () => void): boolean {
    if (this.wanted.get(name) === what) return false;
    this.wanted.set(name, what);
    this.jobs.set(name, job);
    return true;
  }

  private sheet(
    slot: 0 | 1,
    pages: readonly Page[],
    wide: number,
    high: number,
  ) {
    const size = [wide, high, pages.length].join();
    // A new sheet is empty.
    if (
      this.ask(`sheet ${slot}`, size, () =>
        this.film.sheet(slot, wide, high, pages.length),
      )
    )
      pages.forEach((_, k) => {
        this.wanted.delete(`page ${slot} ${k}`);
        this.jobs.delete(`page ${slot} ${k}`);
      });
    let wet = false;
    pages.forEach((page, k) => {
      wet =
        this.ask(`page ${slot} ${k}`, page, () => {
          this.canvas ??= document.createElement("canvas");
          [this.canvas.width, this.canvas.height] = [wide, high];
          printTo(this.canvas, page);
          this.film.print(slot, k, this.canvas);
        }) || wet;
    });
    if (!wet) return;
    // Always the last one of its sheet.
    this.jobs.delete(`dry ${slot}`);
    this.jobs.set(`dry ${slot}`, () => this.film.dry(slot));
  }
}
