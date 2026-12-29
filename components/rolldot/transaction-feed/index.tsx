"use client";
import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import {
  backdrop,
  center,
  cents,
  decimals,
  ease,
  type FinanceProps,
  FinanceStage,
  fit,
  ink,
  lime,
  mark,
  money,
  smooth,
  useFinanceFrame,
} from "@/lib/rolldot/finance-scene";
import { useSceneConfig } from "@/lib/rolldot/frame-rate";
import { ProductPointer, samplePointer } from "@/lib/rolldot/product-motion";
import { useTimeline } from "@/lib/rolldot/timeline";
import { type TransactionFeedId, transactionFeedTimeline } from "./timeline";
export interface TransactionFeedProps extends FinanceProps<TransactionFeedId> {
  /** Name at the top left of the card, next to the logo. */
  brand?: string;
  /** Account name at the top right of the card. */
  account?: string;
  /** Large balance with cents. Clamped to 0 through 99999999.99. */
  balance?: number;
  /** Name in the first row. Ignored when `transactions` has entries. */
  vendor?: string;
  /** Small text under the vendor in the first row. Ignored when `transactions` has entries. */
  invoice?: string;
  /** Amount of the first row, shown as money going out. Ignored when `transactions` has entries. */
  bill?: number;
  /** Name in the second row. Ignored when `transactions` has entries. */
  payer?: string;
  /** Amount of the second row, shown as money coming in. Ignored when `transactions` has entries. */
  income?: number;
  /** Button text in the first row, which the pointer clicks. Ignored when `transactions` has entries. */
  action?: string;
  /** Set to false to hide the mouse pointer that clicks the first row. */
  showCursor?: boolean;
  /** Zooms further into the card at the end. */
  exit?: boolean;
  /** SVG shapes for the mark next to the brand, drawn in a 64 by 64 box. */
  logo?: ReactNode;
  /** Your own rows: `name`, `detail`, button text `status`, `amount` (negative is money out). Up to three are shown. */
  transactions?: readonly {
    name: string;
    detail: string;
    status: string;
    amount: number;
  }[];
}
export function TransactionFeed(props: TransactionFeedProps) {
  const { durationInFrames } = useSceneConfig();
  const tl = useTimeline(
    transactionFeedTimeline,
    props,
    durationInFrames,
    props.timing,
  );
  const f = useFinanceFrame(
    props,
    tl,
    transactionFeedTimeline(props, { length: durationInFrames }).map(
      (e) => e.length,
    ),
  );
  const { accent = lime, currency = "USD" } = props;

  const {
    brand = "Rill",
    account = "Checking •• 0842",
    balance = 86400,
    payer = "Meridian",
    vendor = "Northline",
    invoice = "INV-0824",
    income = 24000,
    bill = 6400,
    action = "Review",
  } = props;
  const reveal = ease(f, -7, 42),
    focus = smooth(f, 32, 49),
    press = smooth(f, 76, 6) - smooth(f, 82, 8),
    selected = smooth(f, 82, 16),
    push = props.exit ? smooth(f, 89, 20) : 0;
  const entries = props.transactions?.length
    ? props.transactions.slice(0, 3)
    : [
        {
          name: vendor,
          detail: invoice,
          status: action,
          amount: -cents(bill) / 100,
        },
        {
          name: payer,
          detail: "Client payment",
          status: "Received",
          amount: cents(income) / 100,
        },
        {
          name: "Studio One",
          detail: "Office rent · Yesterday",
          status: "Paid",
          amount: -2800,
        },
      ];
  const rows = entries.map(({ name, detail, status, amount }) => [
    name,
    detail,
    status,
    (amount < 0 ? "−" : "+") +
      money(cents(Math.abs(amount)) / 100, currency, decimals(amount)),
  ]);
  // Aim for the button’s right padding, even with custom labels or fewer rows.
  const pointerX = (100 * (1440 - 68 - 235 - 115 + 80)) / 1440;
  const pointerY = (100 * 365) / (352 + 135 * rows.length);
  const pointer = samplePointer(
    [
      { x: 106, y: 98, frame: 0 },
      { x: 92, y: 74, frame: 36 },
      { x: pointerX, y: pointerY, frame: 72, bend: 0.14 },
      { x: pointerX, y: pointerY, frame: 82, click: true },
      { x: pointerX, y: pointerY, frame: 89 },
      { x: pointerX + 2, y: pointerY + 10, frame: 106, bend: -0.07 },
    ],
    f,
  );
  const [whole, fraction] = money(cents(balance) / 100, currency, 2).split(".");
  return (
    <FinanceStage {...props}>
      <AbsoluteFill style={{ ...center, color: ink }}>
        <div
          style={{
            ...backdrop,
            background:
              props.background ??
              "linear-gradient(132deg,#e1e9e7,#f6f7f6 42%,#c9d6d3)",
          }}
        />
        <div
          style={{
            position: "relative",
            width: 1440,
            background: "white",
            padding: "60px 68px",
            borderRadius: 48,
            boxShadow: "0 45px 96px #102e2528, 0 7px 18px #1227210b",
            transform: `perspective(2200px) translate(${(1 - reveal) * 70 - 88 * focus}px, ${(1 - reveal) * 450 - 12 * focus}px) rotateY(${(1 - reveal) * 18 - 6 + 3 * focus}deg) rotateX(${10 * (1 - reveal)}deg) rotateZ(${-3 + 3 * focus}deg) scale(${0.93 + 0.26 * focus + push * 0.48})`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18,
              fontSize: fit(brand, 40, 520),
              letterSpacing: "-.045em",
              fontWeight: 560,
            }}
          >
            <svg
              width="51"
              height="51"
              viewBox="0 0 64 64"
              fill={ink}
              aria-hidden="true"
            >
              {props.logo ?? mark}
            </svg>
            {brand}
            <span
              style={{
                marginLeft: "auto",
                fontSize: fit(account, 31, 555),
                letterSpacing: "-.025em",
                color: "#53635b",
              }}
            >
              {account}
            </span>
          </div>
          <div
            style={{
              fontSize: fit(whole, 100, 1070),
              fontWeight: 580,
              letterSpacing: "-.065em",
              margin: "24px 0 44px",
            }}
          >
            {whole}
            <span
              style={{
                fontSize: 42,
                color: "#8d9895",
                letterSpacing: "-.04em",
              }}
            >
              .{fraction}
            </span>
          </div>
          {rows.map(([name, reason, status, amount], i) => {
            const v = ease(f, i * 4, 25);
            return (
              <div
                key={i}
                style={{
                  height: 135,
                  display: "grid",
                  alignItems: "center",
                  gridTemplateColumns: "95px 1fr 230px 235px",
                  borderTop: "2px solid #e8ebe9",
                  opacity: v,
                  background:
                    i === 0
                      ? `linear-gradient(90deg, transparent, color-mix(in srgb, ${accent} ${selected * 16}%, transparent) 26% 74%, transparent)`
                      : undefined,
                  transform: `translateY(${(1 - v) * 80}px)`,
                }}
              >
                <div
                  style={{
                    ...center,
                    color: i === 1 ? ink : "white",
                    background: ["#242932", accent, "#747d8d"][i],
                    width: 71,
                    height: 71,
                    borderRadius: 22,
                    fontSize: 38,
                    fontWeight: 580,
                  }}
                >
                  {Array.from(name ?? "")[0]}
                </div>
                <div>
                  <div
                    style={{
                      fontSize: fit(name, 40, 650),
                      fontWeight: 570,
                      letterSpacing: "-.035em",
                    }}
                  >
                    {name}
                  </div>
                  <div
                    style={{
                      fontSize: fit(reason, 27, 650),
                      color: "#66736e",
                      marginTop: 4,
                    }}
                  >
                    {reason}
                  </div>
                </div>
                <span
                  style={{
                    justifySelf: "center",
                    padding: i ? "14px 26px" : "14px 0",
                    width: i ? undefined : 208,
                    textAlign: "center",
                    borderRadius: 19,
                    background: i ? "#eff3f2" : focus > 0.6 ? accent : ink,
                    color: i ? "#51605a" : focus > 0.6 ? ink : "white",
                    fontSize: fit(status, 31, i ? 168 : 133),
                    fontWeight: 550,
                    transform: `scale(${1 - (i === 0 ? press * 0.08 : 0)})`,
                  }}
                >
                  {status}
                </span>
                <span
                  style={{
                    fontSize: fit(amount, 43, 222),
                    fontWeight: 540,
                    textAlign: "right",
                    letterSpacing: "-.04em",
                    color: amount.startsWith("+") ? "#127353" : ink,
                  }}
                >
                  {amount}
                </span>
              </div>
            );
          })}
          {props.showCursor !== false && (
            <ProductPointer
              x={`${pointer.x}%`}
              y={`${pointer.y}%`}
              size={52}
              age={pointer.age}
              accent={accent}
              color={ink}
              opacity={Math.min(1, f / 6) * (1 - smooth(f, 92, 12))}
            />
          )}
        </div>
      </AbsoluteFill>
    </FinanceStage>
  );
}
