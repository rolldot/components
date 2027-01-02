import type { Film } from "./film";
import type { Draw, Paper } from "./paper";
import type { Size } from "./plan";
import { toasterMeshes } from "./toaster";

/** Everything that is built and printed for a film. Only the paper of the front card may change while it plays. */
export type Print = {
  size: Size;
  /** How many pixels wide the front card is printed. */
  fine: number;
  front: (paper: Paper) => Draw;
  others: readonly Draw[];
};

/** What stands between a new canvas and its first picture, in steps small enough not to hold the page up. */
export class Setup {
  private jobs: (() => void)[] = [];
  private print: Print | null = null;
  /** The size of the bodies that are there. Empty as long as they are not all of one toaster. */
  private built = "";
  private paper: Paper = { paper: "", ink: "" };
  /** What the front card is printed on by now. */
  private inked: Paper | null = null;
  /** The shaders are there and have been checked. */
  private sound = false;
  private canvas: HTMLCanvasElement | null = null;

  constructor(readonly film: Film) {}

  /** Says what has to be there. Asked in every frame, and nothing starts over that is wanted already. */
  want(print: Print, paper: Paper) {
    this.paper = paper;
    if (this.print !== print) {
      this.print = print;
      this.jobs = [...this.bodies(print.size), ...this.pages(print)];
    } else if (
      !this.jobs.length &&
      (this.inked?.paper !== paper.paper || this.inked.ink !== paper.ink)
    )
      this.jobs = [() => this.front(print)];
  }

  /** Works for about `ms` milliseconds, and without a number until it is done. True once everything is there. */
  work(ms = Number.POSITIVE_INFINITY): boolean {
    const start = performance.now();
    while (this.jobs.length) {
      this.jobs.shift()?.();
      if (this.jobs.length && performance.now() - start > ms) return false;
    }
    if (!this.sound) {
      if (Number.isFinite(ms) && !this.film.compiled) return false;
      this.film.check();
      this.sound = true;
    }
    return true;
  }

  private bodies(size: Size): (() => void)[] {
    const wanted = JSON.stringify(size);
    if (this.built === wanted) return [];
    // From the first one on they are a mixture, also for a size that was there a moment ago.
    this.built = "";
    return [
      ...Object.entries(toasterMeshes(size)).map(
        ([name, make]) =>
          () =>
            this.film.mesh(name, make()),
      ),
      () => {
        this.built = wanted;
      },
    ];
  }

  private pages(print: Print): (() => void)[] {
    const { film } = this;
    const [wide, high] = this.format(print, 0);
    return [
      () => film.sheet(0, wide, high, print.others.length),
      ...print.others.map(
        (draw, k) => () => film.print(0, k, this.draw(print, 0, draw)),
      ),
      () => film.dry(0),
      () => film.sheet(1, ...this.format(print, 1), 1),
      // The last one, so that it is printed on the paper that is wanted by then.
      () => this.front(print),
    ];
  }

  private front(print: Print) {
    const { film, paper } = this;
    film.print(1, 0, this.draw(print, 1, print.front(paper)));
    film.dry(1);
    this.inked = paper;
  }

  private format({ size: { card }, fine }: Print, slot: 0 | 1) {
    const wide = slot ? fine : fine / 2;
    return [wide, Math.round((wide * card.h) / card.w / 4) * 4] as const;
  }

  private draw(print: Print, slot: 0 | 1, page: Draw) {
    this.canvas ??= document.createElement("canvas");
    const canvas = this.canvas;
    [canvas.width, canvas.height] = this.format(print, slot);
    const c = canvas.getContext("2d", { willReadFrequently: true });
    if (!c) throw new Error("This browser has no canvas to print on.");
    page(c, canvas.width / print.size.card.w);
    return canvas;
  }
}
