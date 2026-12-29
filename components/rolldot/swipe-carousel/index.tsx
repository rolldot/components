"use client";
import type { CSSProperties, ReactNode } from "react";
import { Img } from "remotion";
import { Phone } from "@/components/rolldot/smartphone-mockup";
import { SwipeTouch, Touch } from "@/components/rolldot/touch-gesture";
import { Alps } from "@/lib/rolldot/alpine-art";
import {
  abs,
  Brand,
  backdrop,
  center,
  depth,
  fill,
  fit,
  grey,
  Icon,
  ink,
  type MobileProps,
  MobileStage,
  row,
  type Shot,
  smooth,
  type Trip,
  title,
  useMobileFrame,
} from "@/lib/rolldot/mobile-scene";
import { type SwipeCarouselId, swipeCarouselTimeline } from "./timeline";

export interface SwipeCarouselCard {
  title: string;
  detail: string;
  imageSrc?: string;
}
export interface SwipeCarouselProps extends MobileProps<SwipeCarouselId> {
  /** App name at the top of the phone screen. */
  brand?: string;
  /** Your own logo next to the app name. Pass null to show the name alone. */
  brandMark?: ReactNode;
  /** Large line above the cards on the phone screen. */
  heading?: string;
  /** Title of the card shown first. Ignored when cards is set. */
  firstTitle?: string;
  /** Small line on the card shown first. Ignored when cards is set. */
  firstDetail?: string;
  /** Title of the card that is swiped into view. Ignored when cards is set. */
  nextTitle?: string;
  /** Small line on the card that is swiped into view. Ignored when cards is set. */
  nextDetail?: string;
  /** Initial card, destination card, then optional left and right backdrop cards. */
  cards?: readonly [
    SwipeCarouselCard,
    SwipeCarouselCard,
    SwipeCarouselCard?,
    SwipeCarouselCard?,
  ];
  /** Four labels of the bottom tab bar, from left to right. The icons stay the same. */
  tabs?: readonly [string, string, string, string];
  /** Shows the finger marks for the swipe and the tap. */
  showTouch?: boolean;
  /** Shows the tilted cards left and right of the phone. */
  showSides?: boolean;
  /** Ends the shot by zooming into the phone while the side cards leave. */
  exit?: boolean;
}
type CarouselOptions = SwipeCarouselProps & { brand: string; accent: string };
type CarouselView = {
  p: Pick<Trip, "brand" | "accent" | "reply">;
  f: number;
  options?: CarouselOptions;
};

// Shortens a line that is too long. Accents on capitals and letters like g
// reach past the line, so the cut keeps a margin.
const clipText: CSSProperties = {
  whiteSpace: "nowrap",
  overflow: "hidden",
  overflowX: "clip",
  overflowY: "clip",
  overflowClipMargin: ".12em",
  textOverflow: "ellipsis",
};

