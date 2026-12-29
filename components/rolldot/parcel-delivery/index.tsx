"use client";
import type { CSSProperties } from "react";
import { AbsoluteFill } from "remotion";
import {
  Barcode,
  backdrop,
  Check,
  type CommerceProps,
  CommerceStage,
  center,
  ease,
  fit,
  gray,
  ink,
  Logo,
  Reveal,
  range,
  row,
  type StoreBrand,
  smooth,
  useCommerceFrame,
} from "@/lib/rolldot/commerce-scene";
import { ProductModel } from "@/lib/rolldot/product-model";
import { type ParcelDeliveryId, parcelDeliveryTimeline } from "./timeline";
export interface ParcelDeliveryProps
  extends CommerceProps<ParcelDeliveryId>,
    StoreBrand {
  /** Product picture that drops into the box, in place of the speaker. Used only in mode "packing". */
  imageSrc?: string;
  /** "packing" closes and labels the box, "delivered" shows the closed box with a check mark. */
  mode?: "packing" | "delivered";
  /** Order number on the side of the box and on the shipping label. */
  orderId?: string;
  /** Place on the shipping label. In mode "delivered" also next to the time. */
  destination?: string;
  /** Shipping method on the shipping label. */
  service?: string;
  /** Large headline next to the box. Used only in mode "delivered". */
  delivered?: string;
  /** Time text after the destination. Used only in mode "delivered". */
  time?: string;
  /** Slides the box out to the right at the end. Used only in mode "packing". */
  exit?: boolean;
}
function sceneProps(props: ParcelDeliveryProps) {
  const {
    mode = "packing",
    brand = "Bodeca",
    orderId = "#1048",
    destination = "Brooklyn",
    service = "Express",
    delivered = "Delivered.",
    time = "14:29",
    exit = false,
    accent = "#304fff",
    fontFamily = "Instrument Sans",
    ...rest
  } = props;
  return {
    ...rest,
    mode,
    brand,
    orderId,
    destination,
    service,
    delivered,
    time,
    exit,
    accent,
    fontFamily,
  };
}
type Shop = ReturnType<typeof sceneProps>;
export function ParcelDelivery(props: ParcelDeliveryProps) {
  const p = sceneProps(props);
  const { f, offset } = useCommerceFrame(props, parcelDeliveryTimeline);
  return (
    <CommerceStage fontFamily={p.fontFamily} scale={props.scale}>
      {p.mode === "delivered" ? (
        <Delivered p={p} f={f} offset={offset} />
      ) : (
        <Packing p={p} f={f} offset={offset} />
      )}
    </CommerceStage>
  );
}
const space: CSSProperties = {
  position: "absolute",
  transformStyle: "preserve-3d",
};
function Parcel({
  p,
  t,
  spin,
  pitch,
}: {
  p: Shop;
  t: number;
  spin: number;
  pitch: number;
}) {
  const label = ease(t, 61, 19);
  return (
    <div
      style={{
        ...space,
        left: -285,
        top: -212,
        width: 570,
        height: 424,
        transform: `perspective(3100px) rotateX(${-pitch}deg) rotateY(${spin}deg)`,
      }}
    >
      <div
        style={{
          ...space,
          inset: 0,
          top: 137,
          height: 570,
          background: "#161a37",
          transform: "rotateX(90deg)",
        }}
      />
      {range(4).map((n) => {
        const fold = smooth(t, n % 2 === 0 ? 38 : 24, 24);
        const dark = [0.05, 0.34, 0.45, 0.2][n];
        return (
          <div
            key={n}
            style={{
              ...space,
              inset: 0,
              transform: `rotateY(${n * 90}deg) translateZ(285px)`,
            }}
          >
            <div
              style={{
                ...space,
                inset: 0,
                background: p.accent,
                backgroundImage: `linear-gradient(130deg,rgba(0,0,45,${dark * 0.52}),rgba(0,0,45,${dark + 0.06}))`,
                boxShadow: "inset 0 0 0 2px #ffffff38",
                color: "white",
                overflow: "hidden",
              }}
            >
              {n % 2 === 0 ? (
                <div style={{ ...center, height: "100%" }}>
                  <Logo p={p} size={86} white />
                </div>
              ) : (
                <>
                  <div
                    style={{
                      position: "absolute",
                      left: 49,
                      top: 41,
                      fontSize: 69,
                    }}
                  >
                    ↑↑
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      bottom: 37,
                      right: 41,
                      fontSize: 32,
                      letterSpacing: "-.04em",
                    }}
                  >
                    {p.orderId}
                  </div>
                </>
              )}
            </div>
            <div
              style={{
                ...space,
                width: 570,
                height: 285,
                top: -285,
                background: p.accent,
                backgroundImage: `linear-gradient(155deg,#ffffff33,rgba(0,0,40,${(1 - fold) * 0.27}))`,
                border: "1.5px solid #13143455",
                transformOrigin: "bottom",
                transform: `translateY(${n % 2 ? 3 : 0}px) rotateX(${-21 + 111 * fold}deg)`,
              }}
            />
          </div>
        );
      })}
      {t < 62 && (
        <div
          style={{
            ...space,
            left: 18,
            top: -70,
            transform: `translateY(${-666 * (1 - smooth(t, -5, 37))}px)`,
          }}
        >
          <ProductModel
            imageSrc={p.imageSrc}
            size={534}
            angle={0.43}
            elevation={0.38}
            accent={p.accent}
          />
        </div>
      )}
      {label > 0 && (
        <div
          style={{
            ...space,
            top: 94,
            left: 83,
            width: 404,
            height: 236,
            color: ink,
            background: "white",
            borderRadius: 9,
            padding: "26px 31px",
            transform: `translateY(${-217 - 326 * (1 - label)}px) rotateX(90deg) rotateZ(${(1 - label) * 18}deg)`,
            opacity: label,
            boxShadow: `0 20px ${20 + 80 * (1 - label)}px #08093930`,
          }}
        >
          <div style={{ ...row, fontSize: 25, marginBottom: 15 }}>
            {p.service}
            <span>{p.orderId}</span>
          </div>
          <div
            style={{
              fontWeight: 600,
              fontSize: fit(p.destination, 46, 325),
              letterSpacing: "-.035em",
              marginBottom: 16,
            }}
          >
            {p.destination}
          </div>
          <Barcode width={340} />
        </div>
      )}
    </div>
  );
}
function Packing({ p, f }: { p: Shop; f: number; offset: number }) {
  const turn = smooth(f, -12, 134),
    exit = p.exit ? smooth(f, 101, 20) : 0;
  return (
    <AbsoluteFill>
      <div
        style={{
          ...backdrop,
          background:
            p.background ?? "radial-gradient(ellipse at 42% 52%,white,#dfe3ec)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 780,
          left: `calc(${460 + 1310 * exit}px + var(--spare-x, 0px) * ${exit})`,
          width: 1000,
          height: 167,
          borderRadius: "50%",
          background: "#161f535c",
          filter: "blur(50px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: `calc(${960 + 1450 * exit}px + var(--spare-x, 0px) * ${exit})`,
          top: 608 - 90 * turn,
          transform: `scale(${0.89 + 0.23 * turn})`,
        }}
      >
        <Parcel p={p} t={f} spin={-50 + 31 * turn} pitch={25 + 12 * turn} />
      </div>
    </AbsoluteFill>
  );
}

