import type { Lamp, Lens, Part, Room } from "./film";
import {
  chain,
  clamp,
  linear,
  luminance,
  type M4,
  mix,
  mix3,
  move,
  smooth,
  turnX,
  turnY,
  type V3,
} from "./math";
import {
  box,
  circle,
  leafOutline,
  type Mesh,
  plate,
  ring,
  rounded,
  sheet,
  teeth,
} from "./mesh";

/* ------------------------------------------------------------------- the time */

/** How many leaves fall on the way to the last one. */
export const FALLS = 26;
/** Seconds: the drum runs, the last leaf comes down, the picture rests. */
const RUN = 3.72;
const LAST = 1.18;
const REST = 0.9;

/** How far the drum has come, from 0 to 1: it picks up speed, rattles, and runs out slowly. */
const progress = (() => {
  const n = 512;
  const table = [0];
  for (let k = 0; k < n; k++) {
    const x = (k + 0.5) / n;
    table.push((table[k] ?? 0) + (x + 0.04) ** 1.5 * (1 - x) ** 2.25);
  }
  const all = table[n] ?? 1;
  return table.map((v) => v / all);
})();
const ahead = (k: number) => {
  const at = clamp(k) * (progress.length - 1);
  const i = Math.min(progress.length - 2, Math.floor(at));
  return mix(progress[i] ?? 0, progress[i + 1] ?? 1, at - i);
};
/** The drum starts just before its first leaf is due. */
const FIRST = 0.35;
/** Where the drum stands after `t` seconds, counted in leaves. */
export const drumAt = (t: number) => FIRST + (FALLS - FIRST) * ahead(t / RUN);
/** A leaf lets go shortly after its pin has passed the front. */
const LET_GO = 0.55;
const releases = Array.from({ length: FALLS }, (_, j) => {
  let [a, b] = [0, RUN];
  for (let k = 0; k < 40; k++) {
    const m = (a + b) / 2;
    if (drumAt(m) < j + LET_GO) a = m;
    else b = m;
  }
  return b;
});
const fallOf = (j: number) => [LAST, 0.56, 0.36, 0.29][FALLS - 1 - j] ?? 0.26;
/** The moment the last leaf lands. */
export const LANDED = (releases[FALLS - 1] ?? 0) + LAST;
/** From here on nothing but the camera moves. */
export const SETTLED = LANDED + 0.34;
export const SECONDS = SETTLED + REST;

/** Length of the scene in seconds. */
export const flipWheelSeconds = ({
  speed = 1,
  delay = 0,
}: {
  speed?: number;
  delay?: number;
} = {}) => delay / 30 + SECONDS / Math.max(0.05, speed);

/** How far a leaf has turned at `t`: 0 stands, 1 hangs. It lands hard and gives a little. */
const turned = (j: number, t: number) => {
  const from = releases[j];
  if (from === undefined) return j < 0 ? 1 : 0;
  const long = fallOf(j);
  const k = (t - from) / long;
  if (k <= 0) return 0;
  if (k < 1) return k ** (j === FALLS - 1 ? 1.9 : 1.75);
  // The faster the next one follows, the less room there is to spring back.
  const next = releases[j + 1];
  const room =
    next === undefined
      ? 1
      : clamp((next + fallOf(j + 1) - from - long - 0.06) / 0.3);
  const since = t - from - long;
  const hop = (start: number, length: number, high: number) => {
    const x = (since - start) / length;
    return x > 0 && x < 1 ? high * 4 * x * (1 - x) : 0;
  };
  return 1 - room * (hop(0, 0.2, 0.02) + hop(0.2, 0.12, 0.005));
};

/* ------------------------------------------------------------------ the wheel */

const LEAVES = 90;
const STEP = (Math.PI * 2) / LEAVES;
const THICK = 0.0095;
const R = 0.56;
/** Half the way between two pins, along the front. The print is set by it, so that the slit runs through the figures. */
const OFF = (R * STEP) / 2;
const SLIT = 0.012;
const TEETH = 84;
const PINION = 18;
const GEAR = 0.455;
const TOOTH = 0.034;
const PITCH = GEAR + TOOTH / 2;
const PINION_PITCH = (PITCH * PINION) / TEETH;

export type Size = {
  /** Width and height of a leaf. */
  w: number;
  h: number;
  /** How far the base reaches past the leaves on each side. */
  past: number;
};
/** Half the field a figure stands in: both leaves, from their middle. */
export const fieldOf = ({
  w,
  h,
}: Pick<Size, "w" | "h">): readonly [number, number] => [w / 2, h + OFF];

