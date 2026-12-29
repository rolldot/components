"use client";
import {
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type SignInId, signInTimeline } from "./timeline";

export interface SignInProps extends ProductMotionProps {
  /** Product name at the top left of the card. */
  brand?: string;
  /** Account shown in the pill at the bottom. */
  account?: string;
  /** Caption before the fingerprint scan. */
  prompt?: string;
  /** Caption while the fingerprint is scanned. */
  scanning?: string;
  /** Caption after the sign-in succeeded. */
  result?: string;
  /** Color of the success state: the check circle, rings and glow. It is not a text. */
  verified?: string;
  /** Draws only the card, without backdrop or fit to the frame, so it can sit inside your own layout. */
  inline?: boolean;
  /** Moves, trims or stretches single parts: "prompt", "scan", "verify". */
  timing?: Timing<SignInId>;
}

// Open ridges leave a narrow valley on the lower right.
const ridges = [
  "M55 28 Q96 2 139 24",
  "M29 73 C39 34 85 12 128 30 Q159 42 167 74",
  "M27 104 C29 94 28 90 29 85 M38 72 C58 19 141 21 156 72 Q161 90 154 112",
  "M28 131 Q39 110 38 85 M47 76 C60 32 128 30 145 72 Q158 101 136 148",
  "M32 145 Q48 122 47 88 M56 82 C64 48 117 38 134 72 M138 84 Q143 119 121 157",
  "M40 151 C70 110 41 73 87 65 Q125 59 128 95 Q129 135 100 170",
  "M47 158 Q59 142 62 124 M64 111 C62 92 69 75 91 74 Q117 73 118 98 Q117 134 86 173",
  "M57 163 C84 126 62 82 92 84 Q109 84 108 105 M106 116 Q100 148 74 171",
  "M65 169 Q89 142 84 104 Q84 92 92 94 C105 95 92 143 84 145",
  "M92 105 L92 119",
  "M165 87 Q167 120 148 148 M129 155 L124 164",
];

