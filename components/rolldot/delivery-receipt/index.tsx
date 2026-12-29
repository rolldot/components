"use client";
import {
  FoldAvatar,
  FoldCheck,
  type FoldSceneProps,
  FoldStage,
  foldClip,
  foldEase,
  foldPop,
  useFoldScene,
} from "@/lib/rolldot/fold-scene";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type DeliveryReceiptId,
  deliveryReceiptDefaults,
  deliveryReceiptTimeline,
} from "./timeline";

export interface DeliveryReceiptProps extends FoldSceneProps {
  /** Headline that replaces the counter after the last check mark. `{count}` becomes the number of recipients. */
  title?: string;
  /** Line of text below the counter and headline. */
  message?: string;
  /** Names, one avatar with initials each, checked off in turn, up to six. An empty list shows one example name. */
  recipients?: string[];
  /** Moves, trims or stretches single parts: "receipt", "sent:0", "sent:1" and so on. */
  timing?: Timing<DeliveryReceiptId>;
}

export function DeliveryReceipt(props: DeliveryReceiptProps) {
  const scene = useFoldScene(props);
  const { frame, length, glide } = scene;
  const tl = useTimeline(deliveryReceiptTimeline, props, length, props.timing);
  const recipients = props.recipients?.length
    ? props.recipients.slice(0, 6)
    : deliveryReceiptDefaults.slice(0, props.recipients ? 1 : undefined);
  const n = recipients.length;
  const title = (
    n === 1 &&
    (props.title === undefined || props.title === "{count} customers notified")
      ? "Customer notified"
      : (props.title ?? "{count} customers notified")
  ).replace(/\{count\}/g, String(n));
  const { message = "Checkout works in Safari again." } = props;
  const p = tl.get("receipt").progress(frame);
  const size = n > 4 ? 48 : 62;
  const checks = recipients.map((_, i) => tl.get(`sent:${i}`).progress(frame));
  const delivered = checks.filter((check) => check >= 0.3).length;
  // The final confirmation follows the last check, including retimed ones.
  const done = foldEase(Math.max(0, (Math.min(...checks) - 0.4) / 0.6));
  return (
    <FoldStage scene={scene}>
      <div
        style={{
          ...scene.panel,
          width: 920,
          padding: "38px 35px",
          display: "flex",
          alignItems: "center",
          gap: 25,
          opacity: Math.min(1, p * 4),
          transform: `perspective(2200px) translateY(${(1 - foldPop(p)) * 125}px) rotateY(-8deg) rotateZ(-3deg) scale(${0.85 + 0.15 * foldPop(p) + 0.035 * foldEase(Math.min(1, frame / 108))})${glide(frame < 108)}`,
        }}
      >
        <div
          style={{
            width: 80,
            height: 80,
            borderRadius: "50%",
            background: `linear-gradient(140deg,#ffffff33,transparent),${scene.accent}`,
            boxShadow: "inset 0 2px 3px #fff5,0 6px 15px #0002",
            display: "grid",
            placeItems: "center",
          }}
        >
          <svg
            width="44"
            height="44"
            viewBox="0 0 40 40"
            fill="none"
            stroke="white"
            strokeWidth="2.4"
            strokeLinejoin="round"
            style={{
              transform: `translate(${-32 * (1 - foldPop(p))}px,${24 * (1 - foldPop(p))}px)`,
            }}
          >
            <path d="M4 17L35 5L24 36L17 23ZM17 23L35 5" />
          </svg>
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              display: "grid",
              overflow: "hidden",
              fontSize: Math.min(36, 930 / Math.max(1, title.length)),
              fontWeight: 600,
              letterSpacing: "-.045em",
            }}
          >
            <div
              style={{
                gridArea: "1 / 1",
                display: "flex",
                alignItems: "center",
                gap: 18,
                fontVariantNumeric: "tabular-nums",
                opacity: 1 - done,
                transform: `translateY(${-done * 100}%)`,
              }}
            >
              <span>
                {delivered} / {n}
              </span>
              <div style={{ display: "flex", gap: 5 }}>
                {checks.map((check, i) => (
                  <div
                    key={i}
                    style={{
                      width: 32,
                      height: 7,
                      borderRadius: 4,
                      background: scene.line,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        background: scene.accent,
                        transformOrigin: "left",
                        transform: `scaleX(${foldEase(check)})`,
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div
              style={{
                ...foldClip,
                gridArea: "1 / 1",
                opacity: done,
                transform: `translateY(${(1 - done) * 100}%)`,
              }}
            >
              {title}
            </div>
          </div>
          <div
            style={{
              ...foldClip,
              marginTop: 8,
              fontSize: 23,
              color: scene.muted,
              letterSpacing: "-.026em",
            }}
          >
            {message}
          </div>
        </div>
        <div style={{ display: "flex", gap: 9 }}>
          {recipients.map((name, i) => {
            const check = checks[i];
            return (
              <div
                key={i}
                style={{
                  position: "relative",
                  transform: `translateY(${-8 * Math.sin(check * Math.PI)}px)`,
                }}
              >
                <FoldAvatar name={name} index={i} size={size} />
                <div
                  style={{
                    position: "absolute",
                    bottom: -5,
                    right: -4,
                    background: "#70edb0",
                    color: "#12492f",
                    borderRadius: "50%",
                    border: `3px solid ${scene.dark ? "#212227" : "white"}`,
                    width: 24,
                    height: 24,
                    display: "grid",
                    placeItems: "center",
                    transform: `scale(${foldPop(check)})`,
                  }}
                >
                  <FoldCheck />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </FoldStage>
  );
}
