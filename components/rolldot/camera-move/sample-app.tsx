"use client";

import { loadFont } from "@remotion/google-fonts/InstrumentSans";
import { type CSSProperties, type ReactNode, useState } from "react";
import { SCENE_FPS, useSceneFrame } from "@/lib/rolldot/frame-rate";

// The interface CameraMove films until you pass your own. Tenure is a made-up
// product with made-up customers. Look for data-shot, data-lift and data-glow:
// they are all the camera needs to know about an interface. Everything that
// moves is a function of the time in seconds.

/** Loads with this app and not with the file, so your own interface never waits for it. */
const useFont = () =>
  useState(
    () =>
      loadFont("normal", { weights: ["500", "600"], subsets: ["latin"] })
        .fontFamily,
  )[0];

/** What to pass next to an interface: its size, a list of shots and a pointer. */
export const sampleFilm = {
  size: [1600, 1000] as const,
  shots: [
    { at: 0, on: "bar" },
    { at: 2.2, on: "bar" },
    { at: 3.8, on: [704, 540] as const, hold: 1 },
    { at: 6, on: "bar" },
    { at: 9, on: "all" },
  ],
  pointer: [
    { at: 5.75, on: [1330, 1080] as const },
    { at: 6.9, on: "send", click: true },
  ],
};

/* ------------------------------------------------------------------- time */

const PROMPT = "Email every renewal at risk this month";

/** Seconds. The pointer clicks at 6.9, and the interface answers right after. */
const cue = {
  type: 0.45,
  typed: 1.95,
  send: 2.25,
  scan: 2.7,
  scanned: 4.3,
  ready: 4.7,
  click: 6.9,
  sent: 7.05,
};

const useSeconds = () => useSceneFrame() / SCENE_FPS;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const progress = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (k: number) => k * k * (3 - 2 * k);
const outCubic = (k: number) => 1 - (1 - k) ** 3;
const show = (t: number, from: number, to: number, soft = 0.22) =>
  outCubic(progress(t, from, from + soft)) *
  (1 - smooth(progress(t, to, to + soft * 0.6)));

/** A spring that starts at a. damping 1 = no overshoot. */
const spring = (t: number, a: number, speed: number, damping: number) => {
  const x = t - a;
  if (x <= 0) return 0;
  if (damping >= 1) return 1 - Math.exp(-speed * x) * (1 + speed * x);
  const w = speed * Math.sqrt(1 - damping * damping);
  return (
    1 -
    Math.exp(-damping * speed * x) *
      (Math.cos(w * x) + ((damping * speed) / w) * Math.sin(w * x))
  );
};