const FLOOR = -0.09;
const footOf = ({ h }: Size) => -(R + h + 0.075);

export const wheelMeshes = (size: Size): Record<string, Mesh> => {
  const { w, h, past } = size;
  const foot = footOf(size);
  return {
    leaf: plate(
      leafOutline(w, SLIT / 2 - OFF, h, 0.045, [0.03, 0.06]),
      THICK,
      0.0022,
      [0, h / 2],
    ),
    flange: plate(circle(R + 0.045, 144), 0.014, 0.004),
    drum: plate(circle(R - 0.05, 96), w - 0.01, 0.004),
    pin: plate(circle(0.0125, 14), 0.02, 0.004),
    gear: ring(
      teeth(GEAR, TOOTH, TEETH),
      circle(GEAR - 0.075, TEETH * 6),
      0.05,
      0.004,
    ),
    pinion: plate(teeth(PINION_PITCH - TOOTH / 2, TOOTH, PINION), 0.07, 0.004),
    spoke: plate(
      rounded(-0.036, 0.05, 0.036, GEAR - 0.05, 0.004, 2),
      0.026,
      0.004,
      [0, 0.2],
    ),
    hub: ring(circle(0.115, 64), circle(0.05, 64), 0.07, 0.007),
    nut: ring(circle(0.082, 6), circle(0.0425, 6), 0.03, 0.005),
    cap: ring(circle(0.045, 6), circle(0.021, 6), 0.03, 0.005),
    axle: plate(circle(0.042, 48), 0.3, 0.012),
    boss: plate(circle(0.075, 40), 0.03, 0.006),
    post: plate(
      [
        [-0.52, foot],
        [0.52, foot],
        [0.52, foot + 0.1],
        [0.2, foot + 0.62],
        [0.17, -0.02],
        ...circle(0.17, 40).slice(0, 21),
        [-0.2, foot + 0.62],
        [-0.52, foot + 0.1],
      ],
      0.045,
      0.006,
      [0, -0.4],
    ),
    foot: box(w + 2 * past, 1.5, 0.09, 0.012),
    screw: ring(circle(0.032, 36), circle(0.014, 36), 0.02, 0.006),
    ground: sheet(60, 60),
  };
};

/** What is printed on a leaf: a page, and whether it is the one in the colour of the film. */
export type Leaf = { page: number; accent: boolean };

export type Paint = {
  leaf: V3;
  ink: V3;
  accent: V3;
  onAccent: V3;
  core: V3;
  coat: V3;
  steel: V3;
  drum: V3;
  ground: V3;
  /** How far the ground reaches before the dark takes it. */
  far: number;
};

