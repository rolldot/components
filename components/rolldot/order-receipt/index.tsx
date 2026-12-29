"use client";
import { AbsoluteFill } from "remotion";
import { StatusChange } from "@/components/rolldot/status-change";
import {
  Barcode,
  backdrop,
  type CommerceProps,
  CommerceStage,
  ease,
  fit,
  gray,
  type ListingProps,
  Logo,
  money,
  paper,
  Reveal,
  range,
  row,
  shadow,
  smooth,
  useCommerceFrame,
} from "@/lib/rolldot/commerce-scene";
import { ProductModel } from "@/lib/rolldot/product-model";
import { type OrderReceiptId, orderReceiptTimeline } from "./timeline";
export interface OrderReceiptProps
  extends CommerceProps<OrderReceiptId>,
    ListingProps {
  /** Order number under the heading and on the receipt. */
  orderId?: string;
  /** Large line above the order number, left of the receipt. */
  heading?: string;
  /** First text in the status label under the order number. */
  initial?: string;
  /** Status text shown while the order is being checked. */
  pending?: string;
  /** Last status text, shown with a success style. An empty string shows "Live". */
  result?: string;
}
function sceneProps(props: OrderReceiptProps) {
  const {
    brand = "Bodeca",
    orderId = "#1048",
    product = "Tennoby",
    variant = "Silver",
    price = 249,
    currency = "USD",
    heading = "New order",
    initial = "Processing",
    pending = "Checking stock",
    result = "Ready to ship",
    accent = "#304fff",
    fontFamily = "Instrument Sans",
    ...rest
  } = props;
  return {
    ...rest,
    brand,
    orderId,
    product,
    variant,
    price,
    currency,
    heading,
    initial,
    pending,
    result,
    accent,
    fontFamily,
  };
}
type Shop = ReturnType<typeof sceneProps>;
export function OrderReceipt(props: OrderReceiptProps) {
  const p = sceneProps(props);
  const { f, offset } = useCommerceFrame(props, orderReceiptTimeline);
  return (
    <CommerceStage fontFamily={p.fontFamily} scale={props.scale}>
      {<Order p={p} f={f} offset={offset} />}
    </CommerceStage>
  );
}
function Order({ p, f, offset }: { p: Shop; f: number; offset: number }) {
  const t = ease(f, -4, 57),
    drift = smooth(f, 0, 114);
  return (
    <AbsoluteFill>
      <div style={{ ...backdrop, background: p.background ?? paper }} />
      <div
        style={{
          position: "absolute",
          left: 153,
          top: 330,
          fontWeight: 580,
          letterSpacing: "-.067em",
          fontSize: Math.min(
            fit(p.heading, 129, 780),
            fit(p.orderId, 129, 780),
          ),
        }}
      >
        <Reveal f={f}>{p.heading}</Reveal>
        <div style={{ color: p.accent, marginBottom: 40 }}>
          <Reveal f={f} delay={5}>
            {p.orderId}
          </Reveal>
        </div>
        <div
          style={{
            fontSize: 22,
            letterSpacing: "normal",
            opacity: ease(f, 13, 16),
          }}
        >
          <StatusChange
            delay={offset}
            inline
            initial={p.initial}
            pending={p.pending}
            result={p.result}
            changeAt={28}
            settleAt={62}
            theme="light"
            fontFamily={p.fontFamily}
            accent={p.accent}
            scale={1.67}
            width={252}
          />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 1020,
          top: 112,
          boxShadow: shadow,
          borderRadius: 15,
          transform: `perspective(2600px) translateY(${-950 * (1 - t) + 20 * drift}px) rotateX(${29 * (1 - t)}deg) rotateZ(${9 - 6 * drift}deg)`,
        }}
      >
        <div
          style={{
            background: "white",
            width: 652,
            padding: "70px 67px",
            fontSize: 35,
            clipPath:
              "polygon(0 0,100% 0,100% 98%," +
              range(61)
                .map((i) => `${100 - (i * 100) / 60}% ${i % 2 ? 100 : 98}%`)
                .join(",") +
              ")",
          }}
        >
          <div style={{ ...row }}>
            <Logo p={p} size={49} />
            <span style={{ color: gray, fontSize: 28 }}>Order {p.orderId}</span>
          </div>
          <div style={{ ...row, marginBlock: 54 }}>
            <div style={{ background: paper, borderRadius: 25 }}>
              <ProductModel
                imageSrc={p.imageSrc}
                size={169}
                accent={p.accent}
              />
            </div>
            <div
              style={{
                width: 300,
                fontWeight: 580,
                fontSize: fit(p.product, 46, 300),
                letterSpacing: "-.04em",
              }}
            >
              {p.product}
              <div
                style={{
                  color: gray,
                  fontSize: 27,
                  fontWeight: 470,
                  marginTop: 10,
                }}
              >
                {p.variant} × 1
              </div>
            </div>
          </div>
          {[
            ["Subtotal", money(p)],
            ["Shipping", "Free"],
            ["Total paid", money(p)],
          ].map(([label, v], i) => (
            <div
              key={label}
              style={{
                ...row,
                height: 80,
                fontWeight: i === 2 ? 610 : 450,
                fontSize: i === 2 ? 47 : 35,
                letterSpacing: "-.04em",
                borderTop: i === 2 ? "2px dashed #c5c6cd" : "",
              }}
            >
              {label}
              <span>{v}</span>
            </div>
          ))}
          <div style={{ margin: "54px 0 20px" }}>
            <Barcode width={518} />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
}
