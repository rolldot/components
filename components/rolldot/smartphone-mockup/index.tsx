"use client";
import type { ReactNode } from "react";
import { Img } from "remotion";
import { Alps } from "@/lib/rolldot/alpine-art";
import {
  abs,
  backdrop,
  center,
  ease,
  fill,
  fit,
  grey,
  Icon,
  ink,
  Mark,
  type MobileProps,
  MobileStage,
  range,
  row,
  smooth,
  title,
  useMobileFrame,
} from "@/lib/rolldot/mobile-scene";
import { type SmartphoneMockupId, smartphoneMockupTimeline } from "./timeline";

const metal =
  "linear-gradient(112deg,#66707c 0%,#e0e3e7 9%,#4c505a 17%,#939ba4 32%,#383e49 53%,#81868c 68%,#fff 75%,#505860 91%,#bcc0c6)";
function Phone({
  children,
  x = 960,
  y = 540,
  z = 1,
  ry = 0,
  rx = 0,
  rz = 0,
  white = false,
  time = "08:42",
  glare = 0,
}: {
  children: ReactNode;
  x?: number;
  y?: number;
  z?: number;
  ry?: number;
  rx?: number;
  rz?: number;
  white?: boolean;
  time?: string;
  glare?: number;
}) {
  return (
    <div
      style={{
        ...abs(x - 240, y - 475, 480, 950),
        transform: `perspective(3400px) scale(${z}) rotateZ(${rz}deg) rotateY(${ry}deg) rotateX(${rx}deg)`,
        transformStyle: "preserve-3d",
      }}
    >
      {range(10).map((i) => (
        <div
          key={i}
          style={{
            ...fill,
            borderRadius: 81,
            background: metal,
            boxShadow:
              i === 0
                ? "0 50px 85px -27px #04133272,0 13px 15px -6px #10162a33"
                : i === 9
                  ? "inset 0 0 2px 2px #fff9"
                  : undefined,
            transform: `translateZ(${(i - 9) * 3}px)`,
          }}
        />
      ))}
      {[167, 252, 330, 289].map((v, i) => (
        <div
          key={v}
          style={{
            ...abs(i === 3 ? 478 : -4, v, 6, i === 3 ? 92 : i === 0 ? 36 : 64),
            background:
              "linear-gradient(#252833,#eff1f4 4%,#878b91 14%,#454c56 80%,#c9ccd0 97%,#393d49)",
            borderRadius: 3,
            transform: "translateZ(-7px)",
          }}
        />
      ))}
      <div
        style={{
          ...fill,
          inset: 4,
          background: "#040506",
          borderRadius: 77,
          boxShadow: "inset 0 0 2px 1px #34353a",
          transform: "translateZ(.2px)",
        }}
      >
        <div
          style={{
            ...abs(11, 11, 450, 920),
            borderRadius: 66,
            background: "white",
            overflow: "hidden",
          }}
        >
          {children}
          <div
            style={{
              ...abs(0, 0, 450, 60),
              ...row,
              padding: "0 36px 0 48px",
              color: white ? "white" : ink,
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: "-.025em",
            }}
          >
            {time}
            <div style={{ ...center, gap: 7 }}>
              <div style={{ display: "flex", gap: 2, alignItems: "end" }}>
                {range(4).map((j) => (
                  <div
                    key={j}
                    style={{
                      height: 6 + j * 3,
                      width: 4,
                      borderRadius: 1,
                      background: "currentColor",
                    }}
                  />
                ))}
              </div>
              <svg
                aria-hidden="true"
                width="21"
                height="16"
                viewBox="0 0 21 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.3"
              >
                <path d="M1 6Q10 -2 20 6M4 10Q10 4 17 10M8 14Q10 12 13 14" />
              </svg>
              <div
                style={{
                  width: 27,
                  height: 14,
                  padding: 1.6,
                  border: "1px solid currentColor",
                  borderRadius: 5,
                }}
              >
                <div
                  style={{
                    width: "90%",
                    height: "100%",
                    background: "currentColor",
                    borderRadius: 2,
                  }}
                />
              </div>
            </div>
          </div>
          <div
            style={{
              ...abs(161, 12, 128, 36),
              background: "black",
              borderRadius: 24,
              ...center,
            }}
          >
            <div
              style={{
                ...abs(97, 10, 16, 16),
                borderRadius: 17,
                background:
                  "radial-gradient(circle at 54% 36%,#394166,#121926 28%,#030511 49%, #17191c)",
              }}
            />
          </div>
          <div
            style={{
              ...abs(149, 905, 152, 5),
              borderRadius: 5,
              background: white ? "white" : "#10131c",
            }}
          />
        </div>
        <div
          style={{
            ...fill,
            borderRadius: 77,
            background: `linear-gradient(120deg,transparent ${glare - 21}%,#fff2 ${glare}%,#fff0 ${glare + 23}%)`,
            pointerEvents: "none",
          }}
        />
      </div>
    </div>
  );
}

export interface SmartphoneMockupProps extends MobileProps<SmartphoneMockupId> {
  /** Your own screen content, 450 x 920 pixels. The status bar and camera cutout stay on top. */
  children?: ReactNode;
  /** Image that fills the phone screen and is cropped to fit. Ignored when children are given. */
  imageSrc?: string;
  /** How the view of the phone moves. "still" shows it straight from the front without motion. */
  camera?: "orbit" | "reveal" | "push" | "still";
  /** App name on the built-in rail screen. Not shown with children or imageSrc. */
  brand?: string;
  /** Large city name on the built-in rail screen. Not shown with children or imageSrc. */
  destination?: string;
  /** Clock text in the status bar of the phone. */
  time?: string;
  /** Makes the status bar and home bar white, for dark screens. False makes them dark. */
  white?: boolean;
  /** Moves a light glare across the phone. Has no effect with the "still" camera. */
  reflection?: boolean;
}