/** Everything that stands in the room at `t` seconds. `leaf(j)` tells what the j-th figure looks like. */
export const wheelParts = (
  t: number,
  size: Size,
  paint: Paint,
  leaf: (j: number) => Leaf,
): Part[] => {
  const { w, past } = size;
  const drum = drumAt(t);
  const foot = footOf(size);
  const parts: Part[] = [];
  const field = fieldOf(size);
  const first = Math.ceil(drum - 0.5 - LEAVES / 2);
  for (let j = first; j < first + LEAVES; j++) {
    const pin = (j + 0.5 - drum) * STEP;
    const down = turned(j, t);
    const back = Math.abs(pin) / STEP - 0.5;
    // Behind the front they lean on one another; below they hang, each against the one before it.
    const lean = pin > 0 ? pin - 0.42 * Math.sin(pin) : 0;
    const close =
      pin < 0 && down > 0.5
        ? Math.max(
            0,
            back * THICK * 1.06 - R * (Math.cos(STEP / 2) - Math.cos(pin)),
          )
        : 0;
    const at: M4 = chain(
      move(0, R * Math.sin(pin), R * Math.cos(pin) - close),
      turnX(down > 0 ? Math.PI * down : -lean),
    );
    const [front, behind] = [leaf(j), leaf(j + 1)];
    parts.push({
      mesh: "leaf",
      at,
      colour: front.accent ? paint.accent : paint.leaf,
      ink: front.accent ? paint.onAccent : paint.ink,
      front: front.page,
      behind: behind.accent ? paint.accent : paint.leaf,
      inkBehind: behind.accent ? paint.onAccent : paint.ink,
      back: behind.page,
      core: paint.core,
      rough: 0.42,
      field,
      off: OFF,
      grain: [0.014, 2.6],
    });
  }
  const angle = -drum * STEP;
  const side = turnY(-Math.PI / 2);
  const metal = {
    colour: paint.steel,
    metal: 1,
    rough: 0.34,
    grain: [0.012, 5] as const,
  };
  const coat = { colour: paint.coat, rough: 0.46, grain: [0.02, 5] as const };
  parts.push({
    mesh: "drum",
    at: chain(turnX(-angle), side),
    colour: paint.drum,
    rough: 0.8,
  });
  for (const s of [-1, 1]) {
    const x = (d: number) => move(s * (w / 2 + d), 0, 0);
    parts.push({
      mesh: "flange",
      at: chain(x(0.012), side),
      ...coat,
      turned: 0.7,
    });
    for (let k = 0; k < LEAVES; k++) {
      const a = (k + 0.5) * STEP + angle;
      parts.push({
        mesh: "pin",
        tiny: true,
        at: chain(
          move(s * (w / 2 + 0.02), R * Math.sin(a), R * Math.cos(a)),
          side,
        ),
        ...metal,
      });
    }
    parts.push({ mesh: "post", at: chain(x(0.085), side), ...coat });
    parts.push({ mesh: "boss", at: chain(x(0.12), side), ...metal });
    parts.push({
      mesh: "axle",
      at: chain(x(0.16), side),
      ...metal,
      rough: 0.22,
      turned: 0.6,
    });
    for (const z of [-0.36, 0.36])
      parts.push({
        mesh: "screw",
        tiny: true,
        at: chain(move(s * (w / 2 + 0.115), foot + 0.1, z), side),
        ...metal,
      });
  }
  // The gear sits outside, on the left, where the picture begins.
  const gear = (d: number, turn: number, y = 0, z = 0) =>
    chain(move(-(w / 2 + d), y, z), turnX(turn), side);
  parts.push({ mesh: "gear", at: gear(0.165, -angle), ...metal, turned: 0.8 });
  for (let k = 0; k < 5; k++)
    parts.push({
      mesh: "spoke",
      at: gear(0.165, -angle + (k * Math.PI * 2) / 5),
      ...metal,
    });
  parts.push({
    mesh: "hub",
    at: gear(0.17, -angle),
    ...metal,
    rough: 0.28,
    turned: 0.8,
  });
  parts.push({
    mesh: "nut",
    at: gear(0.215, -angle + 0.3),
    ...metal,
    rough: 0.26,
  });
  const to = -Math.PI * 0.77;
  const away = PITCH + PINION_PITCH;
  // A tooth of the one stands in a gap of the other.
  const mesh = (angle * TEETH) / PINION;
  parts.push({
    mesh: "pinion",
    at: gear(
      0.165,
      mesh + Math.PI / PINION - to * (1 + TEETH / PINION),
      Math.sin(to) * away,
      Math.cos(to) * away,
    ),
    ...metal,
  });
  parts.push({
    mesh: "boss",
    at: gear(0.12, 0, Math.sin(to) * away, Math.cos(to) * away),
    ...metal,
  });
  parts.push({
    mesh: "cap",
    at: gear(0.21, mesh, Math.sin(to) * away, Math.cos(to) * away),
    ...metal,
    rough: 0.26,
  });
  parts.push({
    mesh: "foot",
    at: chain(move(0, foot - 0.045, 0), turnX(-Math.PI / 2)),
    ...coat,
  });
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const)
    parts.push({
      mesh: "screw",
      tiny: true,
      at: chain(
        move(x * (w / 2 + past - 0.085), foot + 0.008, z * 0.66),
        turnX(-Math.PI / 2),
      ),
      ...metal,
    });
  parts.push({
    mesh: "ground",
    at: chain(move(0, foot + FLOOR, 0), turnX(-Math.PI / 2)),
    colour: paint.ground,
    rough: 0.85,
    fade: paint.far,
  });
  return parts;
};

/* ----------------------------------------------------------------- the picture */

const rad = (deg: number) => (deg * Math.PI) / 180;
/** Seconds until the camera has come round to the front. */
const ROUND = 4.05;

export type View = { size: Size; aspect: number; scale: number };

/**
 * How large the leaves are for a picture of this shape. `wide` is the width a figure of full height would need;
 * a longer one stands on a wider and then on a lower leaf, so that it never swims on an empty field.
 */
export const layoutFor = (aspect: number, wide: number): Size => {
  const [least, most, low, high] =
    aspect < 0.8
      ? [1.86, 2.05, 1.25, 1.4]
      : aspect < 1.3
        ? [2.05, 2.5, 0.92, 1.05]
        : [3.02, 3.4, 0.7, 0.86];
  return {
    w: clamp(wide, least, most),
    h: clamp((high * most) / Math.max(wide, 0.01), low, high),
    // A tall picture has the least room beside the wheel.
    past: aspect < 0.8 ? 0.2 : 0.35,
  };
};

