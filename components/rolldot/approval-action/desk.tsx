import type { CSSProperties, ReactNode } from "react";
import {
  motionClip,
  motionEase,
  motionSpring,
  ProductStage,
  samplePointer,
  type useProductMotion,
} from "@/lib/rolldot/product-motion";

/** Dark and light: a desk near a window that is out of the picture, top left. */
export const DESK = [
  "radial-gradient(ellipse 115% 135% at 24% 4%, #4c4c4b, #3b3b3a 38%, #282828 74%, #191919)",
  "radial-gradient(ellipse 110% 130% at 22% 0%, #fbfaf8, #e2dfdb 45%, #bcb8b3)",
];
/** The colors of the first three recipients, on their disc and on the stamp of their envelope. */
export const SEALS = ["#f6c2aa", "#c6d6db", "#e0d7b6"];
export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();

/** What the camera above the desk looks at: a point of the card, how close, and how far the picture is turned. */
interface View {
  x: number;
  y: number;
  zoom: number;
  turn: number;
}

/** A key with real travel. `up` is how far it stands out of the card. */
const key = (up: number, top: string, flank: string): CSSProperties => ({
  background: top,
  transform: `translateY(${-up}px)`,
  boxShadow: `inset 0 2px 0 #ffffff73, inset 0 -1px 0 #0000002e, 0 ${up * 0.5}px 0 ${flank}, 0 ${up}px 0 ${flank}, ${up * 1.3}px ${up * 2.6}px ${4 + up * 1.4}px #00000073`,
});

/** One of the emails, on its way from under the card. */
const Envelope = ({ seal, initials }: { seal: string; initials: string }) => (
  <svg
    aria-hidden="true"
    width="176"
    height="118"
    viewBox="0 0 176 118"
    style={{ display: "block", overflow: "visible" }}
  >
    <rect width="176" height="118" rx="9" fill="#f6f3ee" />
    <path d="M4 114 70 58M172 114 106 58" stroke="#d9d4cb" strokeWidth="2" />
    <path
      d="M3 5 80 66q8 6 16 0L173 5"
      fill="#fffdf9"
      stroke="#cfc9bf"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <circle cx="88" cy="62" r="20" fill={seal} />
    <text
      x="88"
      y="68"
      fill="#27231f"
      fontSize="17"
      fontWeight="650"
      textAnchor="middle"
    >
      {initials}
    </text>
  </svg>
);