function RailScreen({
  f,
  brand,
  destination,
  accent,
}: {
  f: number;
  brand: string;
  destination: string;
  accent: string;
}) {
  const entry = ease(f, 8, 36);
  return (
    <div style={{ ...fill, background: "#f9fafb" }}>
      <div style={{ ...abs(0, 0, 450, 604), overflow: "hidden" }}>
        <Alps f={f} />
        <div
          style={{
            ...fill,
            background:
              "linear-gradient(#0a274f80,transparent 39%,#04182825 50%,#081830d9 99%)",
          }}
        />
        <div style={{ ...abs(27, 86, 395), ...row, color: "white" }}>
          <div
            style={{
              ...center,
              ...title,
              gap: 9,
              fontSize: fit(brand, 32, 280),
            }}
          >
            <Mark color="white" size={32} />
            {brand}
          </div>
          <div
            style={{
              ...center,
              width: 45,
              height: 45,
              borderRadius: 44,
              border: "1px solid #fff9",
              background: "#ffffff18",
            }}
          >
            <Icon kind="heart" size={23} />
          </div>
        </div>
        <div
          style={{
            ...abs(30, 426, 390),
            color: "white",
            ...title,
            fontSize: fit(destination, 68, 385),
            transform: `translateY(${12 * (1 - entry)}px)`,
          }}
        >
          {destination}
          <div
            style={{
              marginTop: 16,
              fontSize: 20,
              letterSpacing: "-.01em",
              fontWeight: 500,
              display: "flex",
              gap: 9,
              alignItems: "center",
            }}
          >
            <Icon kind="rail" size={23} /> Direct · 1h 52m
          </div>
        </div>
      </div>
      <div
        style={{
          ...abs(0, 570 + 30 * (1 - entry), 450, 350),
          background: "#f9fafb",
          borderRadius: 38,
          padding: "30px 28px",
          boxShadow: "0 -20px 54px #071d361a",
        }}
      >
        <div style={{ ...row, ...title, fontSize: 30 }}>
          Next departure
          <span style={{ ...center, gap: 7, color: grey, fontSize: 24 }}>
            <Icon kind="clock" size={23} /> Today
          </span>
        </div>
        <div
          style={{
            ...row,
            ...title,
            fontSize: 57,
            height: 118,
            opacity: ease(f, 8, 28),
          }}
        >
          09:33
          <Icon kind="arrow" size={36} color={grey} />
          11:25
        </div>
        <div
          style={{
            ...row,
            ...title,
            marginTop: 16,
            padding: "25px 28px",
            fontSize: 35,
            background: accent,
            color: "white",
            borderRadius: 46,
          }}
        >
          Select a seat
          <span style={{ ...center, gap: 8 }}>
            €45 <Icon kind="arrow" size={31} />
          </span>
        </div>
      </div>
    </div>
  );
}

export function SmartphoneMockup(props: SmartphoneMockupProps) {
  const { f } = useMobileFrame(props, smartphoneMockupTimeline);
  const {
    camera = "orbit",
    brand = "Ostway",
    destination = "Lucerne",
    time = "08:42",
    white = true,
    reflection = true,
    accent = "#ff572c",
    imageSrc,
    children,
  } = props;
  const entry = ease(f, 0, 35),
    drift = smooth(f, 35, 60),
    settle = smooth(f, 95, 25);
  const angles = {
    orbit: {
      ry: -51 + 25 * entry + 46 * drift - 8 * settle,
      rx: 14 - 18 * entry + 7 * drift,
      rz: 14 - 6 * entry - 15 * drift + 3 * settle,
      z: 1.55 - 0.65 * entry + 0.05 * settle,
    },
    reveal: {
      ry: 50 - 36 * entry - 10 * drift - 4 * settle,
      rx: -14 + 14 * entry,
      rz: -22 + 17 * entry + 5 * drift,
      z: 2.33 - 1.18 * entry - 0.18 * drift - 0.04 * settle,
    },
    push: {
      ry: -24 + 15 * entry + 9 * drift,
      rx: 5 - 5 * entry,
      rz: 8 - 4 * entry - 4 * drift,
      z: 0.76 + 0.16 * entry + 0.8 * drift + 0.08 * settle,
    },
    still: { ry: 0, rx: 0, rz: 0, z: 0.96 },
  }[camera];
  const glare =
    reflection && camera !== "still" ? -24 + entry * 38 + drift * 117 : -26;
  return (
    <MobileStage
      scale={props.scale}
      fontFamily={props.fontFamily}
      background={
        props.background ??
        "linear-gradient(140deg,#fbfcfd 0%,#dae9fa 65%,#a7c3df)"
      }
    >
      {!props.background && (
        <div style={{ ...backdrop, overflow: "hidden" }}>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: "calc(var(--spare-y, 0px) + 465px)",
              width: "100%",
              height: "calc(var(--spare-y, 0px) + 850px)",
              maskImage: "linear-gradient(transparent 8%,#0007 32%,black 68%)",
              opacity: 0.78,
            }}
          >
            <Alps f={camera === "still" ? 0 : f} />
          </div>
          <div
            style={{
              ...fill,
              background:
                "radial-gradient(ellipse at 50% 63%,#dfeaff35,transparent 61%)",
            }}
          />
        </div>
      )}
      <Phone {...angles} time={time} white={white} glare={glare}>
        {children ??
          (imageSrc ? (
            <Img
              src={imageSrc}
              style={{
                ...fill,
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          ) : (
            <RailScreen
              f={f}
              brand={brand}
              destination={destination}
              accent={accent}
            />
          ))}
      </Phone>
    </MobileStage>
  );
}
export { Phone };
