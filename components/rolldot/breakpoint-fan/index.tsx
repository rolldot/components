"use client";
import { useId } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type BreakpointFanId, breakpointFanTimeline } from "./timeline";

export interface BreakpointFanProps extends ProductMotionProps {
  /** Leaves out the backdrop, dot grid, toolbar and fit to the frame, so it can sit inside your own layout. */
  inline?: boolean;
  /** Site name at the top of each page layout. */
  brand?: string;
  /** Headline of the page. Desktop and phone break it into two lines. */
  title?: string;
  /** Label of the button under the headline. */
  action?: string;
  /** Frame at 30 fps of the click that opens the size menu. The rest follows from it. Negative counts as 0. */
  clickAt?: number;
  /** Shows or hides the animated mouse pointer. */
  pointer?: boolean;
  /** Moves, trims or stretches single parts: "open", "select", "desktop", "tablet", "phone". */
  timing?: Timing<BreakpointFanId>;
}

const devices = [
  {
    name: "Desktop",
    pixels: 1440,
    width: 580,
    art: 1,
    icon: "M3 4H21V17H3ZM12 17V21M8 21H16",
  },
  {
    name: "Tablet",
    pixels: 820,
    width: 324,
    art: 0.75,
    icon: "M4 2H20V22H4ZM11 19H13",
  },
  {
    name: "Phone",
    pixels: 390,
    width: 232,
    art: 0.585,
    icon: "M6 2H18V22H6ZM11 19H13",
  },
];

function Device({ index }: { index: number }) {
  return (
    <svg
      aria-hidden="true"
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={devices[index].icon} />
    </svg>
  );
}