/** The request as a card on a desk, seen from straight above. The decision is a key that goes down. */
export function Desk({
  scene,
  recipients,
  title,
  receipt,
  approved,
  approveTarget,
  click,
  result,
  width,
}: {
  scene: ReturnType<typeof useProductMotion>;
  recipients: string[];
  title: ReactNode;
  receipt: ReactNode;
  approved: boolean;
  approveTarget?: string;
  click: { start: number; end: number; progress: (frame: number) => number };
  result: { start: number; progress: (frame: number) => number };
  width: number;
}) {
  const { frame, accent, color, dark } = scene;
  const tall = scene.width < scene.height * 1.2;
  // Below 520 the texts would no longer fit, so the card stays at that and the camera takes it all in.
  const wide = tall ? 520 : Math.max(520, width);
  const small = wide < 700;
  const pad = small ? 28 : 38;
  const disc = small ? 44 : 54;
  const bar = small ? 82 : 92;
  const [titled, sentTo] = small ? [98, 76] : [116, 92];
  const high = titled + sentTo + bar + pad + 26;
  const muted = dark ? "#bdbcba" : "#5f5c56";

  const shown = recipients.slice(0, 3);
  const type = small ? 23 : 25;
  // Whole names as long as they fit. The width is an estimate per letter, a little wide, so nothing is measured.
  const whole =
    shown.reduce(
      (sum, name) => sum + Array.from(name).length * type * 0.53,
      0,
    ) +
      shown.length * (disc + 34) +
      (recipients.length > 3 ? 100 : 40) <=
    wide - 2 * pad;

  const gap = 18;
  const reject = small ? 124 : 176;
  const send = small ? wide - 2 * pad - gap - reject : 366;
  const right = wide - pad;
  // Both keys in card coordinates. The one that is pressed takes the whole row for its receipt.
  const spot = {
    send: [right - send, right] as const,
    reject: [right - send - gap - reject, right - send - gap] as const,
  };
  const row = titled + sentTo + 18;
  const pressed = approved ? spot.send : spot.reject;
  const down = motionEase(click.progress(frame) * 2.2);
  const told = result.progress(frame);
  const spread = motionEase(told / 0.8);
  const read = motionEase((told - 0.35) / 0.65);
  const aim = (pressed[0] + pressed[1]) / 2;

  const views: View[] = [
    { x: small ? 0.42 : 0.33, y: 0.3, zoom: small ? 1.3 : 1.46, turn: -7 },
    { x: aim / wide, y: (row + bar / 2) / high - 0.1, zoom: 1.62, turn: -3.5 },
    // It comes to rest a little turned: text that arrives at a right angle snaps to the pixels.
    { x: 0.5, y: 0.36, zoom: small ? 0.92 : 0.9, turn: -2.4 },
  ];
  const legs = [
    motionEase(
      (frame - click.start * 0.16) / Math.max(1, click.start * 0.84 - 3),
    ),
    motionEase((frame - click.start - 3) / 27),
  ];
  const on = (name: keyof View) =>
    legs.reduce(
      (value, leg, i) => value + (views[i + 1][name] - views[i][name]) * leg,
      views[0][name],
    );
  const [designWidth, designHeight] = [wide / 0.92, high / 0.72];
  // How much of the desk the camera sees above and below its center once it has backed off.
  const sight =
    scene.height /
    (2 *
      views[2].zoom *
      Math.max(0.1, scene.scale) *
      Math.min(scene.width / designWidth, scene.height / designHeight));

  const { x, y } = samplePointer(
    [
      { frame: click.start - 36, x: aim - 210, y: high + 190 },
      { frame: click.start - 5, x: aim + 34, y: row + bar * 0.5, bend: -0.1 },
      { frame: click.end + 2, x: aim + 34, y: row + bar * 0.5 },
      {
        frame: click.end + 30,
        x: aim + 150,
        y: high * views[2].y + sight + 40,
        bend: 0.08,
      },
    ],
    frame,
  );
  const lifted =
    1 -
    motionEase((frame - click.start + 16) / 16) +
    motionEase((frame - click.end - 1) / 14);
  const hover = 5 + 34 * lifted;
  const tip = 5 * down * (1 - motionEase((frame - click.end) / 4));

  const top = (share: number) =>
    `linear-gradient(158deg, color-mix(in srgb, ${accent} ${share}%, white), ${accent} 58%, color-mix(in srgb, ${accent} 92%, black))`;
  const plain = dark
    ? "linear-gradient(158deg, #4d4c4c, #343434 60%, #2d2d2d)"
    : "linear-gradient(158deg, #fff, #f3f1ee 60%, #e7e4e0)";
  const flanks = {
    send: `color-mix(in srgb, ${accent} 58%, black)`,
    reject: dark ? "#141414" : "#aaa6a0",
  };
  const rest = 13;
  const keys = (["reject", "send"] as const).map((name) => {
    const chosen = (name === "send") === approved;
    const [from, to] = spot[name];
    const [left, end] = chosen
      ? [from + (pad - from) * spread, to + (right - to) * spread]
      : [from, to];
    return { name, chosen, left, room: end - left };
  });
  // The pressed key slides over the other one.
  keys.sort((a, b) => Number(a.chosen) - Number(b.chosen));

  const sun = dark ? "#fbf8f3" : "#fff6e6";
  const glass = `linear-gradient(121deg, transparent 27%, ${sun} 31%, ${sun} 44%, transparent 45.6%, transparent 47.4%, ${sun} 49%, ${sun} 63%, transparent 68%)`;
  const sill =
    "linear-gradient(31deg, transparent 14%, #000 24%, #000 72%, transparent 84%)";
  const layer: CSSProperties = { position: "absolute", inset: 0 };
  // The same light on the desk and on the card. On the desk it is a thin veil, so a background of your own keeps its color.
  const light = (opacity: number, mixBlendMode?: "soft-light") => (
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
        width: 2400,
        height: 2400,
        marginLeft: -1200 - wide * 0.12,
        marginTop: -1200,
        pointerEvents: "none",
        background: glass,
        maskImage: sill,
        WebkitMaskImage: sill,
        mixBlendMode,
        opacity,
      }}
    />
  );

  return (
    <ProductStage
      scene={scene}
      zoom={on("zoom")}
      designWidth={designWidth}
      designHeight={designHeight}
    >
      <div
        style={{
          position: "relative",
          width: wide,
          height: high,
          letterSpacing: "-.02em",
          transform: `rotate(${on("turn")}deg) translate(${(0.5 - on("x")) * wide}px,${(0.5 - on("y")) * high}px)`,
        }}
      >
        {light(dark ? 0.15 : 0.4)}
        {approved &&
          recipients.slice(0, 6).map((name, i, { length }) => {
            const p =
              (frame -
                result.start -
                2 -
                i * Math.min(4, 8 / (length - 1 || 1))) /
              42;
            if (p <= 0 || p >= 1) return null;
            const lean = (i - (length - 1) / 2) * (small ? 8 : 13);
            const way = p ** 1.8 * (sight + high * views[2].y + 230);
            const at = pad + 88 + ((wide - 2 * pad - 176) * (i + 0.5)) / length;
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: at - 88,
                  top: 12,
                  transform: `translate(${Math.sin((lean * Math.PI) / 180) * way}px,${-Math.cos((lean * Math.PI) / 180) * way}px) rotate(${lean * (0.5 + p)}deg)`,
                  filter: `drop-shadow(${8 + 14 * p}px ${12 + 22 * p}px ${8 + 8 * p}px #00000070)`,
                }}
              >
                <Envelope
                  seal={SEALS[i % SEALS.length]}
                  initials={initialsOf(name)}
                />
              </div>
            );
          })}
        <div
          style={{
            ...layer,
            borderRadius: 34,
            background: dark
              ? "linear-gradient(118deg, #2a2a2a, #202020 42%, #1a1a1a)"
              : "linear-gradient(118deg, #fff, #fbfaf8 50%, #f1efec)",
            boxShadow: dark
              ? "inset 2px 2px 0 #ffffff57, inset 0 0 0 1px #ffffff1c, 2px 3px 0 #131313, 4px 6px 0 #0c0c0c, 14px 20px 22px -4px #0000008f, 46px 66px 74px -14px #000000bf"
              : "inset 2px 2px 0 #fff, inset 0 0 0 1px #1616160d, 2px 3px 0 #ccc9c5, 4px 6px 0 #b5b1ac, 14px 20px 22px -4px #24211e40, 46px 66px 74px -14px #24211e70",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: pad,
              right: pad,
              top: 20,
              height: titled - 20,
              display: "flex",
              alignItems: "center",
              gap: small ? 14 : 20,
              fontSize: small ? 35 : 50,
              fontWeight: 620,
            }}
          >
            {title}
          </div>
          <div
            style={{
              position: "absolute",
              left: pad,
              right: pad,
              top: titled,
              height: sentTo - 8,
              display: "flex",
              alignItems: "center",
              gap: small ? 12 : 20,
              color: muted,
              fontSize: type,
            }}
          >
            <span>To</span>
            {shown.map((name, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  minWidth: 0,
                  gap: small ? 8 : 10,
                }}
              >
                <span
                  style={{
                    display: "grid",
                    placeItems: "center",
                    width: disc,
                    height: disc,
                    flexShrink: 0,
                    borderRadius: "50%",
                    fontWeight: 650,
                    fontSize: disc * 0.39,
                    color: "#27231f",
                    background: SEALS[i],
                    boxShadow:
                      "inset 1.5px 1.5px 0 #ffffffa6, 1px 2px 0 #0000004d, 5px 8px 8px -1px #00000059",
                  }}
                >
                  {initialsOf(name)}
                </span>
                <span style={motionClip}>
                  {whole ? name : name.trim().split(/\s+/)[0]}
                </span>
              </div>
            ))}
            {recipients.length > 3 && <span>+{recipients.length - 3}</span>}
          </div>
          {keys.map(({ name, chosen, left, room }) => (
            <div
              key={name}
              data-shot={name === "send" ? approveTarget : undefined}
              style={{
                position: "absolute",
                left: left - 5,
                top: row - 5,
                width: room + 10,
                height: bar + 10,
                borderRadius: 27,
                // The other key goes down as the pressed one slides over it, and is gone before it could look out.
                opacity: chosen ? 1 : 1 - motionEase(told / 0.55),
                background: dark ? "#0f0f0f" : "#c9c5c0",
                boxShadow: dark
                  ? "0 1px 0 #ffffff2b, inset 3px 4px 8px #000000b3"
                  : "0 1px 0 #fff, inset 3px 4px 8px #00000040",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 5,
                  borderRadius: 22,
                  overflow: "hidden",
                  color: name === "send" ? "#1b0d07" : color,
                  fontSize: small ? 27 : 37,
                  fontWeight: 640,
                  ...key(
                    rest - 10 * (chosen ? down : spread),
                    name === "send" ? top(76) : plain,
                    flanks[name],
                  ),
                }}
              >
                <span
                  style={{
                    ...layer,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 14,
                    whiteSpace: "nowrap",
                    opacity: chosen ? 1 - motionEase(told / 0.35) : 1,
                  }}
                >
                  {name === "send" && (
                    <svg
                      aria-hidden="true"
                      width="1em"
                      height="1em"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      fill="none"
                      strokeLinejoin="round"
                    >
                      <path d="M21 3 2 10l8 4 4 8 7-19ZM10 14 21 3" />
                    </svg>
                  )}
                  {name === "send" ? "Approve & Send" : "Reject"}
                </span>
                {chosen && told > 0 && (
                  <span
                    style={{
                      ...layer,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 16,
                      whiteSpace: "nowrap",
                      fontSize: small ? 33 : 46,
                      opacity: read,
                      transform: `translateY(${18 * (1 - motionSpring((told - 0.35) / 0.65))}px)`,
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      width="1em"
                      height="1em"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path
                        d={
                          approved
                            ? "m4 12.5 5.5 5.5L20 6.5"
                            : "m6 6 12 12M18 6 6 18"
                        }
                        pathLength="1"
                        strokeDasharray="1"
                        strokeDashoffset={1 - read}
                      />
                    </svg>
                    {receipt}
                  </span>
                )}
              </div>
            </div>
          ))}
          <div
            style={{ ...layer, borderRadius: "inherit", overflow: "hidden" }}
          >
            {light(dark ? 0.5 : 0.38, "soft-light")}
          </div>
        </div>
        {[true, false].map((shade) => (
          <svg
            key={String(shade)}
            aria-hidden="true"
            width="78"
            height="78"
            viewBox="0 0 48 48"
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              overflow: "visible",
              opacity: shade ? 0.5 : 1,
              filter: shade ? `blur(${1.5 + hover * 0.13}px)` : undefined,
              transformOrigin: "12.5% 12.5%",
              transform: `translate(${x - 10 + (shade ? hover * 0.62 + 3 : 0)}px,${y - 10 + tip + (shade ? hover * 1.05 + 4 : 0)}px) scale(${1 + hover * 0.0028})`,
            }}
          >
            <path
              d="M6 6 41 28 25 30 17 44Z"
              fill={shade ? "#000" : "#fff"}
              stroke={shade ? "#000" : "#161514"}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </svg>
        ))}
      </div>
    </ProductStage>
  );
}
