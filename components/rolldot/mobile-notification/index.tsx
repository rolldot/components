"use client";
import type { ReactNode } from "react";
import { Phone } from "@/components/rolldot/smartphone-mockup";
import { Alps } from "@/lib/rolldot/alpine-art";
import {
  abs,
  backdrop,
  Caption,
  center,
  depth,
  ease,
  fill,
  fit,
  grey,
  Icon,
  ink,
  Mark,
  type MobileProps,
  MobileStage,
  route,
  row,
  type Shot,
  smooth,
  title,
  useMobileFrame,
} from "@/lib/rolldot/mobile-scene";
import {
  type MobileNotificationId,
  mobileNotificationTimeline,
} from "./timeline";

export interface MobileNotificationProps
  extends MobileProps<MobileNotificationId> {
  /** First line of the large text beside the phone. Not shown when inline. */
  headline?: string;
  /** Second, colored line of the large text beside the phone. Not shown when inline. */
  feature?: string;
  /** Date on the lock screen. Not shown when inline. */
  date?: string;
  /** Time in the large lock screen clock and the status bar. Not shown when inline. */
  time?: string;
  /** Title of the notification. */
  heading?: string;
  /** Text line under the notification title. */
  message?: string;
  /** Small gray age label next to the notification title. */
  timestamp?: string;
  /** Word in front of the old and new value in the opened notification. */
  label?: string;
  /** Old value, shown gray and struck through. */
  before?: string;
  /** New value, shown in a box in the accent color. */
  after?: string;
  /** Symbol in the colored square of the notification. Ignored when icon is given. */
  glyph?: "mark" | "bell" | "clock" | "ticket" | "check";
  /** Your own element in place of the symbol in the colored square. */
  icon?: ReactNode;
  /** Your own element in place of the lock screen picture. Not shown when inline. */
  wallpaper?: ReactNode;
  /** Draws only the 422 x 236 pixel notification card, without phone, text or background. */
  inline?: boolean;
  /** At the end the phone flies up toward the camera. When inline, the card slides up and fades. */
  exit?: boolean;
}

export function MobileNotification(props: MobileNotificationProps) {
  const { f } = useMobileFrame(props, mobileNotificationTimeline);
  if (props.inline)
    return (
      <div
        style={{
          position: "relative",
          width: 422,
          height: 236,
          color: ink,
          lineHeight: 1.12,
          fontFamily: props.fontFamily,
          transform: `scale(${props.scale ?? 1})`,
          transformOrigin: "top left",
        }}
      >
        <NotificationPanel f={f} options={props} />
      </div>
    );
  return (
    <MobileStage fontFamily={props.fontFamily} scale={props.scale}>
      <NotificationScene f={f} options={props} />
    </MobileStage>
  );
}

function Alert({ p, f }: Shot) {
  return (
    <NotificationScene
      f={f}
      options={{
        accent: p.accent,
        message: `${route.train} to ${p.reply} · ${route.time}`,
        exit: true,
      }}
    />
  );
}

function NotificationScene({
  f,
  options,
}: {
  f: number;
  options: MobileNotificationProps;
}) {
  const {
    headline = "Plans change.",
    feature = "Stay ahead.",
    date = "Friday, 16 May",
    time = "09:21",
    wallpaper,
    background,
  } = options;
  const entry = ease(f, -5, 31),
    zoom = smooth(f, 45, 36),
    out = options.exit ? smooth(f, 101, 19) : 0;
  return (
    <>
      <div
        style={{
          ...backdrop,
          background:
            background ?? "linear-gradient(115deg,#161636,#5f486a 54%,#ed9573)",
        }}
      />
      <div style={{ opacity: (1 - smooth(f, 40, 22)) * entry }}>
        <Caption
          white
          width={890}
          left={125}
          top={367}
          f={f}
          size={Math.min(fit(headline, 126, 890), fit(feature, 126, 890))}
        >
          {headline}
          <br />
          <span style={{ color: "#ffd6b1" }}>{feature}</span>
        </Caption>
      </div>
      <Phone
        x={1360 - 400 * zoom}
        y={541 + 736 * (1 - entry) + 147 * zoom - 500 * out}
        z={0.93 + zoom * 0.79 + 0.65 * out}
        rz={7 - 8 * zoom}
        ry={-16 + 22 * zoom}
        white
        time={time}
        glare={155 - 150 * entry}
      >
        {wallpaper ?? <Alps f={f} night />}
        <div
          style={{
            ...fill,
            background:
              "linear-gradient(#19153077,#24152f64 31%,transparent 55%,#150e27aa)",
            opacity: 0.84,
          }}
        />
        <div
          style={{
            ...abs(0, 104, 450),
            textAlign: "center",
            color: "white",
            fontSize: fit(date, 24, 396),
            fontWeight: 550,
          }}
        >
          {date}
          <div
            style={{
              ...title,
              fontWeight: 610,
              fontSize: fit(time, 130, 423),
              letterSpacing: "-.045em",
            }}
          >
            {time}
          </div>
        </div>
        <NotificationPanel f={f} options={options} />
        <div
          style={{
            ...abs(0, 824, 450),
            ...center,
            color: "white",
            gap: 9,
            fontSize: 17,
            fontWeight: 550,
          }}
        >
          <Icon kind="lock" size={18} />
          Swipe up to open
        </div>
      </Phone>
    </>
  );
}

