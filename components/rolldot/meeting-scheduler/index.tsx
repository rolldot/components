"use client";
import {
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type MeetingSchedulerId, meetingSchedulerTimeline } from "./timeline";

export interface MeetingSchedulerProps extends ProductMotionProps {
  /** Name of the meeting. */
  meeting?: string;
  /** Day that gets picked, as YYYY-MM-DD. An invalid date falls back to 2027-06-17. */
  date?: string;
  /** Time that gets picked, as 24-hour HH:MM, one of three slots 30 minutes apart. Invalid gives 10:30. */
  time?: string;
  /** Time zone text next to the length and in the confirmation. Times are not converted. */
  zone?: string;
  /** Label of the booking button. */
  action?: string;
  /** Heading of the confirmation. */
  result?: string;
  /** Draws only the card, without backdrop or fit to the frame, so it can sit inside your own layout. */
  inline?: boolean;
  /** Shows or hides the animated mouse pointer. */
  showPointer?: boolean;
  /** Moves, trims or stretches single parts: "enter", "day", "slot", "book". */
  timing?: Timing<MeetingSchedulerId>;
}
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
function clock(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function MeetingScheduler(props: MeetingSchedulerProps) {
  const {
    meeting = "Design review",
    date = "2027-06-17",
    time = "10:30",
    zone = "London",
    action = "Book meeting",
    result = "You’re booked",
    inline = false,
    showPointer = true,
  } = props;
  const scene = useProductMotion({
    ...props,
    theme: props.theme ?? "light",
    accent: props.accent ?? "#ff6238",
  });
  const { dark, accent, color, frame, edge, muted, panel } = scene;
  const tl = useTimeline(
    meetingSchedulerTimeline,
    props,
    scene.length,
    props.timing,
  );
  const parsed = new Date(`${date}T00:00:00Z`);
  const selected =
    /^[1-9]\d{3}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
      ? parsed
      : new Date("2027-06-17T00:00:00Z");
  const day = selected.getUTCDate(),
    month = selected.getUTCMonth(),
    year = selected.getUTCFullYear();
  const first = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const minutes = /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
    : 630;
  const choice = minutes < 30 ? 0 : minutes >= 1410 ? 2 : 1;
  const slots = [0, 1, 2].map((i) => clock(minutes + 30 * (i - choice)));
  const position = first + day - 1;
  const step = first + count > 35 ? 54 : 64;
  const startY = 199;
  const enter = tl.get("enter"),
    pick = tl.get("day"),
    slot = tl.get("slot"),
    book = tl.get("book");
  const intro = motionEase(enter.progress(frame) * 1.6),
    open = motionEase(pick.progress(frame) * 1.7),
    chosen = motionEase(slot.progress(frame) * 2.5),
    done = motionEase(book.progress(frame) * 1.55);
  // The gutter between the centered time and its checkmark stays clear for all slots.
  const slotTarget = { x: 833, y: 177 + choice * 76 };
  const pointer = samplePointer(
    [
      { frame: enter.start + enter.length * 0.18, x: 124, y: 461 },
      {
        frame: pick.start,
        x: 80 + (position % 7) * 76,
        y: startY + Math.floor(position / 7) * step + 6,
        click: true,
      },
      {
        frame: pick.start + pick.length * 0.23,
        x: 80 + (position % 7) * 76,
        y: startY + Math.floor(position / 7) * step + 6,
      },
      {
        frame: slot.start,
        ...slotTarget,
        click: true,
        bend: -0.1,
      },
      { frame: slot.start + slot.length * 0.22, ...slotTarget },
      { frame: book.start, x: 818, y: 460, click: true, bend: -0.17 },
      { frame: book.end, x: 884, y: 515 },
    ],
    frame,
  );
  const abs = { position: "absolute" as const };
  const center = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  };
  const sheet = dark ? "#1d202a" : "#ffffff",
    rail = dark ? "#11141c" : "#f5f6f9";
  const shadow = "0 14px 28px -12px #11192f44,0 3px 4px #11192f09";
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      zoom={1 + 0.035 * intro - 0.025 * done}
    >
      <div
        style={{
          width: 940,
          height: 540,
          position: "relative",
          fontVariantNumeric: "tabular-nums",
          transform: `perspective(1400px) translateX(${(1 - open) * 175}px) translateY(${(1 - intro) * 24}px) rotateX(${(1 - intro) * 9}deg) scale(${0.95 + intro * 0.05})`,
        }}
      >
        <div
          style={{
            ...panel,
            ...abs,
            right: 0,
            top: 8,
            width: 386,
            height: 524,
            borderRadius: 34,
            background: rail,
            transform: `translateX(${-360 * (1 - open)}px)`,
            overflow: "hidden",
          }}
        >
          <div style={{ ...abs, left: 62, top: -8, width: 300, height: 540 }}>
            <div
              style={{
                ...abs,
                inset: 0,
                opacity: 1 - motionEase(done * 2),
                transform: `translateY(${-60 * done}px)`,
              }}
            >
              <div
                style={{
                  ...abs,
                  top: 39,
                  width: "100%",
                  ...motionClip,
                  fontWeight: 650,
                  fontSize: 32,
                }}
              >
                {meeting}
              </div>
              <div
                style={{
                  ...abs,
                  top: 85,
                  color: muted,
                  fontSize: 21,
                  ...motionClip,
                  width: "100%",
                }}
              >
                30 min · {zone}
              </div>
              {slots.map((label, i) => {
                const active = i === choice && frame >= slot.start;
                const lift = motionEase(pick.progress(frame) * 1.8 - 0.2 * i);
                return (
                  <div
                    key={label}
                    style={{
                      ...abs,
                      ...center,
                      left: 0,
                      top: 140 + i * 76,
                      width: 300,
                      height: 62,
                      borderRadius: 17,
                      background: sheet,
                      border: active
                        ? `2px solid ${accent}`
                        : `1px solid ${edge}`,
                      fontSize: 26,
                      fontWeight: 600,
                      boxShadow: active ? shadow : "0 2px 3px #16193809",
                      opacity: lift,
                      transform: `translateX(${(1 - lift) * 44}px) scale(${active ? 0.95 + 0.05 * motionSpring(slot.progress(frame) * 2) : 1})`,
                    }}
                  >
                    {label}
                    {active && (
                      <div
                        style={{
                          ...abs,
                          ...center,
                          right: 18,
                          borderRadius: 22,
                          width: 26,
                          height: 26,
                          background: accent,
                          color: "#fff",
                        }}
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          aria-hidden="true"
                        >
                          <path
                            d="M2 8l4 4 8-8"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            fill="none"
                          />
                        </svg>
                      </div>
                    )}
                  </div>
                );
              })}
              <div
                style={{
                  ...abs,
                  ...center,
                  top: 418,
                  width: 300,
                  height: 70,
                  borderRadius: 20,
                  background: dark ? "#fff" : "#171920",
                  color: dark ? "#161720" : "#fff",
                  fontSize: 24,
                  fontWeight: 620,
                  boxShadow: shadow,
                  opacity: 0.26 + 0.74 * chosen,
                  transform: `scale(${1 - 0.045 * Math.sin(book.progress(frame) * Math.PI * 2)})`,
                }}
              >
                <span style={{ ...motionClip, maxWidth: 260 }}>{action}</span>
              </div>
            </div>
            <div
              style={{
                ...abs,
                inset: 0,
                ...center,
                flexDirection: "column",
                opacity: motionEase(done * 2 - 1),
                transform: `translateY(${(1 - done) * 70}px)`,
              }}
            >
              <div
                style={{
                  position: "relative",
                  width: 160,
                  height: 158,
                  marginBottom: 47,
                  transform: `rotate(${-7 * motionSpring(book.progress(frame))}deg)`,
                }}
              >
                {[-2, -1, 0].map((n) => (
                  <div
                    key={n}
                    style={{
                      ...abs,
                      inset: 0,
                      borderRadius: 26,
                      background: sheet,
                      border: `1px solid ${edge}`,
                      boxShadow: shadow,
                      transform: `rotate(${-n * 7}deg) translateY(${-n * 5}px)`,
                    }}
                  />
                ))}
                <div
                  style={{
                    ...abs,
                    ...center,
                    top: 0,
                    width: "100%",
                    height: 48,
                    borderRadius: "26px 26px 0 0",
                    fontSize: 23,
                    letterSpacing: ".07em",
                    fontWeight: 700,
                    color: "#fff",
                    background: accent,
                  }}
                >
                  {months[month].slice(0, 3).toUpperCase()}
                </div>
                <div
                  style={{
                    ...abs,
                    ...center,
                    top: 48,
                    width: "100%",
                    height: 110,
                    fontSize: 75,
                    fontWeight: 680,
                  }}
                >
                  {day}
                </div>
                <svg
                  width="72"
                  height="72"
                  viewBox="0 0 72 72"
                  style={{
                    ...abs,
                    right: -23,
                    bottom: -17,
                    transform: `rotate(7deg) scale(${motionSpring((book.progress(frame) - 0.35) * 1.6)})`,
                  }}
                  aria-hidden="true"
                >
                  <circle
                    cx="36"
                    cy="36"
                    r="33"
                    fill="#159e78"
                    stroke={rail}
                    strokeWidth="5"
                  />
                  <path
                    d="M21 36l10 10 20-21"
                    fill="none"
                    stroke="white"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength="1"
                    strokeDasharray="1"
                    strokeDashoffset={
                      1 - motionEase((book.progress(frame) - 0.53) * 2.4)
                    }
                  />
                </svg>
              </div>
              <div
                style={{
                  ...motionClip,
                  maxWidth: 300,
                  fontWeight: 660,
                  fontSize: 35,
                }}
              >
                {result}
              </div>
              <div
                style={{
                  ...motionClip,
                  maxWidth: 300,
                  fontSize: 23,
                  marginTop: 16,
                }}
              >
                {meeting}
              </div>
              <div
                style={{
                  ...motionClip,
                  maxWidth: 300,
                  fontSize: 21,
                  color: muted,
                  marginTop: 8,
                }}
              >
                {weekdays[position % 7]} · {clock(minutes)} · {zone}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            ...abs,
            ...panel,
            left: 0,
            top: 0,
            width: 590,
            height: 540,
            background: sheet,
            borderRadius: 35,
            boxShadow: dark
              ? panel.boxShadow
              : "0 28px 68px -18px #4120142b,0 6px 12px #3519150d",
          }}
        >
          <div
            style={{ ...abs, left: 40, top: 36, fontWeight: 680, fontSize: 42 }}
          >
            {months[month]}{" "}
            <span style={{ color: muted, fontWeight: 470 }}>{year}</span>
          </div>
          {[-1, 1].map((n) => (
            <div
              key={n}
              style={{
                ...abs,
                ...center,
                top: 37,
                right: n === 1 ? 38 : 94,
                width: 46,
                height: 46,
                border: `1px solid ${edge}`,
                borderRadius: 50,
              }}
            >
              <svg
                viewBox="0 0 24 24"
                width="22"
                height="22"
                style={{ transform: `scaleX(${n})` }}
                aria-hidden="true"
              >
                <path
                  d="M9 5l7 7-7 7"
                  fill="none"
                  stroke={color}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          ))}
          {weekdays.map((label, i) => (
            <div
              key={label}
              style={{
                ...abs,
                top: 118,
                left: 29 + i * 76,
                width: 76,
                textAlign: "center",
                color: muted,
                fontSize: 20,
                fontWeight: 550,
              }}
            >
              {label}
            </div>
          ))}
          {Array.from({ length: count }, (_, i) => {
            const index = first + i,
              active = day === i + 1,
              weekend = index % 7 >= 5;
            const revealed = motionEase(
              enter.progress(frame) * 2.8 - index * 0.035,
            );
            const focus = active ? motionSpring(pick.progress(frame) * 2.8) : 0;
            return (
              <div
                key={index}
                style={{
                  ...abs,
                  ...center,
                  left: 41 + (index % 7) * 76,
                  top: startY + Math.floor(index / 7) * step - 26,
                  background: weekend && !active ? "transparent" : rail,
                  borderRadius: 17,
                  width: 52,
                  height: 52,
                  opacity: 0.22 + 0.78 * revealed,
                  transform: `translateY(${(1 - revealed) * 10}px)`,
                  fontSize: 26,
                  fontWeight: active && open ? 680 : 530,
                  color:
                    active && focus
                      ? "#fff"
                      : weekend && !active
                        ? muted
                        : color,
                }}
              >
                <div
                  style={{
                    ...abs,
                    inset: 0,
                    borderRadius: 17,
                    background: active
                      ? accent
                      : weekend
                        ? "transparent"
                        : rail,
                    boxShadow: active ? shadow : "none",
                    transform: `scale(${active ? focus : 1})`,
                  }}
                />
                <span style={{ position: "relative" }}>{i + 1}</span>
              </div>
            );
          })}
        </div>
        {showPointer && (
          <ProductPointer
            {...pointer}
            size={40}
            color={dark ? "#fff" : "#111322"}
            accent={accent}
            opacity={intro * (1 - done)}
          />
        )}
      </div>
    </ProductStage>
  );
}
