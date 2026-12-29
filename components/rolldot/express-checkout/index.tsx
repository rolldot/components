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
  paper,
  row,
  shadow,
  smooth,
  useCommerceFrame,
} from "@/lib/rolldot/commerce-scene";
import { ProductModel } from "@/lib/rolldot/product-model";
import { type ExpressCheckoutId, expressCheckoutTimeline } from "./timeline";
export interface ExpressCheckoutProps
  extends CommerceProps<ExpressCheckoutId>,
    ListingProps {
  /** Place shown in the "Ship to" row. */
  destination?: string;
  /** Card digits in the "Pay with" row. Only the last four digits are shown, padded with zeros. */
  lastFour?: string;
  /** Label of the pay button. The price is added after it. */
  button?: string;
  /** Label of the button after the payment, next to a check mark. */
  success?: string;
  /** Shows the mouse pointer that clicks the pay button. */
  showCursor?: boolean;
}
function sceneProps(props: ExpressCheckoutProps) {
  const {
    brand = "Bodeca",
    product = "Tennoby",
    variant = "Silver",
    price = 249,
    currency = "USD",
    destination = "Brooklyn",
    lastFour = "2840",
    button = "Pay",
    success = "Paid",
    showCursor = true,
    accent = "#304fff",
    fontFamily = "Instrument Sans",
    ...rest
  } = props;
  return {
    ...rest,
    brand,
    product,
    variant,
    price,
    currency,
    destination,
    lastFour,
    button,
    success,
    showCursor,
    accent,
    fontFamily,
  };
}
type Shop = ReturnType<typeof sceneProps>;
export function ExpressCheckout(props: ExpressCheckoutProps) {
  const p = sceneProps(props);
  const { f, offset } = useCommerceFrame(props, expressCheckoutTimeline);
  return (
    <CommerceStage fontFamily={p.fontFamily} scale={props.scale}>
      {<Checkout p={p} f={f} offset={offset} />}
    </CommerceStage>
  );
}
function Checkout({ p, f, offset }: { p: Shop; f: number; offset: number }) {
  const enter = ease(f, -4, 45),
    zoom = smooth(f, 9, 84);
  return (
    <AbsoluteFill style={center}>
      <div
        style={{
          ...backdrop,
          background:
            p.background ??
            `radial-gradient(ellipse at 60% 35%,${p.accent}88,transparent 70%),#10121b`,
        }}
      />
      <div
        style={{
          width: 1396,
          height: 746,
          position: "relative",
          background: "#fff",
          borderRadius: 50,
          display: "flex",
          boxShadow: shadow,
          transform: `perspective(3500px) translate(${190 * (1 - enter) - 32 * zoom}px,${320 * (1 - enter) - 33 * zoom}px) rotateX(${18 * (1 - enter)}deg) rotateY(${-6 + 6 * zoom}deg) scale(${0.94 + zoom * 0.32})`,
        }}
      >
        <div
          style={{
            width: 626,
            padding: 68,
            background: paper,
            borderRadius: "50px 0 0 50px",
          }}
        >
          <Logo p={p} size={47} />
          <div style={{ ...row, marginTop: 51 }}>
            <ProductModel imageSrc={p.imageSrc} size={192} accent={p.accent} />
            <div
              style={{
                fontSize: fit(p.product, 48, 251),
                letterSpacing: "-.04em",
                width: 251,
              }}
            >
              {p.product}
              <div
                style={{
                  fontSize: 27,
                  color: gray,
                  letterSpacing: "-.02em",
                  marginTop: 10,
                }}
              >
                {p.variant} · 1 item
              </div>
            </div>
          </div>
          <div style={{ ...row, fontSize: 30, marginTop: 69, color: gray }}>
            Delivery<span>Free</span>
          </div>
          <div
            style={{
              ...row,
              fontSize: 44,
              fontWeight: 580,
              letterSpacing: "-.05em",
              borderTop: "2px solid #181b211e",
              paddingTop: 29,
              marginTop: 33,
            }}
          >
            Total<span>{money(p)}</span>
          </div>
        </div>
        <div style={{ padding: "69px 78px", width: 770 }}>
          <div
            style={{
              fontWeight: 610,
              fontSize: 65,
              letterSpacing: "-.055em",
              marginBottom: 47,
            }}
          >
            Checkout
          </div>
          {["Ship to", "Pay with"].map((v, i) => (
            <div
              key={v}
              style={{
                ...row,
                height: 119,
                fontSize: 29,
                borderBottom: "2px solid #1112",
                color: gray,
              }}
            >
              {v}
              <span
                style={{
                  ...center,
                  gap: 18,
                  color: ink,
                  fontSize: i ? 31 : fit(p.destination, 31, 374),
                  fontWeight: 550,
                }}
              >
                {i ? (
                  <>
                    <span
                      style={{
                        width: 61,
                        height: 41,
                        borderRadius: 8,
                        background: `linear-gradient(125deg,#151620,${p.accent})`,
                      }}
                    />
                    ••••{" "}
                    {p.lastFour.replace(/\D/g, "").slice(-4).padStart(4, "0")}
                  </>
                ) : (
                  p.destination
                )}
              </span>
            </div>
          ))}
        </div>
        <Action
          f={f}
          offset={offset}
          p={p}
          at={65}
          x={704}
          y={515}
          width={614}
          label={`${p.button} ${money(p)}`}
          paid
        />
      </div>
    </AbsoluteFill>
  );
}