/** The way round the wheel: from the gear and the fan of leaves to the figure. */
export const lensAt = (t: number, { size, aspect, scale }: View): Lens => {
  const { w, h } = size;
  const angle = 24;
  const share = aspect < 0.8 ? 0.9 : aspect < 1.3 ? 0.86 : 0.82;
  const seen = Math.max((2 * h) / 0.675, (w + 0.42) / (share * aspect)) / scale;
  const far = seen / 2 / Math.tan(rad(angle / 2));
  const k = clamp(t / ROUND);
  // Sets off at once, comes round and arrives softly. Then it only creeps.
  const round = 1 - (1 - smooth(k)) ** 1.7;
  const creep = clamp((t - ROUND * 0.7) / (SECONDS - ROUND * 0.7));
  const yaw = mix(-82, -11, round) + 3.5 * creep;
  const pitch = mix(7, 5.5, round) + 9 * Math.sin(Math.PI * k) ** 2;
  const middle: V3 = [
    mix(-w / 2 - 0.1, aspect < 0.8 ? 0.03 : -0.03, round),
    mix(-0.02, -0.125, round),
    mix(0.1, 0, round),
  ];
  // A narrow picture has to step back on the way, or the leaves would swing out of it.
  const step =
    1 + clamp((1.5 - aspect) * 0.34) * Math.sin(Math.PI * round) ** 2;
  const away =
    far * step * mix(0.6, 1, smooth(round)) + (R + 0.1) * round - 0.12 * creep;
  const eye: V3 = [
    middle[0] + away * Math.sin(rad(yaw)) * Math.cos(rad(pitch)),
    middle[1] + away * Math.sin(rad(pitch)),
    middle[2] + away * Math.cos(rad(yaw)) * Math.cos(rad(pitch)),
  ];
  const focus = mix3(
    [-(w / 2 + 0.17), 0.1, 0.2],
    [-0.2, 0, R + 0.02],
    smooth(clamp((round - 0.1) / 0.7)),
  );
  return { eye, to: middle, angle, focus, open: 0.045 };
};

export type Look = {
  lamp: Lamp;
  room: Room;
  paint: Paint;
  bloom: number;
  vignette: number;
};

const DARK_INK = "#141312";
/** The ink that reads better on this colour. */
export const inkOn = (colour: V3): V3 => {
  const [l, dark] = [luminance(colour), linear(DARK_INK)];
  return 1.05 / (l + 0.05) >= (l + 0.05) / (luminance(dark) + 0.05)
    ? [1, 1, 1]
    : dark;
};

/** Lamp, room and materials of a theme. */
export const lookOf = (
  theme: "light" | "dark",
  accent: string,
  background?: string,
): Look => {
  const colour = linear(accent);
  const lamp = {
    at: [-5.6, 6.6, 5.4] as V3,
    half: 0.5,
    aim: [0, -0.3, 0] as V3,
    cover: 3.6,
    fall: 0.6,
  };
  const paint = {
    leaf: linear("#F4F3F0"),
    ink: linear(DARK_INK),
    accent: colour,
    onAccent: inkOn(colour),
    core: linear("#EDECE8"),
    coat: linear("#1C1B1A"),
    steel: linear("#D8D7D4"),
    drum: linear("#0E0D0D"),
  };
  if (theme === "light")
    return {
      lamp: { ...lamp, colour: [1.12, 1.115, 1.1] },
      room: {
        sky: [0.62, 0.62, 0.62],
        side: [0.38, 0.38, 0.38],
        floor: [0.24, 0.24, 0.24],
        back: linear(background ?? "#A3A2A0"),
        board: {
          to: [-0.7, 0.35, 0.6],
          size: 0.8,
          soft: 0.1,
          colour: [0.7, 0.7, 0.7],
        },
      },
      paint: { ...paint, ground: linear(background ?? "#BDBCBA"), far: 22 },
      bloom: 0.03,
      vignette: 0.2,
    };
  return {
    lamp: { ...lamp, colour: [1.1, 1.095, 1.08], fall: 0.8 },
    room: {
      sky: [0.06, 0.06, 0.06],
      side: [0.035, 0.035, 0.035],
      floor: [0.012, 0.012, 0.012],
      back: linear(background ?? "#030303"),
      board: {
        to: [-0.8, 0.3, 0.5],
        size: 0.7,
        soft: 0.12,
        colour: [0.75, 0.75, 0.75],
      },
    },
    paint: {
      ...paint,
      coat: linear("#2A2928"),
      ground: linear("#3B3A38"),
      far: 7,
    },
    bloom: 0.02,
    vignette: 0.3,
  };
};