/** Typing with a human rhythm: spaces take a breath. */
const keystrokes = (() => {
  let sum = 0;
  const out = [...PROMPT].map((letter, i) => {
    sum +=
      letter === " "
        ? 1.5
        : 0.7 + (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.7;
    return sum;
  });
  return out.map((v) => v / sum);
})();
const typedAt = (t: number) => {
  const k = progress(t, cue.type, cue.typed);
  return k <= 0 ? 0 : keystrokes.filter((stroke) => stroke <= k + 1e-6).length;
};

/* ------------------------------------------------------------------- data */

type Account = {
  name: string;
  contract: string;
  renews: number;
  change: number;
  owner: string;
  usage: number[];
  risk?: { contact: string; line: string };
};

const wave = (seed: number, from: number, to: number) =>
  Array.from({ length: 26 }, (_, i) => {
    const k = i / 25;
    const noise =
      Math.sin(i * 1.7 + seed * 3.1) * 0.045 +
      Math.sin(i * 0.63 + seed * 7.7) * 0.06 +
      (i % 5 === seed % 5 ? -0.05 : 0);
    return from + (to - from) * (to < from ? k ** 1.7 : k) + noise;
  });

const accounts: Account[] = [
  {
    name: "Orrinmoor",
    contract: "$48,000",
    renews: 6,
    change: 12,
    owner: "Ines Varga",
    usage: wave(1, 0.52, 0.72),
  },
  {
    name: "Tarnbridge",
    contract: "$86,000",
    renews: 8,
    change: -41,
    owner: "Tom Achebe",
    usage: wave(2, 0.8, 0.22),
    risk: {
      contact: "Maya Lindqvist",
      line: "Your team ran 41% fewer reports since October",
    },
  },
  {
    name: "Ferrowby",
    contract: "$31,200",
    renews: 12,
    change: 4,
    owner: "Ines Varga",
    usage: wave(3, 0.5, 0.56),
  },
  {
    name: "Corbrae",
    contract: "$52,800",
    renews: 14,
    change: -28,
    owner: "Ruth Okafor",
    usage: wave(4, 0.7, 0.32),
    risk: {
      contact: "Daniel Reyes",
      line: "Two of your five seats have been quiet",
    },
  },
  {
    name: "Halden Labs",
    contract: "$75,200",
    renews: 15,
    change: -36,
    owner: "Tom Achebe",
    usage: wave(5, 0.78, 0.26),
    risk: { contact: "Priya Raman", line: "Nobody has signed in for 19 days" },
  },
  {
    name: "Windlecote",
    contract: "$24,000",
    renews: 18,
    change: 9,
    owner: "Ruth Okafor",
    usage: wave(6, 0.42, 0.58),
  },
  {
    name: "Thornwick Freight",
    contract: "$118,000",
    renews: 19,
    change: 2,
    owner: "Ines Varga",
    usage: wave(7, 0.66, 0.68),
  },
  {
    name: "Plainsong",
    contract: "$18,600",
    renews: 20,
    change: 21,
    owner: "Tom Achebe",
    usage: wave(8, 0.32, 0.66),
  },
  {
    name: "Tallowby",
    contract: "$39,900",
    renews: 21,
    change: 1,
    owner: "Ruth Okafor",
    usage: wave(9, 0.5, 0.5),
  },
  {
    name: "Sable Works",
    contract: "$64,000",
    renews: 22,
    change: 6,
    owner: "Ines Varga",
    usage: wave(10, 0.55, 0.64),
  },
  {
    name: "Overlook Rail",
    contract: "$92,400",
    renews: 26,
    change: 3,
    owner: "Tom Achebe",
    usage: wave(11, 0.6, 0.63),
  },
  {
    name: "Juno & Field",
    contract: "$27,500",
    renews: 27,
    change: 15,
    owner: "Ruth Okafor",
    usage: wave(12, 0.4, 0.62),
  },
  {
    name: "Kestrel Pay",
    contract: "$44,100",
    renews: 28,
    change: 8,
    owner: "Ines Varga",
    usage: wave(13, 0.48, 0.6),
  },
];
const risky = accounts.flatMap((account, row) =>
  account.risk ? [{ ...account, risk: account.risk, row }] : [],
);

/** Contract value renewing on each day of January, 0 to 1. */
const january = [
  0, 0, 0, 0.18, 0.12, 0.5, 0.1, 0.78, 0, 0, 0.2, 0.36, 0.14, 0.56, 0.7, 0, 0,
  0.3, 0.98, 0.24, 0.42, 0.6, 0, 0, 0.16, 0.84, 0.34, 0.46, 0.22, 0, 0,
];

/** When the agent reaches a row, and how far that row rises off the screen until its email is out. */
const scanAt = (row: number) =>
  mix(cue.scan, cue.scanned, (row / (accounts.length - 1)) ** 0.75);
const rise = (t: number, row: number, order: number) =>
  19 *
  spring(t, scanAt(row) + 0.05, 9, 0.85) *
  (1 - spring(t, cue.sent + 0.12 * order, 9, 1));

/* ------------------------------------------------------------------- look */

const APP = { w: 1600, h: 1000 };
const SIDEBAR = 236;
const TABLE = { top: 336, row: 52, left: SIDEBAR + 20, right: APP.w - 20 };
const COLUMN = {
  account: SIDEBAR + 36,
  health: 516,
  usage: 668,
  contract: 1044,
  renews: 1104,
  owner: 1300,
};

const PALETTE = {
  ink: "#161616",
  panel: "#121211",
  raised: "#1A1918",
  line: "rgba(250,248,243,.075)",
  paper: "#FAF8F3",
  soft: "#B5B2AB",
  quiet: "#7E7B75",
  signal: "#FF5834",
};

const place = (
  left: number,
  top: number,
  more: CSSProperties = {},
): CSSProperties => ({ position: "absolute", left, top, ...more });
const fill: CSSProperties = { position: "absolute", inset: 0 };
const outlined: CSSProperties = {
  boxSizing: "content-box",
  border: `1px solid ${PALETTE.line}`,
};
const numerals: CSSProperties = { fontVariantNumeric: "tabular-nums" };

const PATHS = {
  search:
    "M8 12.75a4.75 4.75 0 1 0 0-9.5 4.75 4.75 0 0 0 0 9.5zm3.6-1.15 3.4 3.4",
  today: "M3 9.2 9 3.6l6 5.6M4.8 8v6.4h8.4V8",
  accounts:
    "M5 4h8a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 7.8h12M7 7.8v6.7",
  renewals: "M14.6 9A5.6 5.6 0 1 1 12.7 4.8M14.9 2.6v3h-3",
  usage: "M2.8 12.6 6.6 8l3 2.8 5.6-6.6",
  inbox:
    "M3 10.2 4.9 4h8.2L15 10.2v3.6a.9.9 0 0 1-.9.9H3.9a.9.9 0 0 1-.9-.9zM3.2 10.2h3.3l1 1.9h3l1-1.9h3.3",
  chevron: "m5 7.2 4 4 4-4",
  filter: "M3 5.2h12M5.4 9h7.2M7.8 12.8h2.4",
  export:
    "M9 11V3.2M6 6l3-3 3 3M3.4 11.4v2.2a1.2 1.2 0 0 0 1.2 1.2h8.8a1.2 1.2 0 0 0 1.2-1.2v-2.2",
  up: "M9 14.2V4M4.8 8.1 9 3.9l4.2 4.2",
  check: "m4.4 9.5 3.1 3.1 6.1-6.8",
  clip: "m13.9 8.3-4.8 4.8a2.9 2.9 0 0 1-4.1-4.1l5.2-5.2a1.95 1.95 0 0 1 2.8 2.8l-5.1 5.1a1 1 0 0 1-1.4-1.4l4.5-4.5",
};
const Icon = ({
  name,
  size = 17,
  stroke = 1.5,
  draw = 1,
}: {
  name: keyof typeof PATHS;
  size?: number;
  stroke?: number;
  draw?: number;
}) => (
  <svg
    aria-hidden
    width={size}
    height={size}
    viewBox="0 0 18 18"
    fill="none"
    stroke="currentColor"
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: "block", flex: "none" }}
  >
    <path
      d={PATHS[name]}
      {...(draw < 1
        ? { pathLength: 1, strokeDasharray: "1 1", strokeDashoffset: 1 - draw }
        : {})}
    />
  </svg>
);