function NotificationPanel({
  f,
  options,
}: {
  f: number;
  options: MobileNotificationProps;
}) {
  const {
    heading = "Platform change",
    message = `${route.train} to Milan · ${route.time}`,
    timestamp = "now",
    label = "Platform",
    before = route.old,
    after = route.platform,
    accent = "#ff572c",
    inline,
    glyph = "mark",
    icon,
  } = options;
  const pop = ease(f, 26, 22),
    zoom = inline ? 0 : smooth(f, 45, 36),
    open = ease(f, 49, 32);
  return (
    <div
      style={{
        ...abs(
          inline ? 0 : 14,
          (inline ? 0 : 330) -
            97 * (1 - pop) -
            (inline && options.exit ? 145 * smooth(f, 101, 19) : 0),
          422,
          122 + 114 * open,
        ),
        opacity: pop * (inline && options.exit ? 1 - smooth(f, 101, 19) : 1),
        borderRadius: 34,
        boxShadow: depth,
        background: "linear-gradient(130deg,#ffffffef,#fff5eff7)",
        border: "1px solid #fff9",
        padding: 20,
        transform: `scale(${0.85 + 0.15 * pop + 0.05 * zoom})`,
      }}
    >
      <div style={row}>
        <div
          style={{
            ...center,
            width: 54,
            height: 54,
            borderRadius: 16,
            background: accent,
          }}
        >
          {icon ??
            (glyph === "mark" ? (
              <Mark size={34} color="white" />
            ) : (
              <Icon kind={glyph} size={32} color="white" />
            ))}
        </div>
        <div style={{ width: 310, fontSize: 18, letterSpacing: "-.018em" }}>
          <div
            style={{ ...row, fontSize: fit(heading, 21, 228), fontWeight: 660 }}
          >
            {heading}{" "}
            <span
              style={{
                fontWeight: 500,
                fontSize: fit(timestamp, 16, 70),
                color: grey,
              }}
            >
              {timestamp}
            </span>
          </div>
          <div
            style={{
              fontSize: fit(message, 18, 300),
              marginTop: 6,
              color: "#4b4d57",
            }}
          >
            {message}
          </div>
        </div>
      </div>
      <div
        style={{
          ...abs(22, 99, 376),
          ...row,
          borderTop: "1px solid #25283421",
          paddingTop: 20,
          opacity: open,
          color: ink,
        }}
      >
        <div style={{ ...title, fontSize: fit(label, 33, 145) }}>{label}</div>
        <div
          style={{
            ...title,
            fontSize: fit(before, 57, 64),
            color: "#8b8b99",
            textDecoration: "line-through",
          }}
        >
          {before}
        </div>
        <Icon kind="arrow" size={33} />
        <div
          style={{
            ...center,
            ...title,
            width: 94,
            height: 88,
            background: accent,
            color: "white",
            fontSize: fit(after, 59, 87),
            borderRadius: 24,
            transform: `scale(${0.7 + 0.3 * open})`,
          }}
        >
          {after}
        </div>
      </div>
    </div>
  );
}
export { Alert };