function LandscapeCard({
  p,
  f,
  card,
  warm = false,
  side,
  press = 0,
}: {
  p: Pick<Trip, "accent">;
  f: number;
  card: SwipeCarouselCard;
  warm?: boolean;
  side?: "coast" | "dusk";
  press?: number;
}) {
  return (
    <div
      style={{
        width: 380,
        height: 482,
        position: "relative",
        overflow: "hidden",
        borderRadius: 33,
        background: "#f4d293",
        boxShadow: depth,
        color: "white",
      }}
    >
      {card.imageSrc ? (
        <Img
          src={card.imageSrc}
          style={{ ...fill, width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <Alps
          warm={warm}
          f={f}
          night={side === "dusk"}
          coast={side === "coast"}
        />
      )}
      <div
        style={{
          ...fill,
          background:
            "linear-gradient(transparent 46%,#08163733 60%,#0b1429eb)",
        }}
      />
      <div
        style={{
          ...abs(301, 21, 54, 54),
          ...center,
          borderRadius: 50,
          background: "#12223636",
          border: "1px solid #fff7",
        }}
      >
        <Icon kind="heart" />
      </div>
      <div
        style={{
          ...abs(26, 336, 330),
          ...title,
          fontSize: fit(card.title, 69, 323),
          ...clipText,
        }}
      >
        {card.title}
      </div>
      <div
        style={{ ...abs(29, 423, 324), ...row, fontSize: 20, fontWeight: 520 }}
      >
        <span
          style={{
            fontSize: fit(card.detail, 20, 272),
            ...clipText,
            maxWidth: 272,
          }}
        >
          {card.detail}
        </span>
        <div
          style={{
            ...center,
            width: 39,
            height: 39,
            background: warm ? p.accent : "#ffffff35",
            borderRadius: 40,
            transform: press ? `scale(${1 - 0.18 * press})` : undefined,
          }}
        >
          <Icon kind="arrow" size={23} />
        </div>
      </div>
    </div>
  );
}
function Home({
  p,
  f,
  swipe = false,
  options,
}: CarouselView & { swipe?: boolean }) {
  const {
    firstTitle = "Lucerne",
    firstDetail = "Direct · 1h 52m",
    nextTitle = p.reply,
    nextDetail = "Direct · 3h 17m",
    heading = "Where to?",
    cards,
    tabs = ["Explore", "My trips", "Saved", "Profile"],
    showTouch = true,
  } = options ?? {};
  const first = cards?.[0] ?? { title: firstTitle, detail: firstDetail };
  const second = cards?.[1] ?? { title: nextTitle, detail: nextDetail };
  const press = options && swipe ? smooth(f, 87, 6) - smooth(f, 93, 9) : 0;

  const shift = swipe ? smooth(f, 29, 39) : 0;
  return (
    <div style={{ ...fill, background: "#fafbfe" }}>
      <div style={{ ...abs(27, 85, 396), ...row }}>
        {options?.brandMark === undefined ? (
          <Brand p={p} size={31} />
        ) : (
          <div
            style={{
              ...center,
              ...title,
              gap: 6,
              fontSize: fit(p.brand, 31, 264),
            }}
          >
            {options.brandMark}
            {p.brand}
          </div>
        )}
        <Icon kind="bell" />
      </div>
      <div
        style={{
          ...abs(27, 162, 400),
          fontSize: fit(heading, 47, 396),
          ...title,
        }}
      >
        {heading}
      </div>
      <div
        style={{
          ...abs(32, 236, 800),
          display: "flex",
          gap: 18,
          transform: `translateX(${-398 * shift}px)`,
        }}
      >
        <LandscapeCard p={p} f={f} card={first} />
        <LandscapeCard p={p} f={f} card={second} warm press={press} />
      </div>
      <div style={{ ...abs(176, 750, 98), ...center, gap: 7 }}>
        {(options ? [0, 1] : [0, 1, 2]).map((n) => (
          <div
            key={n}
            style={{
              borderRadius: 8,
              width: 7 + (n === 0 ? 1 - shift : n === 1 ? shift : 0) * 20,
              height: 7,
              background: n === Math.round(shift) ? ink : "#ced2da",
            }}
          />
        ))}
      </div>
      <div
        style={{
          ...abs(28, 785, 394, 100),
          ...row,
          padding: "0 21px",
          borderTop: "1px solid #e3e6ee",
        }}
      >
        {(["explore", "ticket", "heart", "user"] as const).map((kind, i) => (
          <div
            key={kind}
            style={{
              display: "grid",
              justifyItems: "center",
              gap: 6,
              fontSize: fit(tabs[i], 14, 78),
              fontWeight: 620,
              color: i === 0 ? p.accent : grey,
            }}
          >
            <Icon kind={kind} />
            {tabs[i]}
          </div>
        ))}
      </div>
      {swipe && showTouch && (
        <>
          <Touch f={f - 93} x={362} y={678} />
          <SwipeTouch f={f} />
        </>
      )}
    </div>
  );
}
function Explore({ p, f }: Shot) {
  return <CarouselShot p={p} f={f} />;
}

export function SwipeCarousel(props: SwipeCarouselProps) {
  const { f } = useMobileFrame(props, swipeCarouselTimeline);
  const options = {
    ...props,
    brand: props.brand ?? "Ostway",
    accent: props.accent ?? "#ff572c",
  };
  const p = {
    brand: options.brand,
    accent: options.accent,
    reply: props.nextTitle ?? "Milan",
  };
  return (
    <MobileStage
      scale={props.scale}
      fontFamily={props.fontFamily}
      background={props.background ?? "#edf3f9"}
    >
      <CarouselShot p={p} f={f} options={options} />
    </MobileStage>
  );
}

function CarouselShot({ p, f, options }: CarouselView) {
  const sideCards = options?.cards
    ? options.cards.slice(2)
    : [
        { title: "Bern", detail: "Direct · 1h 52m" },
        { title: "Lugano", detail: "Direct · 1h 52m" },
      ];

  const t = smooth(f, 0, 27),
    z = !options || options.exit ? smooth(f, 93, 27) : 0,
    flick = smooth(f, 29, 39);
  return (
    <>
      <div
        style={{
          ...backdrop,
          background:
            options?.background ??
            "linear-gradient(140deg,#f9fcff,#e6f4ff 53%,#b5daec)",
        }}
      />
      <div
        style={{
          ...backdrop,
          opacity: options?.background ? 0 : flick,
          background: "radial-gradient(ellipse at 52% 43%,#fff1d2,#ec8a65)",
        }}
      />
      {options?.showSides !== false &&
        sideCards.map(
          (card, i) =>
            card && (
              <div
                key={i}
                style={{
                  ...abs(960 + (i ? 710 : -686) - 190, 290),
                  transform: `translateX(${(i ? 1 : -1) * 380 * (1 - t + z) - (i ? 63 : 25) * flick}px) rotate(${(i ? 1 : -1) * 9}deg) scale(1.33)`,
                  opacity: t * (1 - z) * 0.85,
                }}
              >
                <LandscapeCard
                  p={p}
                  card={card}
                  side={i === 1 ? "coast" : "dusk"}
                  f={f}
                />
              </div>
            ),
        )}
      <Phone
        x={options ? 960 : 1380 - 420 * t}
        y={530 + 15 * t - 395 * z}
        z={0.91 + 0.68 * t + (0.085 * f) / 120 + 2.6 * z}
        ry={-16 + 18 * t - 7 * flick}
        rz={6 - 10 * t + 6 * flick}
        rx={4 * t}
        glare={130 - 150 * t}
      >
        <Home p={p} f={f} swipe options={options} />
      </Phone>
    </>
  );
}

export { Home, Explore };