/* ---------------------------------------------------------- the app itself */

const NavItem = ({
  icon,
  active,
  count,
  children,
}: {
  icon: keyof typeof PATHS;
  active?: boolean;
  count?: number;
  children: ReactNode;
}) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 11,
      height: 36,
      padding: "0 12px",
      borderRadius: 9,
      color: active ? PALETTE.paper : PALETTE.soft,
      background: active ? "rgba(250,248,243,.085)" : "none",
      fontWeight: active ? 600 : 500,
    }}
  >
    <span style={{ color: active ? PALETTE.paper : PALETTE.quiet }}>
      <Icon name={icon} />
    </span>
    <span style={{ flex: 1 }}>{children}</span>
    {count ? (
      <span style={{ color: PALETTE.quiet, fontSize: 13 }}>{count}</span>
    ) : null}
  </div>
);

const Sidebar = () => (
  <div
    style={{
      ...place(0, 0),
      width: SIDEBAR,
      height: APP.h,
      background: PALETTE.panel,
      borderRight: `1px solid ${PALETTE.line}`,
      boxSizing: "border-box",
      padding: "22px 14px",
      fontSize: 15,
    }}
  >
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "0 10px",
        height: 28,
      }}
    >
      <svg
        aria-hidden
        width={21}
        height={21}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
        style={{ display: "block", flex: "none" }}
      >
        <path d="M20 12a8 8 0 1 1-4.2-7" />
        <path d="M12 12h.01" strokeWidth="5" />
      </svg>
      <span style={{ fontSize: 17, letterSpacing: "-.015em", fontWeight: 600 }}>
        Tenure
      </span>
      <span style={{ marginLeft: "auto", color: PALETTE.quiet }}>
        <Icon name="chevron" size={13} />
      </span>
    </div>
    <div
      style={{
        ...outlined,
        display: "flex",
        alignItems: "center",
        gap: 10,
        height: 36,
        margin: "20px 0 16px",
        padding: "0 11px",
        borderRadius: 9,
        color: PALETTE.quiet,
      }}
    >
      <Icon name="search" />
      <span>Search</span>
    </div>
    <NavItem icon="today">Today</NavItem>
    <NavItem icon="accounts">Accounts</NavItem>
    <NavItem icon="renewals" active>
      Renewals
    </NavItem>
    <NavItem icon="usage">Usage</NavItem>
    <NavItem icon="inbox" count={4}>
      Inbox
    </NavItem>
    <div
      style={{ margin: "30px 12px 8px", fontSize: 13, color: PALETTE.quiet }}
    >
      Saved views
    </div>
    {[
      "Quiet for two weeks",
      "Contracts over $50k",
      "New this quarter",
      "Changed owner",
    ].map((view) => (
      <div
        key={view}
        style={{
          height: 34,
          lineHeight: "34px",
          padding: "0 12px",
          color: PALETTE.soft,
        }}
      >
        {view}
      </div>
    ))}
    <div
      style={{
        ...place(14, APP.h - 62),
        width: SIDEBAR - 28,
        display: "flex",
        alignItems: "center",
        gap: 11,
        padding: "0 10px",
        height: 40,
        boxSizing: "border-box",
      }}
    >
      <span
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          background: "#3A3733",
          fontSize: 12,
          display: "grid",
          placeItems: "center",
          fontWeight: 600,
        }}
      >
        IV
      </span>
      <span style={{ color: PALETTE.soft }}>Ines Varga</span>
    </div>
  </div>
);