function Landscape({
  accent,
  zoom,
  breeze,
}: {
  accent: string;
  zoom: number;
  breeze: number;
}) {
  const key = useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 580 400"
      width={580 * zoom}
      height={400 * zoom}
      style={{ position: "absolute", bottom: 0, right: 0 }}
    >
      <defs>
        <linearGradient id={`${key}lake`} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#f4baa0" />
          <stop offset=".18" stopColor="#c8d1cb" />
          <stop offset=".56" stopColor="#6d9fac" />
          <stop offset="1" stopColor="#23475a" />
        </linearGradient>
        <linearGradient id={`${key}sun`} x1="0" x2=".16" y1="0" y2="1">
          <stop stopColor={accent} />
          <stop offset="1" stopColor="#ffba7c" />
        </linearGradient>
        <linearGradient id={`${key}peak`} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#343e65" />
          <stop offset=".46" stopColor="#737797" />
          <stop offset="1" stopColor="#e2bbbe" />
        </linearGradient>
        <pattern
          id={`${key}ink`}
          width="47"
          height="43"
          patternUnits="userSpaceOnUse"
        >
          {Array.from({ length: 69 }, (_, i) => (
            <path
              key={i * 19}
              d={`M${(i * i * 73) % 47} ${(i * 37) % 43}l${(i % 9) * 0.35 + 0.2} .08`}
              stroke={i % 3 ? "#2d2945" : "#fff"}
              strokeWidth=".66"
              opacity=".23"
            />
          ))}
        </pattern>
      </defs>
      <circle cx="430" cy={169 - 13 * breeze} r="92" fill={`url(#${key}sun)`} />
      <g
        transform={`translate(${-24 * breeze} 0)`}
        fill="#fff6ef"
        opacity=".74"
      >
        <path d="M259 182H414L310 186H326L214 191 305 184ZM431 111H489Q517 104 528 112H640V117L473 120 526 115H431ZM445 210H610V221H492L537 215Z" />
      </g>
      <path
        d="M157 267 223 249 235 262 282 235 322 253 400 240 453 214 474 224 553 187 600 198V311H149Z"
        fill="#caa5ab"
      />

      <path
        d="M470 131h110M495 139h85M324 169h53M290 174h64"
        stroke="#fff4dd"
        strokeWidth="2"
        opacity=".8"
      />
      <path
        d="M107 316Q281 275 368 177L392 177Q460 259 608 274V332Z"
        fill={`url(#${key}peak)`}
      />
      <path
        d="M382 180Q420 247 556 298L402 282L366 247L339 260L363 223Z"
        fill="#303f65"
      />
      <path
        d="M368 177H392Q411 200 444 222L408 207L420 222L396 208L397 221L381 198L366 225L369 208L341 232L352 213L305 234Q344 205 368 177"
        fill="#fff5df"
      />
      <path
        d="M402 223L428 258 484 282 427 252 437 252ZM366 212L303 257 325 234 217 287 320 226ZM383 211L375 242 366 251 372 248 361 263 381 244Z"
        fill="#f3c7ba"
        opacity=".68"
      />
      <path
        d="M0 292L63 278L136 295L235 268L285 277L347 256L428 279L524 244L580 249V332H0Z"
        fill="#8692a3"
      />
      <path
        d="M0 301L52 293L111 306L178 289L227 294L312 278L384 299L481 271L580 264V336H0Z"
        fill="#39546d"
      />
      <path d="M0 315H580V400H0Z" fill={`url(#${key}lake)`} />
      <path
        d="M0 315H580M190 328H363M167 347H235M358 356H519M182 373H283M78 358H123"
        stroke="#fbe8c7"
        strokeWidth="2"
      />
      <path
        d="M347 319H497L416 324H460L389 328H472L421 335H456L406 340L446 343L419 347H398L428 342L383 337L416 332L368 330L399 325Z"
        fill="#ffe1b3"
      />
      <path
        d="M0 314L103 316L179 337H0ZM580 286L473 313L411 316L580 319Z"
        fill="#264254"
      />
      {Array.from({ length: 31 }, (_, i) => (
        <path
          key={i * 7}
          d={`M${140 + ((i * 93) % 349) + 4 * Math.sin(i + 5 * breeze)} ${317 + ((37 * i) % 77)}h${7 + ((i * 29) % 80)}`}
          stroke={i % 3 ? "#fff0d9" : "#3f5b75"}
          strokeWidth={i % 5 === 0 ? 1.8 : 1}
          opacity=".7"
        />
      ))}
      <g transform="translate(495,303)">
        <path d="M-17 1V-72H17V1Z" fill="#853f3c" />
        {[-19, -37, -55, -73].map((y, i) => (
          <g key={y} transform={`translate(0 ${y}) scale(${1 - i * 0.09})`}>
            <path
              d="M-34 -8Q-28 -1 -14 -6L0 -16L14 -6Q28 -1 34 -8L24 0H-24Z"
              fill="#192d43"
            />
            <path d="M-23 0H23" stroke="#f48856" strokeWidth="2" />
            <path
              d="M-13 3v8m5 -8v8m16 -8v8m5 -8v8"
              stroke="#ffcd8d"
              strokeWidth="2"
            />
          </g>
        ))}
        <path
          d="M-1 -84V-110M-5 -90H3M-4 -94H2"
          stroke="#17293d"
          strokeWidth="2"
        />
      </g>
      <path
        d="M580 277Q540 296 521 289L481 302 455 305 411 316H580Z"
        fill="#19384a"
      />
      <g transform={`translate(${306 + 26 * breeze} 349)`}>
        <path d="M-24 -6Q0 -1 28 -6L20 0H-15Z" fill="#192839" />
        <path
          d="M-13 -6L-7 -14H10L16 -6ZM-3 -14L-19 -37 -3 -46Z"
          fill="#ffebce"
        />
        <path d="M-3 -6V-48" stroke="#192839" />
        <path d="M-14 3H21M-3 6H14" stroke="#fff5c8" />
      </g>
      <g fill="#132f3d">
        <path d="M0 329L78 349L167 367L248 393L333 400H0ZM580 320L524 348L454 363L352 400H580Z" />
        {[
          [21, 353, 72],
          [47, 357, 33],
          [85, 363, 42],
          [113, 372, 31],
          [151, 380, 34],
          [202, 393, 21],
          [429, 379, 26],
          [455, 376, 43],
          [480, 365, 31],
          [502, 356, 68],
          [532, 353, 99],
          [556, 351, 63],
          [575, 345, 126],
        ].map(([x, y, h]) => (
          <path
            key={x}
            transform={`translate(${x} ${y}) scale(${h / 100})`}
            d="M-3 3V-17L-26 -13L-13 -34L-20 -32L-10 -52L-15 -49L-6 -71L-10 -68L0 -100L10 -68L6 -71L15 -49L10 -52L20 -32L13 -34L26 -13L3 -17V3Z"
          />
        ))}
      </g>
      <path
        transform={`translate(${-32 * breeze} ${-17 * breeze})`}
        d="M269 137q7 -1 12 5q2 -8 12 -10M299 119q5 -1 9 3q2 -5 9 -7M304 151q5 -1 8 3q3 -5 9 -7"
        stroke="#172c35"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <rect width="580" height="400" fill={`url(#${key}ink)`} />
    </svg>
  );
}