function Delivered({ p, f }: { p: Shop; f: number; offset: number }) {
  const rise = ease(f, -3, 45),
    t = smooth(f, 0, 100);
  return (
    <AbsoluteFill>
      <div
        style={{
          ...backdrop,
          background: p.background ?? "linear-gradient(150deg,#fff,#e0e5ef)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 800,
          height: 130,
          top: 812,
          left: 170,
          background: "#0e1e6740",
          borderRadius: "50%",
          filter: "blur(42px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 571,
          top: 548 - 520 * (1 - rise),
          transform: `scale(${0.84 + 0.07 * t})`,
        }}
      >
        <Parcel p={p} t={120} spin={-25 - 14 * t} pitch={23} />
      </div>
      <div style={{ position: "absolute", left: 1073, top: 308 }}>
        <div
          style={{
            ...center,
            background: p.accent,
            width: 122,
            height: 122,
            borderRadius: "50%",
            transform: `scale(${ease(f, 0, 18)})`,
          }}
        >
          <Check size={66} t={ease(f, 12, 17)} />
        </div>
        <div
          style={{
            fontSize: fit(p.delivered, 137, 742),
            fontWeight: 590,
            letterSpacing: "-.072em",
            margin: "36px 0 30px",
          }}
        >
          <Reveal f={f} delay={7}>
            {p.delivered}
          </Reveal>
        </div>
        <div
          style={{
            fontSize: fit(p.destination, 50, 445),
            letterSpacing: "-.045em",
            color: gray,
          }}
        >
          <Reveal f={f} delay={15}>
            {p.destination} · {p.time}
          </Reveal>
        </div>
      </div>
    </AbsoluteFill>
  );
}
