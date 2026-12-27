import { useEffect, useLayoutEffect } from "react";

/**
 * Keeps text moving smoothly while the box that carries it is slowly scaled
 * or shifted.
 *
 * Chrome snaps glyphs to whole device pixels vertically for as long as the
 * matrix they are drawn with is axis-aligned, which turns a slow move into a
 * visible pixel-by-pixel crawl. A rotation far below anything an eye can see
 * is enough to take the text off that snapping path.
 *
 * Usage: `transform: \`scale(${s})${glide(moving)}\``. The appended string is
 * only a tag. The actual work happens after each commit, when one pass over
 * the document finds the tagged elements and tilts the text blocks inside
 * them through the CSS `rotate` property.
 *
 * This file gets pasted into other files by a build step, so it must not
 * leave anything but `useGlide` in the surrounding scope. That is why every
 * helper, type and piece of shared state sits inside the function below.
 */
export const useGlide: () => (moving: boolean) => string = (() => {
  /**
   * The 2×2 part of a transform, lettered like DOMMatrix:
   * x' = a·x + c·y and y' = b·x + d·y.
   */
  interface Linear {
    a: number;
    b: number;
    c: number;
    d: number;
  }

  /** What one element does to its own box, as read from its computed style. */
  interface Own {
    /** `transform` with the `scale` property already folded in. */
    linear: Linear;
    /** The `rotate` property in degrees. */
    turn: number;
    /** Whether a `rotate` property is set at all, even to zero. */
    turned: boolean;
    /** False when `transform` has any 3D part. */
    flat: boolean;
    /** How far the element pushes its content down, before `translate`. */
    drop: number;
  }

  /** Whole-number zoom and vertical offset built up from the page root. */
  interface Rest {
    factor: number;
    drop: number;
  }

  type Home =
    | { kind: "html"; el: HTMLElement }
    | { kind: "drawing"; el: SVGSVGElement; text: SVGTextElement }
    | { kind: "text"; el: SVGTextElement; root: SVGSVGElement | null };

  type Block =
    | { kind: "html"; el: HTMLElement; depth: number; moving: boolean }
    | {
        kind: "drawing";
        el: SVGSVGElement;
        depth: number;
        moving: boolean;
        texts: Set<SVGTextElement>;
      }
    | {
        kind: "text";
        el: SVGTextElement;
        depth: number;
        moving: boolean;
        root: SVGSVGElement | null;
      };

  interface Lean {
    el: HTMLElement | SVGElement;
    turn: number;
    shift?: { x: number; y: number };
  }

  /** What a pass left behind on an element, as the browser reads it back. */
  interface Trace {
    el: HTMLElement | SVGElement;
    rotate: string;
    translate: string | null;
  }

  // The tags are zero skews. They are already in the form a browser writes
  // back (one argument, canonical unit), so they survive a round trip
  // through the style attribute untouched, and a zero skew is exactly the
  // identity. Y before X is an order hand-written code hardly ever uses, so
  // a scene that happens to rest at zero skew is unlikely to look tagged.
  const RESTING_TAG = " skewY(0deg) skewX(0deg)";
  const MOVING_TAG = `${RESTING_TAG} skewY(0deg)`;
  // Cheap first cut for the selector engine; the patterns then decide.
  const TAG_QUERY = '[style*="skewY(0deg)" i]';
  const TAGGED = /skewY\(\s*0deg\s*\)\s*skewX\(\s*0deg\s*\)/i;
  const TAGGED_MOVING =
    /skewY\(\s*0deg\s*\)\s*skewX\(\s*0deg\s*\)\s*skewY\(\s*0deg\s*\)/i;

  // Skia stores glyph matrices in steps of 1/1024. Half a step would sit on
  // the rounding edge, so a fifth of a step is added as margin.
  const LEAN = 0.6 / 1024;
  // Needing more tilt than this means the text is drawn so small that
  // nobody can read it, and a real rotation is not worth it.
  const STEEPEST = Math.sin((5 * Math.PI) / 180);

  const UPRIGHT: Linear = { a: 1, b: 0, c: 0, d: 1 };
  const PIXELS = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?px$/i;
  // SVG containers whose content is not painted where it is written.
  const OFFSTAGE = new Set([
    "defs",
    "mask",
    "clipPath",
    "pattern",
    "symbol",
    "marker",
  ]);

  // Shared by every component on the page: one pass serves them all.
  let traces: Trace[] = [];
  let observer: ResizeObserver | null = null;
  const watched = new Set<Element>();

  // Scratch for the pass in progress, emptied when it ends. `leans` holds
  // the tilts decided so far. They are not in the DOM yet, so everything
  // that reads an ancestor has to look here first.
  const leans = new Map<Element, number>();
  const owns = new Map<Element, Own | null>();
  const chains = new Map<Element, Linear | null>();
  const rests = new Map<Element, Rest | null>();
  const stages = new Map<Element, boolean>();
  const homes = new Map<Element, Home | null>();

  const remember = <V extends object | boolean | null>(
    store: Map<Element, V>,
    el: Element,
    work: () => V,
  ): V => {
    const known = store.get(el);
    if (known !== undefined) return known;
    const fresh = work();
    store.set(el, fresh);
    return fresh;
  };

  const times = (m: Linear, n: Linear): Linear => ({
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
  });

  const scaled = (m: Linear, by: number): Linear => ({
    a: m.a * by,
    b: m.b * by,
    c: m.c * by,
    d: m.d * by,
  });

  const inverse = (m: Linear): Linear | null => {
    const det = m.a * m.d - m.b * m.c;
    if (!(Math.abs(det) > 1e-12)) return null;
    return { a: m.d / det, b: -m.b / det, c: -m.c / det, d: m.a / det };
  };

  const rotation = (deg: number): Linear => {
    // Most elements are not rotated; skipping the trigonometry for them
    // also keeps their matrices free of rounding noise.
    if (deg === 0) return UPRIGHT;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return { a: cos, b: sin, c: -sin, d: cos };
  };

  const degrees = (text: string): number => {
    const value = Number.parseFloat(text);
    // "grad" has to be tested before "rad", which it ends in.
    if (text.endsWith("grad")) return value * 0.9;
    if (text.endsWith("rad")) return (value * 180) / Math.PI;
    if (text.endsWith("turn")) return value * 360;
    return value;
  };

  const ratioOf = (text: string): number => {
    const value = Number.parseFloat(text);
    return text.endsWith("%") ? value / 100 : value;
  };

  const exceeds = (limit: number, ...values: number[]): boolean =>
    values.some((value) => Math.abs(value) > limit);

  const whole = (value: number, slack: number): boolean =>
    Math.abs(value - Math.round(value)) <= slack;

  const depthOf = (el: Element): number => {
    let depth = 0;
    for (let up = el.parentElement; up; up = up.parentElement) depth += 1;
    return depth;
  };

  /**
   * Whether children of `el` are drawn with perspective. `preserve-3d`
   * only passes on a perspective that exists further up; on its own it
   * distorts nothing.
   */
  const staged = (el: Element): boolean =>
    remember(stages, el, () => {
      const style = getComputedStyle(el);
      const perspective = style.getPropertyValue("perspective");
      if (perspective !== "" && perspective !== "none") return true;
      return (
        style.getPropertyValue("transform-style") === "preserve-3d" &&
        el.parentElement !== null &&
        staged(el.parentElement)
      );
    });

  /**
   * Reads an element's own transform. Null means the element shows its
   * content in a way a flat 2×2 matrix cannot describe, so neither it nor
   * anything inside it can be reasoned about.
   */
  const readOwn = (el: Element): Own | null =>
    remember(owns, el, () => {
      const style = getComputedStyle(el);

      const rotate = style.getPropertyValue("rotate").trim();
      const turned = rotate !== "" && rotate !== "none";
      // A second word is an axis, and that may turn the box out of the page.
      if (turned && /\s/.test(rotate)) return null;
      const turn = turned ? degrees(rotate) : 0;
      if (!Number.isFinite(turn)) return null;

      const transform = style.getPropertyValue("transform").trim();
      let matrix: DOMMatrixReadOnly | null = null;
      if (transform !== "" && transform !== "none") {
        try {
          matrix = new DOMMatrixReadOnly(transform);
        } catch {
          return null;
        }
      }
      if (matrix && !matrix.is2D) {
        if (exceeds(1e-9, matrix.m14, matrix.m24, matrix.m34)) return null;
        // Turning out of the page only distorts when something above
        // supplies a vanishing point. Without one the box is merely
        // drawn narrower, which the 2×2 part already says.
        if (
          exceeds(1e-6, matrix.m13, matrix.m31, matrix.m23, matrix.m32) &&
          el.parentElement !== null &&
          staged(el.parentElement)
        ) {
          return null;
        }
      }

      const scale = style.getPropertyValue("scale").trim();
      const parts = scale === "" || scale === "none" ? [] : scale.split(/\s+/);
      const [first = "1", second = first] = parts;
      const sx = ratioOf(first);
      const sy = ratioOf(second);
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) return null;

      // The `scale` property applies after `transform`, so it stretches
      // the output axes: x' by sx and y' by sy.
      return {
        linear: matrix
          ? {
              a: matrix.a * sx,
              b: matrix.b * sy,
              c: matrix.c * sx,
              d: matrix.d * sy,
            }
          : { a: sx, b: 0, c: 0, d: sy },
        turn,
        turned,
        flat: matrix === null || matrix.is2D,
        drop: (matrix ? matrix.f : 0) * sy,
      };
    });

  /**
   * Everything from the page root down to and including `el`, as one
   * matrix. A tilt already decided in this pass stands in for the
   * element's rotation.
   */
  const descend = (el: Element | null): Linear | null => {
    if (!el) return UPRIGHT;
    return remember(chains, el, () => {
      const above = descend(el.parentElement);
      const own = readOwn(el);
      if (!above || !own) return null;
      const turn = leans.get(el) ?? own.turn;
      return times(times(above, rotation(turn)), own.linear);
    });
  };

  /**
   * What one element contributes to keeping HTML text on the pixel grid,
   * or null when it takes the text off it.
   */
  const restStep = (el: Element): Rest | null => {
    const own = readOwn(el);
    if (!own) return null;
    // Text in a 3D transform or under a rotation is not on the grid, and
    // a rotation of zero is not worth telling apart from a real one.
    if (!own.flat || own.turned) return null;

    const { a, b, c, d } = own.linear;
    const factor = Math.round(a);
    if (factor < 1) return null;
    if (Math.abs(a - factor) > 1e-4 || Math.abs(d - factor) > 1e-4) return null;
    if (Math.abs(b) >= 1e-5 || Math.abs(c) >= 1e-5) return null;

    const style = getComputedStyle(el);
    let drop = own.drop;

    const translate = style.getPropertyValue("translate").trim();
    if (translate !== "" && translate !== "none") {
      // A percentage depends on the box size, which is rarely whole.
      const parts = translate.split(/\s+/);
      if (!parts.every((part) => PIXELS.test(part))) return null;
      const [, y = "0px", z = "0px"] = parts;
      if (Number.parseFloat(z) !== 0) return null;
      drop += Number.parseFloat(y);
    }

    if (factor > 1) {
      // Zooming about any other point moves the content by a distance
      // the matrix does not show, so only the corner origin is trusted.
      const origin = style.getPropertyValue("transform-origin").trim();
      const [x = "", y = ""] = origin.split(/\s+/);
      const atCorner =
        Math.abs(Number.parseFloat(x)) < 1e-6 &&
        Math.abs(Number.parseFloat(y)) < 1e-6;
      if (!atCorner) return null;
    }

    return { factor, drop };
  };

  const settle = (el: Element | null): Rest | null => {
    if (!el) return { factor: 1, drop: 0 };
    return remember(rests, el, () => {
      const above = settle(el.parentElement);
      if (!above || leans.has(el)) return null;
      const step = restStep(el);
      if (!step) return null;
      return {
        factor: above.factor * step.factor,
        // An offset set inside a zoomed ancestor is zoomed with it.
        drop: above.drop + above.factor * step.drop,
      };
    });
  };

  /**
   * HTML lays baselines out on whole pixels. They stay there as long as
   * everything above only zooms by whole factors and shifts by whole
   * device pixels.
   */
  const htmlRests = (el: HTMLElement, ratio: number): boolean => {
    const rest = settle(el);
    return (
      rest !== null &&
      whole(rest.factor * ratio, 2e-3) &&
      whole(rest.drop * ratio, 0.05)
    );
  };

  /**
   * SVG text has no layout to round its baseline, so the check is on the
   * one baseline a plain `<text>` has. Anything that gives it several
   * baselines, or a baseline other than the alphabetic one, is treated as
   * off the grid.
   */
  const textRests = (text: SVGTextElement, ratio: number): boolean => {
    const ys = text.y.baseVal;
    if (ys.numberOfItems > 1 || text.dy.baseVal.numberOfItems > 0) return false;
    if (text.querySelector("tspan[y], tspan[dy], textPath")) return false;

    const style = getComputedStyle(text);
    const dominant = style.getPropertyValue("dominant-baseline");
    if (dominant !== "auto" && dominant !== "alphabetic") return false;
    const alignment = style.getPropertyValue("alignment-baseline");
    if (alignment !== "auto" && alignment !== "baseline") return false;

    const screen = text.getScreenCTM();
    if (!screen) return false;
    if (Math.abs(screen.b) >= 1e-6 || Math.abs(screen.c) >= 1e-6) return false;

    const zoom = screen.d * ratio;
    if (Math.round(zoom) < 1 || !whole(zoom, 2e-3)) return false;

    const y = ys.numberOfItems === 1 ? ys.getItem(0).value : 0;
    return whole((screen.d * y + screen.f) * ratio, 0.05);
  };

  /**
   * The angle to slip in between `above` (page to parent, in device
   * pixels) and `own`, or null when none is needed or none would help.
   *
   * What matters is how much of x ends up in y on screen. With a rotation
   * by t in the middle that amount is p·sin t + q·cos t.
   */
  const leanFor = (above: Linear, own: Linear): number | null => {
    const p = above.d * own.a - above.b * own.b;
    const q = above.b * own.a + above.d * own.b;
    // The scene already tilts this text enough.
    if (Math.abs(q) >= LEAN) return null;
    // No rotation can reach the vertical axis, e.g. a box scaled to nothing.
    if (Math.abs(p) < 1e-9) return null;
    // Push further the way the scene already leans. Going the other way
    // could meet a later change in the scene halfway and land on zero.
    const side = q < 0 ? -1 : 1;
    const sine = (side * LEAN - q) / p;
    if (!Number.isFinite(sine) || Math.abs(sine) > STEEPEST) return null;
    return (Math.asin(sine) * 180) / Math.PI;
  };

  /** Finds the element that has to be tilted for text sitting in `host`. */
  const locate = (host: Element): Home | null =>
    remember(homes, host, () => {
      if (host instanceof SVGElement) {
        let text: SVGTextElement | null = null;
        for (let up: Element | null = host; up; up = up.parentElement) {
          if (up instanceof SVGTextElement) {
            text = up;
            break;
          }
        }
        // Titles, descriptions, style sheets: characters, but not drawn.
        if (!text) return null;

        // Walk to the top of this SVG fragment, noting on the way
        // whether the text is only a template for something else.
        let root: SVGSVGElement | null = null;
        let offstage = false;
        for (
          let up: Element | null = text.parentElement;
          up instanceof SVGElement;
          up = up.parentElement
        ) {
          if (OFFSTAGE.has(up.localName)) offstage = true;
          if (up instanceof SVGSVGElement) root = up;
        }

        if (!offstage) return { kind: "text", el: text, root };
        // A mask or pattern is painted wherever it is referenced, with
        // the matrix of that place. Tilting the template would not
        // carry over reliably, so the whole drawing is tilted instead.
        return root ? { kind: "drawing", el: root, text } : null;
      }

      for (let up: Element | null = host; up; up = up.parentElement) {
        if (!(up instanceof HTMLElement)) continue;
        // Inline boxes and `display: contents` ignore transforms.
        const display = getComputedStyle(up).display;
        if (display !== "inline" && display !== "contents") {
          return { kind: "html", el: up };
        }
      }
      return null;
    });

  const planHtml = (
    block: Extract<Block, { kind: "html" }>,
    ratio: number,
  ): Lean | null => {
    const above = descend(block.el.parentElement);
    const own = readOwn(block.el);
    // A rotation coming from a style sheet would be overridden by ours.
    if (!above || !own || own.turned) return null;
    if (!block.moving && htmlRests(block.el, ratio)) return null;
    const turn = leanFor(scaled(above, ratio), own.linear);
    return turn === null ? null : { el: block.el, turn };
  };

  const planDrawing = (
    block: Extract<Block, { kind: "drawing" }>,
    ratio: number,
  ): Lean | null => {
    const svg = block.el;
    const above = descend(svg.parentElement);
    const own = readOwn(svg);
    if (!above || !own || own.turned) return null;
    if (
      !block.moving &&
      Array.from(block.texts).every((text) => textRests(text, ratio))
    ) {
      return null;
    }
    // The screen matrix is the only place the viewBox zoom shows up, so
    // the svg's own share is whatever is left once the path down to its
    // parent is taken out of it.
    const back = inverse(above);
    const screen = svg.getScreenCTM();
    if (!back || !screen) return null;
    const turn = leanFor(scaled(above, ratio), times(back, screen));
    return turn === null ? null : { el: svg, turn };
  };

  const planText = (
    block: Extract<Block, { kind: "text" }>,
    ratio: number,
  ): Lean | null => {
    const text = block.el;
    // A tilted drawing already carries all of its text along.
    if (block.root && leans.has(block.root)) return null;
    const parent: Element | null = text.parentElement;
    if (!(parent instanceof SVGGraphicsElement)) return null;
    // The tilt needs `translate` for itself; the scene's one wins.
    if (text.style.getPropertyValue("translate") !== "") return null;
    const placed = getComputedStyle(text).getPropertyValue("translate");
    if (placed !== "" && placed !== "none") return null;

    const own = readOwn(text);
    if (!descend(parent) || !own || own.turned) return null;
    if (!block.moving && textRests(text, ratio)) return null;

    const outer = parent.getScreenCTM();
    const screen = text.getScreenCTM();
    if (!outer || !screen) return null;
    // The text's own matrix, in its parent's coordinates.
    const local = outer.inverse().multiply(screen);
    const sound = [local.a, local.b, local.c, local.d, local.e, local.f];
    if (!sound.every(Number.isFinite)) return null;

    const turn = leanFor(scaled(outer, ratio), local);
    if (turn === null) return null;

    let box: DOMRect;
    try {
      box = text.getBBox();
    } catch {
      return null;
    }
    // SVG elements turn about the origin of their coordinate system,
    // which can be far from the text. Moving the text back by the
    // distance its centre travelled leaves a turn about that centre.
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const px = local.a * cx + local.c * cy + local.e;
    const py = local.b * cx + local.d * cy + local.f;
    const spin = rotation(turn);
    return {
      el: text,
      turn,
      shift: {
        x: px - (spin.a * px + spin.c * py),
        y: py - (spin.b * px + spin.d * py),
      },
    };
  };

  const plan = (block: Block, ratio: number): Lean | null => {
    if (block.kind === "html") return planHtml(block, ratio);
    if (block.kind === "drawing") return planDrawing(block, ratio);
    return planText(block, ratio);
  };

  const watch = (el: Element, onResize: () => void): void => {
    if (watched.has(el) || typeof ResizeObserver === "undefined") return;
    if (!observer) observer = new ResizeObserver(() => onResize());
    watched.add(el);
    observer.observe(el);
  };

  const sweep = (): void => {
    // Take back the previous pass first, so every reading below shows the
    // scene as its author wrote it. If the scene has since put its own
    // value on a property, that value is no longer ours to remove.
    for (const trace of traces) {
      const style = trace.el.style;
      if (style.getPropertyValue("rotate") === trace.rotate) {
        style.removeProperty("rotate");
      }
      if (
        trace.translate !== null &&
        style.getPropertyValue("translate") === trace.translate
      ) {
        style.removeProperty("translate");
      }
    }
    traces = [];

    for (const el of watched) {
      if (el.isConnected) continue;
      observer?.unobserve(el);
      watched.delete(el);
    }

    const zones: { el: Element; moving: boolean }[] = [];
    for (const el of Array.from(document.querySelectorAll(TAG_QUERY))) {
      const style = el.getAttribute("style") ?? "";
      if (TAGGED.test(style)) {
        zones.push({ el, moving: TAGGED_MOVING.test(style) });
      }
    }
    if (zones.length === 0) return;

    try {
      const blocks = new Map<Element, Block>();
      for (const zone of zones) {
        const walker = document.createTreeWalker(zone.el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const host = node.parentElement;
          if (!host || !/\S/.test(node.nodeValue ?? "")) continue;
          const home = locate(host);
          if (!home) continue;

          const listed = blocks.get(home.el);
          if (listed) {
            if (zone.moving) listed.moving = true;
            if (listed.kind === "drawing" && home.kind === "drawing") {
              listed.texts.add(home.text);
            }
            continue;
          }
          // A rotate still present after the undo is the scene's own.
          if (home.el.style.getPropertyValue("rotate") !== "") continue;

          const shared = { depth: depthOf(home.el), moving: zone.moving };
          if (home.kind === "html") {
            blocks.set(home.el, { kind: "html", el: home.el, ...shared });
          } else if (home.kind === "drawing") {
            blocks.set(home.el, {
              kind: "drawing",
              el: home.el,
              texts: new Set([home.text]),
              ...shared,
            });
          } else {
            blocks.set(home.el, {
              kind: "text",
              el: home.el,
              root: home.root,
              ...shared,
            });
          }
        }
      }

      // Web fonts arrive after the first pass and move baselines without
      // any React render, so a change in size has to trigger a new pass.
      for (const zone of zones) watch(zone.el, sweep);
      for (const el of blocks.keys()) watch(el, sweep);

      // Outermost first: a block inside a tilted block must see that
      // tilt, or the two would add up.
      const ordered = Array.from(blocks.values()).sort(
        (one, other) => one.depth - other.depth,
      );
      const ratio = window.devicePixelRatio || 1;
      const plans: Lean[] = [];
      for (const block of ordered) {
        const lean = plan(block, ratio);
        if (!lean) continue;
        leans.set(lean.el, lean.turn);
        // Whatever was worked out for this element before it got its
        // tilt no longer holds.
        chains.delete(lean.el);
        rests.set(lean.el, null);
        plans.push(lean);
      }

      // All writes come after all reads, so the browser recomputes
      // styles once for the whole pass instead of once per block.
      for (const lean of plans) {
        const style = lean.el.style;
        style.setProperty("rotate", `${lean.turn}deg`);
        if (lean.shift) {
          style.setProperty("translate", `${lean.shift.x}px ${lean.shift.y}px`);
        }
        traces.push({
          el: lean.el,
          rotate: style.getPropertyValue("rotate"),
          translate: lean.shift ? style.getPropertyValue("translate") : null,
        });
      }
    } finally {
      leans.clear();
      owns.clear();
      chains.clear();
      rests.clear();
      stages.clear();
      homes.clear();
    }
  };

  const tag = (moving: boolean): string => (moving ? MOVING_TAG : RESTING_TAG);

  // There is no layout on the server, and React warns about layout effects
  // there. The choice is made once, so the hook order never changes.
  const useCommitEffect =
    typeof document === "undefined" ? useEffect : useLayoutEffect;

  const useGlideHook = (): ((moving: boolean) => string) => {
    // No dependency list: any commit can move text or bring in new text.
    useCommitEffect(sweep);
    return tag;
  };

  return useGlideHook;
})();
