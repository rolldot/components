"use client";
import { AbsoluteFill } from "remotion";
import { Action } from "@/lib/rolldot/checkout-action";
import {
  backdrop,
  type CommerceProps,
  CommerceStage,
  center,
  ease,
  fit,
  gray,
  ink,
  type ListingProps,
  Logo,
  money,
  row,
  shadow,
  smooth,
  useCommerceFrame,
} from "@/lib/rolldot/commerce-scene";
import { ProductModel } from "@/lib/rolldot/product-model";
import { type StorefrontId, storefrontTimeline } from "./timeline";
export interface StorefrontProps
  extends CommerceProps<StorefrontId>,
    ListingProps {
  /** Small gray line above the product name. */
  category?: string;
  /** Label of the buy button. An arrow is added after it. */
  button?: string;
  /** Shows the mouse pointer that clicks the buy button. The button presses even without it. */
  showCursor?: boolean;
}
function sceneProps(props: StorefrontProps) {
  const {
    brand = "Bodeca",
    category = "Wireless speaker",
    product = "Tennoby",
    variant = "Silver",
    price = 249,
    currency = "USD",
    button = "Buy now",
    showCursor = true,
    accent = "#304fff",
    fontFamily = "Instrument Sans",
    ...rest
  } = props;
  return {
    ...rest,
    brand,
    category,
    product,
    variant,
    price,
    currency,
    button,
    showCursor,
    accent,
    fontFamily,
  };
}
type Shop = ReturnType<typeof sceneProps>;
export function Storefront(props: StorefrontProps) {
  const p = sceneProps(props);
  const { f, offset } = useCommerceFrame(props, storefrontTimeline);
  return (
    <CommerceStage fontFamily={p.fontFamily} scale={props.scale}>
      {<Store p={p} f={f} offset={offset} />}
    </CommerceStage>
  );
}
function Store({ p, f, offset }: { p: Shop; f: number; offset: number }) {
  const arrive = ease(f, -5, 50),
    zoom = smooth(f, 26, 83);
  return (
    <AbsoluteFill style={center}>
      <div
        style={{
          ...backdrop,
          background:
            p.background ??
            "linear-gradient(115deg,#dadfe9,#f2f5fc 60%,#c9cfdf)",
        }}
      />
      <div
        style={{
          width: 1584,
          height: 880,
          background: "white",
          borderRadius: 41,
          boxShadow: shadow,
          position: "relative",
          transform: `perspective(3100px) translate(${(1 - arrive) * 233 - 245 * zoom}px,${132 * (1 - arrive) - 145 * zoom}px) rotateY(${-13 + 14 * arrive}deg) rotateX(${9 - 10 * arrive}deg) scale(${0.91 + 0.1 * arrive + 0.49 * zoom})`,
        }}
      >
        <div
          style={{
            ...row,
            padding: "0 65px",
            height: 132,
            borderBottom: "2px solid #12141b10",
          }}
        >
          <Logo p={p} size={45} />
          <div style={{ ...center, gap: 53, fontSize: 27, fontWeight: 510 }}>
            Shop <span style={{ color: gray }}>Support</span>
            <svg
              width="37"
              height="42"
              viewBox="0 0 40 44"
              fill="none"
              stroke={ink}
              strokeWidth="2.6"
              aria-hidden="true"
            >
              <path d="M5 13h30l2 27H3zM13 18V10a7 7 0 0 1 14 0v8" />
            </svg>
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 52,
            top: 172,
            width: 780,
            height: 658,
            borderRadius: 29,
            ...center,
            background: "radial-gradient(circle at 50% 30%,#fff,#e3e6ee)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              width: 450,
              height: 56,
              background: "#10173360",
              filter: "blur(24px)",
              borderRadius: "50%",
              bottom: 45,
            }}
          />
          <ProductModel
            imageSrc={p.imageSrc}
            size={665}
            elevation={0.44 - 0.14 * zoom}
            tilt={-6 * (1 - arrive)}
            angle={0.58 + 1.15 * (1 - arrive) + 0.38 * zoom}
            accent={p.accent}
          />
        </div>
        <div style={{ position: "absolute", top: 236, left: 923, width: 550 }}>
          <div
            style={{
              color: gray,
              fontSize: fit(p.category, 31, 540),
              letterSpacing: "-.025em",
            }}
          >
            {p.category}
          </div>
          <div
            style={{
              fontWeight: 610,
              fontSize: fit(p.product, 103, 550),
              letterSpacing: "-.07em",
              height: 139,
              display: "flex",
              alignItems: "center",
            }}
          >
            {p.product}
          </div>
          <div
            style={{ fontSize: 56, letterSpacing: "-.05em", fontWeight: 530 }}
          >
            {money(p)}
          </div>
          <div style={{ ...row, marginTop: 70, fontSize: 32 }}>
            Finish
            <div
              style={{
                ...center,
                gap: 16,
                fontWeight: 540,
                fontSize: fit(p.variant, 32, 302),
              }}
            >
              <span
                style={{
                  width: 41,
                  height: 41,
                  background: "linear-gradient(120deg,#ddd,#9ba0a9,#f1f2f3)",
                  border: "3px solid white",
                  boxShadow: "0 0 0 2px #141720",
                  borderRadius: "50%",
                }}
              />
              {p.variant}
            </div>
          </div>
        </div>
        <Action
          f={f}
          offset={offset}
          p={p}
          at={88}
          cursorExitFrames={19}
          x={923}
          y={643}
          width={550}
          label={p.button}
        />
      </div>
    </AbsoluteFill>
  );
}