const Button = ({
  icon,
  children,
}: {
  icon: keyof typeof PATHS;
  children: ReactNode;
}) => (
  <div
    style={{
      ...outlined,
      display: "flex",
      alignItems: "center",
      gap: 8,
      height: 36,
      padding: "0 14px 0 11px",
      borderRadius: 9,
      color: PALETTE.soft,
      fontSize: 14.5,
    }}
  >
    <Icon name={icon} size={15} />
    {children}
  </div>
);

/** January as a row of bars: what renews on which day. */
const Month = ({ t }: { t: number }) => {
  const left = SIDEBAR + 36;
  const step = (APP.w - 36 - left) / january.length;
  return (
    <div style={place(left, 128)}>
      {january.map((value, i) => {
        const row = risky.find((account) => account.renews === i + 1)?.row;
        const hot =
          row === undefined
            ? 0
            : outCubic(progress(t, scanAt(row), scanAt(row) + 0.4));
        const height = 4 + value * 74;
        return (
          <div key={i} style={{ ...place(i * step, 0), width: step }}>
            <div
              style={{
                ...place(0, 84 - height),
                width: step - 9,
                height,
                borderRadius: 4,
                background: value
                  ? "rgba(250,248,243,.17)"
                  : "rgba(250,248,243,.05)",
              }}
            >
              <div
                style={{
                  ...fill,
                  borderRadius: 4,
                  background: PALETTE.signal,
                  opacity: hot,
                }}
              />
            </div>
            <div
              style={{
                ...place(0, 95),
                width: step - 9,
                textAlign: "center",
                fontSize: 12.5,
                color: hot > 0.5 ? PALETTE.paper : PALETTE.quiet,
              }}
            >
              {i + 1}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const Spark = ({ values, hot }: { values: number[]; hot: number }) => {
  const [w, h] = [164, 30];
  let d = "";
  let last = [0, 0];
  values.forEach((value, i) => {
    const [x, y] = [
      (i / (values.length - 1)) * w,
      h - clamp((value - 0.14) * 1.36, 0.02, 1) * h,
    ];
    const middle = ((last[0] ?? 0) + x) / 2;
    d += i ? `C${middle} ${last[1]} ${middle} ${y} ${x} ${y}` : `M${x} ${y}`;
    last = [x, y];
  });
  return (
    <svg
      aria-hidden
      width={w + 8}
      height={h + 8}
      viewBox={`-2 -4 ${w + 8} ${h + 8}`}
      fill="none"
      strokeWidth={1.8}
      strokeLinecap="round"
      style={{ display: "block", overflow: "visible" }}
    >
      <path d={d} stroke="#8C8982" />
      <path
        d={d}
        stroke={PALETTE.signal}
        strokeWidth={2.1}
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={1 - hot}
        opacity={hot > 0 ? 1 : 0}
      />
      <circle
        cx={last[0]}
        cy={last[1]}
        r={3.4}
        fill={PALETTE.signal}
        opacity={smooth(progress(hot, 0.85, 1))}
      />
    </svg>
  );
};

const Health = ({
  t,
  row,
  order,
}: {
  t: number;
  row: number;
  order: number;
}) => {
  const seen = outCubic(progress(t, scanAt(row) + 0.06, scanAt(row) + 0.34));
  const unseen = 1 - progress(t, scanAt(row) - 0.04, scanAt(row) + 0.1);
  const sent =
    order < 0
      ? 0
      : outCubic(
          progress(t, cue.sent + 0.12 * order, cue.sent + 0.35 + 0.12 * order),
        );
  const state: CSSProperties = {
    ...place(0, 0),
    height: 28,
    display: "flex",
    alignItems: "center",
    gap: 8,
    whiteSpace: "nowrap",
    fontSize: 14.5,
  };
  const mark = (background: string) => (
    <span style={{ width: 7, height: 7, borderRadius: 4, background }} />
  );
  return (
    <div style={{ position: "relative", height: 28 }}>
      <div style={{ ...state, color: PALETTE.quiet, opacity: unseen }}>
        Not checked
      </div>
      {order < 0 ? (
        <div style={{ ...state, color: PALETTE.soft, opacity: seen }}>
          {mark("#8C8982")}Healthy
        </div>
      ) : (
        <>
          <div
            style={{
              ...state,
              left: -11,
              padding: "0 13px 0 11px",
              borderRadius: 14,
              background: "rgba(255,88,52,.17)",
              color: "#FF8468",
              fontWeight: 600,
              opacity: seen * (1 - sent),
              transform: `translateY(${sent * -9}px)`,
            }}
          >
            {mark(PALETTE.signal)}At risk
          </div>
          <div
            style={{
              ...state,
              left: -2,
              gap: 7,
              color: PALETTE.paper,
              fontWeight: 600,
              opacity: sent,
              transform: `translateY(${(1 - sent) * 9}px)`,
            }}
          >
            <Icon name="check" size={16} stroke={2} draw={sent} />
            Email sent
          </div>
        </>
      )}
    </div>
  );
};

const Table = ({ t }: { t: number }) => {
  const head: CSSProperties = { fontSize: 13.5, color: PALETTE.quiet };
  const cell = (x: number, more: CSSProperties = {}): CSSProperties => ({
    ...place(x - TABLE.left, 0),
    lineHeight: `${TABLE.row}px`,
    color: PALETTE.soft,
    ...numerals,
    ...more,
  });
  return (
    <>
      {(
        [
          ["Account", COLUMN.account],
          ["Health", COLUMN.health],
          ["Usage, last 90 days", COLUMN.usage],
          ["Renews", COLUMN.renews],
          ["Owner", COLUMN.owner],
        ] as const
      ).map(([label, x]) => (
        <div key={label} style={{ ...place(x, TABLE.top - 34), ...head }}>
          {label}
        </div>
      ))}
      <div
        style={{
          ...place(COLUMN.contract - 120, TABLE.top - 34),
          ...head,
          width: 120,
          textAlign: "right",
        }}
      >
        Contract
      </div>
      {accounts.map((account, row) => {
        const order = risky.findIndex((r) => r.row === row);
        const atRisk = order >= 0;
        const start = scanAt(row);
        const pass = Math.exp(-(((t - start) / 0.16) ** 2));
        const hot = atRisk ? smooth(progress(t, start, start + 0.55)) : 0;
        // Healthy rows step back while the agent works, so the three that matter stand alone.
        const back = atRisk
          ? 0
          : smooth(progress(t, start + 0.25, start + 0.7)) *
            (1 - smooth(progress(t, cue.sent, cue.sent + 0.8)));
        const loud = hot > 0.4;
        return (
          <div
            key={account.name}
            data-lift={atRisk ? rise(t, row, order) : undefined}
            style={{
              ...place(TABLE.left, TABLE.top + row * TABLE.row + 1),
              width: TABLE.right - TABLE.left,
              height: TABLE.row - 1,
              borderRadius: 12,
              fontSize: 15.5,
              opacity: 1 - back * 0.55,
            }}
          >
            <div
              style={{
                ...place(16, -1),
                right: 16,
                height: 1,
                background: PALETTE.line,
              }}
            />
            <div
              style={{
                ...fill,
                borderRadius: 12,
                background: PALETTE.paper,
                opacity: pass * 0.09,
              }}
            />
            <div
              style={{
                ...place(COLUMN.account - TABLE.left, 12),
                width: 28,
                height: 28,
                borderRadius: 8,
                background: `hsl(${28 + row * 5} 6% ${19 + (row % 4) * 3}%)`,
                color: PALETTE.soft,
                fontSize: 12,
                display: "grid",
                placeItems: "center",
                fontWeight: 600,
              }}
            >
              {account.name.slice(0, 2)}
            </div>
            <div
              style={cell(COLUMN.account + 42, {
                color: PALETTE.paper,
                letterSpacing: "-.005em",
                fontWeight: 600,
              })}
            >
              {account.name}
            </div>
            <div
              style={{ ...place(COLUMN.health - TABLE.left, 12), width: 140 }}
            >
              <Health t={t} row={row} order={order} />
            </div>
            <div style={place(COLUMN.usage - TABLE.left, 7)}>
              <Spark values={account.usage} hot={hot} />
            </div>
            <div
              style={cell(COLUMN.usage + 184, {
                color: loud ? PALETTE.paper : PALETTE.quiet,
                fontWeight: loud ? 600 : 500,
              })}
            >
              {account.change < 0 ? "−" : "+"}
              {Math.abs(account.change)}%
            </div>
            <div
              style={cell(COLUMN.contract - 120, {
                width: 120,
                textAlign: "right",
              })}
            >
              {account.contract}
            </div>
            <div style={cell(COLUMN.renews)}>January {account.renews}</div>
            <div style={cell(COLUMN.owner, { color: PALETTE.quiet })}>
              {account.owner}
            </div>
          </div>
        );
      })}
    </>
  );
};

/* ---------------------------------------------------------- the agent bar */

const DOT = 46;
const BUTTON = 176;

/** The bar changes from prompt to progress to approval to receipt, and one orange shape goes with it. */
const barAt = (t: number) => {
  const a = spring(t, cue.send + 0.06, 13, 0.88);
  const b = spring(t, cue.ready, 11.5, 0.86);
  const c = spring(t, cue.sent, 13, 0.88);
  const morph = (
    prompt: number,
    working: number,
    approve: number,
    done: number,
  ) => mix(mix(mix(prompt, working, a), approve, b), done, c);
  const w = morph(660, 300, 660, 226);
  const h = morph(128, 62, 322, 62);
  const width = Math.max(
    DOT,
    mix(DOT, BUTTON, spring(t, cue.ready + 0.12, 12, 0.9)) +
      (DOT - BUTTON) * spring(t, cue.sent, 15, 1),
  );
  // While the agent works, the dot rolls to and fro in a small lane.
  const works =
    smooth(progress(t, cue.send + 0.55, cue.send + 0.9)) *
    (1 - smooth(progress(t, cue.ready - 0.25, cue.ready)));
  const lane = 5 + Math.sin(Math.max(0, t - cue.send - 0.55) * 5.6) * 5;
  return {
    w,
    h,
    r: Math.min(morph(28, 31, 30, 31), h / 2),
    sink: 15 * spring(t, cue.sent + 0.05, 8, 1),
    x: morph(w - 18 - DOT, 8 + lane * works, w - 18 - width, 8),
    y: h - morph(16, 8, 18, 8) - DOT,
    width,
  };
};

const AgentBar = () => {
  const t = useSeconds();
  const bar = barAt(t);
  const before = barAt(t - 1 / 120);
  const speed =
    (bar.x +
      bar.width / 2 -
      bar.w / 2 -
      (before.x + before.width / 2 - before.w / 2)) *
    120;
  const dip = (when: number) => Math.exp(-(((t - when) / 0.075) ** 2));
  const press = clamp(dip(cue.send) + dip(cue.click));
  const typed = PROMPT.slice(0, typedAt(t));
  const composing = show(t, -1, cue.send + 0.02);
  const working = show(t, cue.send + 0.3, cue.ready - 0.12);
  const approving = show(t, cue.ready + 0.14, cue.sent - 0.04, 0.3);
  const done = show(t, cue.sent + 0.24, 99);
  const caret = (t > cue.type && t < cue.typed + 0.12) || (t * 1.9) % 1 < 0.55;
  const checked = Math.round(
    (accounts.filter((_, row) => t >= scanAt(row)).length / accounts.length) *
      48,
  );
  const trail = clamp(Math.abs(speed) / 500) * (bar.width < DOT + 4 ? 1 : 0);
  const hover =
    smooth(progress(t, cue.click - 0.4, cue.click - 0.25)) *
    (1 - progress(t, cue.sent, cue.sent + 0.1));
  const line: CSSProperties = {
    lineHeight: `${bar.h}px`,
    fontSize: 18.5,
    letterSpacing: "-.008em",
    whiteSpace: "nowrap",
  };

  return (
    <div
      data-shot="bar"
      data-lift={72}
      style={{
        ...place((SIDEBAR + APP.w - bar.w) / 2, 960 + bar.sink - bar.h),
        width: bar.w,
        height: bar.h,
        borderRadius: bar.r,
        background: PALETTE.raised,
        overflow: "hidden",
      }}
    >
      {composing > 0 ? (
        <div style={{ ...fill, opacity: composing }}>
          <div
            style={{
              ...place(26, 24),
              fontSize: 25,
              lineHeight: "32px",
              letterSpacing: "-.014em",
              whiteSpace: "nowrap",
              display: "flex",
              alignItems: "center",
            }}
          >
            <span style={{ whiteSpace: "pre" }}>{typed}</span>
            <span
              style={{
                width: 2.5,
                height: 29,
                marginLeft: 2,
                borderRadius: 2,
                background: PALETTE.signal,
                opacity: caret ? 1 : 0,
              }}
            />
            {typed ? null : (
              <span style={{ color: PALETTE.quiet, marginLeft: 3 }}>
                Ask Tenure to do something
              </span>
            )}
          </div>
          <div
            style={{
              position: "absolute",
              left: 20,
              bottom: 20,
              display: "flex",
              alignItems: "center",
              gap: 10,
              color: PALETTE.quiet,
            }}
          >
            <span
              style={{
                ...outlined,
                width: 38,
                height: 38,
                borderRadius: 20,
                display: "grid",
                placeItems: "center",
              }}
            >
              <Icon name="clip" size={18} />
            </span>
            <span
              style={{
                ...outlined,
                height: 38,
                borderRadius: 20,
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "0 15px 0 12px",
                fontSize: 15.5,
                color: PALETTE.soft,
              }}
            >
              <Icon name="renewals" />
              January renewals
            </span>
          </div>
        </div>
      ) : null}

      {working > 0 ? (
        <div
          style={{
            ...place(76, 0),
            ...line,
            ...numerals,
            color: PALETTE.soft,
            opacity: working,
          }}
        >
          Checked <span style={{ color: PALETTE.paper }}>{checked}</span> of 48
          accounts
        </div>
      ) : null}

      {approving > 0 ? (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 322,
            opacity: approving,
          }}
        >
          <div
            style={{
              ...place(26, 22),
              fontSize: 22,
              letterSpacing: "-.018em",
              fontWeight: 600,
              whiteSpace: "nowrap",
            }}
          >
            3 emails ready to send
          </div>
          {risky.map((account, i) => {
            const k = outCubic(
              progress(
                t,
                cue.ready + 0.2 + i * 0.09,
                cue.ready + 0.62 + i * 0.09,
              ),
            );
            return (
              <div
                key={account.name}
                style={{
                  ...place(26, 66 + i * 59),
                  right: 26,
                  height: 58,
                  boxSizing: "content-box",
                  borderTop: "1px solid rgba(250,248,243,.12)",
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  opacity: k,
                  transform: `translateY(${(1 - k) * 14}px)`,
                }}
              >
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    background: "#3A3733",
                    fontSize: 13,
                    display: "grid",
                    placeItems: "center",
                    fontWeight: 600,
                    flex: "none",
                  }}
                >
                  {account.risk.contact.replace(/[^A-Z]/g, "")}
                </span>
                <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap" }}>
                  <span
                    style={{
                      display: "block",
                      fontSize: 16,
                      lineHeight: "21px",
                      fontWeight: 600,
                    }}
                  >
                    {account.risk.contact}
                    <span style={{ color: PALETTE.quiet, fontWeight: 500 }}>
                      {" "}
                      at {account.name}
                    </span>
                  </span>
                  <span
                    style={{
                      display: "block",
                      fontSize: 14.5,
                      lineHeight: "20px",
                      color: PALETTE.soft,
                    }}
                  >
                    {account.risk.line}
                  </span>
                </span>
                <span
                  style={{
                    ...numerals,
                    alignSelf: "flex-start",
                    marginTop: 8,
                    fontSize: 15.5,
                    lineHeight: "21px",
                    color: PALETTE.soft,
                  }}
                >
                  {account.contract}
                </span>
              </div>
            );
          })}
          <div
            style={{
              position: "absolute",
              left: 26,
              bottom: 18,
              height: DOT,
              lineHeight: `${DOT}px`,
              fontSize: 16,
              color: PALETTE.soft,
            }}
          >
            Read them first
          </div>
        </div>
      ) : null}

      {done > 0 ? (
        <div style={{ ...place(74, 0), ...line, opacity: done }}>
          3 emails sent
        </div>
      ) : null}

      {trail > 0.02
        ? [0, 1].map((i) => (
            <svg
              key={i}
              aria-hidden
              width={22}
              height={DOT}
              viewBox="0 0 22 46"
              style={{
                ...place(
                  bar.x + (speed > 0 ? -14 - i * 15 : DOT - 8 + i * 15),
                  bar.y,
                ),
                display: "block",
                opacity: trail * (i ? 0.45 : 0.8),
                transform: speed > 0 ? "none" : "scaleX(-1)",
              }}
            >
              <path
                d={
                  i
                    ? "M17 9C10 16 10 30 17 37C12 31 12 15 17 9Z"
                    : "M19 3C8 11 8 35 19 43C13 34 13 12 19 3Z"
                }
                fill={PALETTE.signal}
              />
            </svg>
          ))
        : null}

      <div
        data-shot="send"
        data-glow={
          progress(t, cue.type, cue.type + 0.35) * 0.5 * (1 + press * 1.4)
        }
        style={{
          ...place(bar.x, bar.y),
          width: bar.width,
          height: DOT,
          borderRadius: DOT / 2,
          background: typed ? PALETTE.signal : "#4A4743",
          color: "#1A0B06",
          transform: `scale(${1 - press * 0.09 + hover * 0.025})`,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            ...fill,
            display: "grid",
            placeItems: "center",
            opacity: composing,
          }}
        >
          <Icon name="up" size={23} stroke={1.9} />
        </div>
        <div
          style={{
            ...fill,
            display: "grid",
            placeItems: "center",
            opacity:
              approving * progress(t, cue.ready + 0.25, cue.ready + 0.45),
            fontSize: 17,
            fontWeight: 600,
            letterSpacing: "-.01em",
            whiteSpace: "nowrap",
          }}
        >
          Send 3 emails
        </div>
        <div
          style={{
            ...fill,
            display: "grid",
            placeItems: "center",
            opacity: done,
          }}
        >
          <Icon
            name="check"
            size={24}
            stroke={2}
            draw={outCubic(progress(t, cue.sent + 0.22, cue.sent + 0.6))}
          />
        </div>
      </div>
    </div>
  );
};

export const SampleApp = () => {
  const t = useSeconds();
  const fontFamily = useFont();
  const known = outCubic(progress(t, cue.scanned - 0.1, cue.scanned + 0.4));
  return (
    // Size, line height and spacing are set here so the page around it cannot change them.
    <div
      style={{
        position: "absolute",
        width: APP.w,
        height: APP.h,
        overflow: "hidden",
        background: PALETTE.ink,
        color: PALETTE.paper,
        fontFamily,
        fontSize: 16,
        fontWeight: 500,
        lineHeight: "normal",
        letterSpacing: "normal",
        textAlign: "left",
        WebkitFontSmoothing: "antialiased",
      }}
    >
      <Sidebar />
      <div
        style={{
          ...place(SIDEBAR + 36, 34),
          fontSize: 30,
          letterSpacing: "-.026em",
          fontWeight: 600,
        }}
      >
        January renewals
      </div>
      <div
        style={{
          ...place(SIDEBAR + 36, 76),
          fontSize: 15.5,
          color: PALETTE.quiet,
          whiteSpace: "nowrap",
        }}
      >
        48 accounts, $1.92 million in contracts
        <span style={{ color: PALETTE.soft, opacity: known }}>
          , {Math.round(3 * known)} at risk
        </span>
      </div>
      <div
        style={{
          position: "absolute",
          right: 36,
          top: 38,
          display: "flex",
          gap: 9,
        }}
      >
        <Button icon="filter">Filter</Button>
        <Button icon="export">Export</Button>
      </div>
      <Month t={t} />
      <Table t={t} />
      <AgentBar />
    </div>
  );
};