function Page({
  index,
  breeze,
  brand = "Koya",
  title = "Wild Japan",
  action = "Explore",
  accent = "#fa592d",
}: BreakpointFanProps & { index: number; breeze: number }) {
  const { width, art } = devices[index];
  const pad = [32, 23, 18][index];
  const words = title.trim().split(/\s+/);
  const split = words
    .slice(1)
    .reduce(
      (best, _, i) =>
        Math.abs(words.slice(0, i + 1).join(" ").length - title.length / 2) <
        Math.abs(words.slice(0, best).join(" ").length - title.length / 2)
          ? i + 1
          : best,
      1,
    );
  const lines =
    index === 1 || words.length === 1
      ? [title]
      : [words.slice(0, split).join(" "), words.slice(split).join(" ")];
  const textWidth = [258, 278, 194][index];
  const size = Math.max(
    [42, 26, 24][index],
    Math.min(
      [90, 54, 51][index],
      (textWidth * 1.83) / Math.max(...lines.map((line) => line.length)),
    ),
  );
  return (
    <div
      style={{
        position: "relative",
        width,
        height: 400,
        overflow: "hidden",
        borderRadius: 12,
        background: "linear-gradient(#b1d0df,#f0e9e9 34%,#ffb991 72%)",
        color: "#152934",
        boxShadow:
          "0 21px 42px -10px #080f234d, 0 2px 6px #0001,0 0 0 1px #ffffff38",
      }}
    >
      <Landscape accent={accent} zoom={art} breeze={breeze} />
      <div
        style={{
          position: "absolute",
          inset: pad,
          top: pad * 0.78,
          display: "flex",
          alignItems: "center",
          gap: 6,
          height: 26,
          fontSize: index ? 19 : 22,
          fontWeight: 700,
        }}
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          style={{ flexShrink: 0 }}
        >
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d="M12 0V10"
              stroke={accent}
              strokeWidth="2.6"
              transform={`rotate(${i * 30} 12 12)`}
            />
          ))}
        </svg>
        <span style={{ ...motionClip, flex: 1 }}>{brand}</span>
        {index === 0 ? (
          <span style={{ fontWeight: 500, fontSize: 15, wordSpacing: 19 }}>
            Journeys Journal About
          </span>
        ) : (
          <svg aria-hidden="true" width="21" height="20">
            <path d="M1 7H20M1 13H20" stroke="currentColor" strokeWidth="2" />
          </svg>
        )}
      </div>
      <div
        style={{
          position: "absolute",
          left: pad,
          top: [75, 71, 57][index],
          width: textWidth,
          fontWeight: 600,
          fontSize: size,
          lineHeight: 1,
          letterSpacing: "-.067em",
        }}
      >
        {lines.map((line, i) => (
          <div
            key={i}
            style={{
              ...motionClip,
              paddingBottom: ".12em",
              marginBottom: "-.22em",
            }}
          >
            {line}
          </div>
        ))}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            width: "fit-content",
            maxWidth: index ? 121 : 208,
            boxSizing: "border-box",
            padding: index ? "9px 14px" : "12px 19px",
            marginTop: index ? 24 : 33,
            background: "#152934",
            color: "#fff9e9",
            fontWeight: 500,
            fontSize: index ? 14 : 16,
            letterSpacing: "-.02em",
            borderRadius: 40,
          }}
        >
          <span style={motionClip}>{action}</span>
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            style={{ flexShrink: 0 }}
          >
            <path
              d="M2 12L12 2M2 2H12V12"
              stroke="currentColor"
              strokeWidth="1.8"
              fill="none"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

