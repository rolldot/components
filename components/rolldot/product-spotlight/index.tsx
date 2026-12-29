"use client";
import { AbsoluteFill } from "remotion";
import {
  backdrop,
  type CommerceProps,
  CommerceStage,
  center,
  ease,
  fit,
  Logo,
  Reveal,
  type StoreBrand,
  smooth,
  useCommerceFrame,
} from "@/lib/rolldot/commerce-scene";
import { ProductModel } from "@/lib/rolldot/product-model";
import { type ProductSpotlightId, productSpotlightTimeline } from "./timeline";
export interface ProductSpotlightProps
  extends CommerceProps<ProductSpotlightId>,
    StoreBrand {
  /** Your product picture in place of the drawn speaker. Used only in mode "opening". */
  imageSrc?: string;
  /** "opening" shows the product with two lines of text, "end" shows the logo and a closing line. */
  mode?: "opening" | "end";
  /** First line of the large text. Used only in mode "opening". */
  headline?: string;
  /** Second line of the large text, in the accent color. Used only in mode "opening". */
  feature?: string;
  /** Line under the logo. Used only in mode "end". */
  cta?: string;
  /** At the end the text slides left and the product grows. Used only in mode "opening". */
  exit?: boolean;
}
function sceneProps(props: ProductSpotlightProps) {
  const {
    mode = "opening",
    brand = "Bodeca",
    headline = "One order.",
    feature = "Every step.",
    cta = "Run your store with Bodeca.",
    exit = false,
    accent = "#304fff",
    fontFamily = "Instrument Sans",
    ...rest
  } = props;
  return {
    ...rest,
    mode,
    brand,
    headline,
    feature,
    cta,
    exit,
    accent,
    fontFamily,
  };
}
type Shop = ReturnType<typeof sceneProps>;
export function ProductSpotlight(props: ProductSpotlightProps) {
  const p = sceneProps(props);
  const { f, offset } = useCommerceFrame(props, productSpotlightTimeline);
  return (
    <CommerceStage fontFamily={p.fontFamily} scale={props.scale}>
      {p.mode === "end" ? (
        <End p={p} f={f} offset={offset} />
      ) : (
        <Hero p={p} f={f} offset={offset} />
      )}
    </CommerceStage>
  );
}
function Hero({ p, f }: { p: Shop; f: number; offset: number }) {
  const retreat = ease(f, 1, 71),
    drift = smooth(f, 0, 120),
    out = p.exit ? smooth(f, 102, 22) : 0;
  const width = Math.min(fit(p.headline, 180, 885), fit(p.feature, 180, 885));
  return (
    <AbsoluteFill>
      <div
        style={{
          ...backdrop,
          background:
            p.background ??
            "radial-gradient(ellipse at 38% 30%,white,#f3f4f8 55%,#c4cbd7)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 874,
          left: 1040,
          width: 748,
          height: 100,
          background: "#16213b50",
          borderRadius: "50%",
          filter: "blur(40px)",
          opacity: retreat,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 91,
          left: 122,
          opacity: ease(f, 13, 22),
        }}
      >
        <Logo p={p} />
      </div>
      <div
        style={{
          position: "absolute",
          top: 343,
          left: 112,
          fontSize: width,
          fontWeight: 610,
          letterSpacing: "-.068em",
          lineHeight: 1.04,
          transform: `translateX(${-190 * out}px)`,
        }}
      >
        <Reveal f={f} delay={18}>
          {p.headline}
        </Reveal>
        <div style={{ color: p.accent }}>
          <Reveal f={f} delay={25}>
            {p.feature}
          </Reveal>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 25 + 20 * drift,
          left: 910 - 460 * (1 - retreat),
          transform: `scale(${1 + 1.92 * (1 - retreat) + 0.18 * out}) translateY(${194 * (1 - retreat)}px)`,
        }}
      >
        <ProductModel
          imageSrc={p.imageSrc}
          angle={-1.42 + retreat * 1.52 + drift * 0.51}
          elevation={0.76 - retreat * 0.33 + 0.05 * drift}
          size={988}
          tilt={-24 + drift * 14}
          accent={p.accent}
        />
      </div>
    </AbsoluteFill>
  );
}
function End({ p, f }: { p: Shop; f: number; offset: number }) {
  const open = ease(f, -5, 33);
  return (
    <AbsoluteFill
      style={{ color: "white", ...center, flexDirection: "column" }}
    >
      <div style={{ ...backdrop, background: p.background ?? p.accent }} />
      <div style={{ opacity: open, transform: `scale(${0.88 + 0.12 * open})` }}>
        <Logo p={p} size={199} white />
      </div>
      <div
        style={{
          fontSize: fit(p.cta, 59, 1490),
          marginTop: 52,
          letterSpacing: "-.05em",
        }}
      >
        <Reveal f={f} delay={8}>
          {p.cta}
        </Reveal>
      </div>
    </AbsoluteFill>
  );
}