export function SignIn(props: SignInProps) {
  const {
    brand = "Orbit",
    account = "alex@example.com",
    prompt = "Sign in with a passkey",
    scanning = "Verifying identity",
    result = "You're signed in",
    verified = "#58e5bd",
    inline = false,
  } = props;
  const scene = useProductMotion({
    ...props,
    accent: props.accent ?? "#a6a0ff",
  });
  const { dark, muted, edge, frame, accent, panel } = scene;
  const tl = useTimeline(signInTimeline, props, scene.length, props.timing);
  const enter = motionEase(tl.get("prompt").progress(frame) * 1.75);
  const scan = tl.get("scan").progress(frame);
  const verify = tl.get("verify").progress(frame);
  const hold = tl.get("hold").progress(frame);
  const scanningIn = motionEase(scan * 4),
    done = motionEase(verify * 1.65);
  const travel = (1 - Math.cos(scan * Math.PI)) / 2;
  const beam = Math.min(1, scan * 7, (1 - scan) * 7);
  const seal = motionSpring(verify * 1.32);
  const tone = done > 0.5 ? verified : accent;
  const center = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  };
  const scanY = 8 + 185 * travel;
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      zoom={1 + 0.035 * scanningIn - 0.035 * done}
    >
      <div
        style={{
          ...panel,
          width: 660,
          height: 540,
          borderRadius: 44,
          position: "relative",
          overflow: "hidden",
          background: dark
            ? "linear-gradient(158deg,#262735,#11121d 60%,#191a28)"
            : "linear-gradient(150deg,#fff,#f8f8ff 72%,#eeeff8)",
          transform: `perspective(1300px) translateY(${26 * (1 - enter)}px) rotateX(${7 * (1 - enter)}deg) scale(${0.945 + 0.055 * enter})`,
        }}
      >
        {[accent, verified].map((c, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse at 50% 36%, ${c}, transparent 56%)`,
              opacity: (i ? done : 1 - done) * (dark ? 0.19 : 0.22),
            }}
          />
        ))}
        <div
          style={{
            position: "absolute",
            top: 30,
            left: 36,
            right: 36,
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 26,
            fontWeight: 700,
          }}
        >
          <svg
            width="34"
            height="34"
            viewBox="0 0 36 36"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            aria-hidden="true"
          >
            <path
              d="M30.67 15.07A13 13 0 1 1 20.93 5.33"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle
              cx="27.19"
              cy="8.81"
              r="3.3"
              fill="currentColor"
              stroke="none"
            />
          </svg>
          <div style={{ ...motionClip, maxWidth: 395 }}>{brand}</div>
          <div
            style={{
              ...center,
              marginLeft: "auto",
              gap: 7,
              color: muted,
              fontSize: 19,
              letterSpacing: "-.02em",
            }}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="7" cy="12" r="5" />
              <path d="M12 12H22M18 12V16M21 12V15" />
            </svg>
            Passkey
          </div>
        </div>
        <div
          style={{
            ...center,
            position: "absolute",
            top: 77,
            left: 196,
            width: 268,
            height: 268,
            borderRadius: "50%",
            boxShadow: dark
              ? "0 16px 30px #04051180,inset 0 2px 3px #ffffff42"
              : "0 12px 24px #19145a24,inset 0 2px 3px #fff",
            background: dark
              ? "linear-gradient(145deg,#404052,#202132 63%,#393952)"
              : "linear-gradient(140deg,#fff,#ececf7)",
            transform: `scale(${0.93 + 0.07 * enter + 0.04 * Math.sin(Math.PI * verify)})`,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 21,
              borderRadius: "50%",
              background: dark ? "#121324" : "#f5f6ff",
              boxShadow: "inset 0 4px 12px #0e0e262b,0 1px 2px #ffffff38",
            }}
          />
          <svg
            width="268"
            height="268"
            viewBox="0 0 268 268"
            aria-hidden="true"
            style={{ position: "absolute", inset: 0 }}
          >
            {Array.from({ length: 80 }, (_, i) => (
              <path
                key={i}
                d={i % 5 ? "M134 10v4" : "M134 8v8"}
                transform={`rotate(${i * 4.5} 134 134)`}
                stroke={i < scan * 80 ? tone : muted}
                strokeWidth={2.2}
                strokeLinecap="round"
                opacity={i < scan * 80 ? 1 : 0.45}
              />
            ))}
          </svg>
          <div
            style={{
              position: "relative",
              width: 200,
              height: 200,
              opacity: 1 - 0.92 * done,
              transform: `scale(${1 - 0.14 * done})`,
            }}
          >
            {[false, true].map((active) => (
              <svg
                key={String(active)}
                aria-hidden="true"
                viewBox="0 0 200 200"
                width="200"
                height="200"
                style={{
                  position: "absolute",
                  inset: 0,
                  clipPath: active ? `inset(0 0 ${200 - scanY}px)` : undefined,
                  filter: active ? `drop-shadow(0 0 5px ${accent})` : undefined,
                }}
                fill="none"
                stroke={active ? accent : dark ? "#77769a" : "#8284a0"}
                strokeLinecap="round"
                strokeWidth="5.6"
              >
                {ridges.map((d) => (
                  <path key={d} d={d} />
                ))}
              </svg>
            ))}
            <div
              style={{
                position: "absolute",
                left: 0,
                width: 200,
                top: scanY,
                height: 3,
                borderRadius: 3,
                opacity: beam,
                background: "#fff",
                boxShadow: `0 0 5px 1px ${accent},0 0 16px 3px ${accent},0 -10px 24px ${accent}`,
              }}
            />
          </div>
          <div
            style={{
              ...center,
              position: "absolute",
              width: 159,
              height: 159,
              borderRadius: "50%",
              background: verified,
              boxShadow:
                "inset 0 3px 4px #ffffffa6,inset 0 -7px 15px #082a3440,0 12px 26px #00172144",
              transform: `scale(${seal})`,
              opacity: done,
            }}
          >
            <svg
              width="99"
              height="99"
              viewBox="0 0 100 100"
              aria-hidden="true"
            >
              <path
                d="M19 50 42 73 83 29"
                fill="none"
                stroke="#09262a"
                strokeWidth="10"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength="1"
                strokeDasharray="1"
                strokeDashoffset={1 - motionEase((verify - 0.24) * 1.65)}
              />
            </svg>
          </div>
          <div
            style={{
              position: "absolute",
              inset: 12,
              borderRadius: "50%",
              border: `2px solid ${verified}`,
              opacity: Math.sin(Math.PI * verify) * 0.6,
              transform: `scale(${0.78 + 0.58 * verify + 0.1 * hold})`,
            }}
          />
        </div>
        {[prompt, scanning, result].map((text, i) => (
          <div
            key={i}
            style={{
              ...motionClip,
              position: "absolute",
              left: 25,
              right: 25,
              textAlign: "center",
              top: 371,
              fontSize: Math.min(
                47,
                Math.max(30, 1030 / Math.max(1, text.length)),
              ),
              fontWeight: 650,
              letterSpacing: "-.05em",
              opacity: motionEase(1 - 2 * Math.abs(i - scanningIn - done)),
              transform: `translateY(${(i - scanningIn - done) * 38}px)`,
            }}
          >
            {text}
          </div>
        ))}
        <div
          style={{
            ...center,
            position: "absolute",
            bottom: 40,
            left: 30,
            right: 30,
          }}
        >
          <div
            style={{
              ...center,
              borderRadius: 40,
              border: `1px solid ${edge}`,
              background: dark ? "#ffffff06" : "#fff",
              padding: "8px 18px 8px 10px",
              gap: 10,
              color: muted,
              fontSize: 23,
              letterSpacing: "-.018em",
            }}
          >
            <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
              <circle cx="15" cy="15" r="15" fill={tone} />
              <circle cx="15" cy="11" r="4" fill="#192038" />
              <path d="M7.5 22a7.5 5.2 0 0 1 15 0Z" fill="#192038" />
            </svg>
            <span style={{ ...motionClip, maxWidth: 480 }}>{account}</span>
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