export function BreakpointFan(props: BreakpointFanProps) {
  const { pointer = true, accent = "#fa592d" } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    background:
      props.background ??
      (dark
        ? "radial-gradient(ellipse at 42% -20%,#2d3848,#14171c 70%)"
        : "linear-gradient(#eff3fa,#d5dce9)"),
  });
  const { frame, glide } = scene;
  const timeline = useTimeline(
    breakpointFanTimeline,
    props,
    scene.length,
    props.timing,
  );
  const open = timeline.get("open");
  const select = timeline.get("select");
  const progress = (id: BreakpointFanId) =>
    motionEase(timeline.get(id).progress(frame));
  const menu = progress("open") * (1 - progress("select"));
  const desktop = progress("desktop");
  const tablet = progress("tablet");
  const phone = progress("phone");
  const trigger = { x: 1015, y: -53 };
  const option = { x: 963, y: 114 };
  const tip = samplePointer(
    [
      { frame: open.start - 24, x: 1115, y: 126 },
      { frame: open.start - 3, ...trigger, bend: -0.19 },
      { frame: open.start, ...trigger, click: true },
      { frame: open.end, ...trigger },
      { frame: select.start - 4, ...option, bend: -0.15 },
      { frame: select.start, ...option, click: true },
    ],
    frame,
  );
  const surface = dark ? "#282a2e" : "#fff";
  const hover = tip.y > 88 && tip.y < 138;
  return (
    <ProductStage
      scene={scene}
      inline={props.inline}
      designWidth={1280}
      designHeight={720}
    >
      {!props.inline && !props.background && (
        <div
          style={{
            position: "absolute",
            width: 1600,
            height: 940,
            background: `radial-gradient(circle at center,${dark ? "#ffffff27" : "#2836452a"} 1px,transparent 1.25px)`,
            backgroundSize: "28px 28px",
            transform: `scale(${1 - 0.14 * desktop})`,
          }}
        />
      )}
      <div style={{ paddingBlock: 84 }}>
        <div style={{ position: "relative", width: 1280, height: 452 }}>
          {!props.inline && (
            <div
              style={{
                position: "absolute",
                left: 640,
                top: 483,
                opacity: desktop,
                transform: `translate(-50%,${22 * (1 - desktop)}px)`,
                border: `1px solid ${scene.edge}`,
                borderRadius: 18,
                background: surface,
                boxShadow: "0 10px 24px #0002,inset 0 1px #fff2",
                display: "flex",
                alignItems: "center",
                padding: 7,
                gap: 5,
              }}
            >
              {[
                "M5 3 19 13 13 14 10 20Z",
                "M8 3V21M16 3V21M3 8H21M3 16H21",
                "M4 20V4H20V20Z",
                "M4 7V4H20V7M12 4V20M9 20H15",
                "M6 4L20 12 6 20Z",
              ].map((d, i) => (
                <div
                  key={d}
                  style={{
                    width: 44,
                    height: 44,
                    background: i === 0 ? "#326cef" : "transparent",
                    borderRadius: 11,
                    display: "grid",
                    placeItems: "center",
                    marginLeft: i === 4 ? 15 : 0,
                  }}
                >
                  <svg width="25" height="25" viewBox="0 0 24 24">
                    <path
                      d={d}
                      stroke={i ? scene.color : "white"}
                      fill={i ? "none" : "#fff"}
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              ))}
              <span
                style={{
                  padding: "0 15px",
                  fontSize: 17,
                  fontWeight: 600,
                  opacity: 0.8,
                }}
              >
                Fit
              </span>
            </div>
          )}
          {[2, 1, 0].map((index) => {
            const t = [desktop, tablet, phone][index];
            if (index && t === 0) return null;
            const x = [245.6 - 195.6 * t, 560 + 92 * t, 695 + 303 * t][index];
            const scale = index ? 1 : 1.36 - 0.36 * t;
            const device = devices[index];
            return (
              <div
                key={device.name}
                style={{
                  position: "absolute",
                  left: 0,
                  top: 52,
                  opacity: index ? motionEase(t * 3) : 1,
                  transformOrigin: "0 50%",
                  transform: `translateX(${x}px) scale(${scale})${glide(t > 0 && t < 1)}`,
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    top: -45 / scale,
                    transformOrigin: "0 0",
                    transform: `scale(${1 / scale})`,
                    display: "flex",
                    gap: 10,
                    alignItems: "center",
                    fontSize: 21,
                    fontWeight: 600,
                    opacity: index ? motionEase((t - 0.55) / 0.45) : 1,
                  }}
                >
                  <Device index={index} />
                  {device.name}
                  <span
                    style={{
                      fontWeight: 500,
                      fontSize: 18,
                      color: dark ? "#a3a8b2" : "#646b74",
                    }}
                  >
                    {device.pixels}
                  </span>
                </div>
                <Page
                  {...props}
                  index={index}
                  breeze={motionEase(
                    frame / Math.max(1, timeline.get("phone").end),
                  )}
                />
              </div>
            );
          })}
          <div
            style={{
              position: "absolute",
              top: -73,
              right: 246,
              width: 40,
              height: 40,
              display: "grid",
              placeItems: "center",
              background: surface,
              borderRadius: 12,
              opacity: 1 - progress("select"),
              boxShadow: `inset 0 0 0 1px ${scene.edge}`,
            }}
          >
            <svg aria-hidden="true" width="20" height="20">
              <path
                d="M10 1V19M1 10H19"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          {menu > 0 && (
            <div
              style={{
                ...scene.panel,
                position: "absolute",
                right: 246,
                top: -22,
                width: 320,
                padding: 8,
                background: surface,
                opacity: menu,
                transformOrigin: "100% 0",
                transform: `scale(${0.92 + 0.08 * menu})${glide(menu < 1)}`,
                fontSize: 21,
              }}
            >
              {[1, 2].map((index) => (
                <div
                  key={index}
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    height: 51,
                    padding: "0 14px",
                  }}
                >
                  <Device index={index} />
                  {devices[index].name}
                  <span
                    style={{ marginLeft: "auto", fontSize: 18, opacity: 0.65 }}
                  >
                    {devices[index].pixels} px
                  </span>
                </div>
              ))}
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  height: 51,
                  padding: "0 14px",
                  borderRadius: 10,
                  background: hover ? scene.edge : undefined,
                }}
              >
                <svg aria-hidden="true" width="23" height="23">
                  <path
                    d="M3 11.5H20M11.5 3V20"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                Add both
              </div>
            </div>
          )}
          {pointer && (
            <ProductPointer
              x={tip.x}
              y={tip.y}
              age={tip.age}
              size={39}
              color={dark ? "#fff" : "#111322"}
              accent={accent}
              opacity={1 - progress("select")}
            />
          )}
        </div>
      </div>
    </ProductStage>
  );
}
