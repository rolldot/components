"use client";
import { AbsoluteFill } from "remotion";
import { MetricPulse } from "@/components/rolldot/metric-pulse";
import {
  backdrop,
  type CommerceProps,
  CommerceStage,
  center,
  ease,
  fit,
  gray,
  ink,
  Logo,
  money,
  type PriceProps,
  paper,
  row,
  type StoreBrand,
  shadow,
  smooth,
  useCommerceFrame,
} from "@/lib/rolldot/commerce-scene";
import { motionEase } from "@/lib/rolldot/product-motion";
import { type SalesOverviewId, salesOverviewTimeline } from "./timeline";
export interface SalesOverviewProps
  extends CommerceProps<SalesOverviewId>,
    StoreBrand,
    PriceProps {
  /** Seven order counts, Monday to Sunday (list or comma-separated). Limited to 0 to 99999, invalid is 0. */
  dailyOrders?: string | readonly number[];
  /** Last week's order total, limited to 0 to 99999. Revenue and order counts start from this value. */
  previousOrders?: number;
}
function sceneProps(props: SalesOverviewProps) {
  const {
    brand = "Bodeca",
    price = 249,
    currency = "USD",
    dailyOrders = "8,13,16,12,21,24,34",
    previousOrders = 96,
    accent = "#304fff",
    fontFamily = "Instrument Sans",
    ...rest
  } = props;
  return {
    ...rest,
    brand,
    price,
    currency,
    dailyOrders,
    previousOrders,
    accent,
    fontFamily,
  };
}
type Shop = ReturnType<typeof sceneProps>;
export function SalesOverview(props: SalesOverviewProps) {
  const p = sceneProps(props);
  const { f, offset } = useCommerceFrame(props, salesOverviewTimeline);
  return (
    <CommerceStage fontFamily={p.fontFamily} scale={props.scale}>
      {<Revenue p={p} f={f} offset={offset} />}
    </CommerceStage>
  );
}
export function weeklyOrders(raw: string | readonly number[]) {
  const rows =
    typeof raw === "string"
      ? raw.split(",").map((x) => (x.trim() ? Number(x) : NaN))
      : [...raw];
  return Array.from({ length: 7 }, (_, i) =>
    Number.isFinite(rows[i])
      ? Math.round(Math.min(99999, Math.max(0, rows[i])))
      : 0,
  );
}
function Revenue({ p, f, offset }: { p: Shop; f: number; offset: number }) {
  const enter = ease(f, -3, 54),
    slow = smooth(f, 12, 130);
  const units = weeklyOrders(p.dailyOrders);
  const count = units.reduce((a, b) => a + b);
  const previous = Number.isFinite(p.previousOrders)
    ? Math.round(Math.max(0, Math.min(p.previousOrders, 99999)))
    : 0;
  const orders = Math.round(previous + (count - previous) * motionEase(f / 87));
  return (
    <AbsoluteFill style={center}>
      <div style={{ ...backdrop, background: p.background ?? paper }} />
      <div
        style={{
          width: 1584,
          height: 810,
          borderRadius: 44,
          background: "white",
          padding: "60px 79px",
          boxShadow: shadow,
          transform: `perspective(3900px) translate(${280 * (1 - enter)}px,${120 * (1 - enter)}px) rotateY(${-16 + 17 * enter + 3 * slow}deg) rotateX(${13 - 11 * enter}deg) scale(${0.9 + 0.15 * enter + 0.05 * slow})`,
        }}
      >
        <div
          style={{
            ...row,
            paddingBottom: 43,
            borderBottom: "2px solid #15162313",
          }}
        >
          <Logo p={p} size={47} />
          <div style={{ fontSize: 32, color: gray }}>
            {"Sales overview\u3000 /\u3000 Last 7 days"}
          </div>
        </div>
        <div style={{ ...row, marginTop: 65 }}>
          <div style={{ width: 603 }}>
            <div
              style={{
                fontSize: 36,
                fontWeight: 510,
                letterSpacing: "-.038em",
                color: gray,
              }}
            >
              Total revenue
            </div>
            <div
              style={{
                fontSize: fit(money(p, Math.max(count, previous)), 121, 595),
                letterSpacing: "-.072em",
                fontWeight: 600,
                marginTop: 12,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {money(p, orders)}
            </div>
            <div style={{ marginTop: 31, height: 308 }}>
              <MetricPulse
                delay={offset}
                inline
                theme="light"
                fontFamily={p.fontFamily}
                accent={p.accent}
                scale={1.36}
                largeHeader
                label="Orders vs. last week"
                from={previous}
                to={count}
                prefix=""
                values={units}
                duration={87}
              />
            </div>
          </div>
          <div
            style={{
              position: "relative",
              height: 491,
              width: 745,
              display: "flex",
              gap: 25,
              alignItems: "end",
              background:
                "repeating-linear-gradient(0deg,#edf0f5 0px,#edf0f5 2px,transparent 2px,transparent 98px)",
            }}
          >
            {units.map((v, i) => (
              <div
                key={i}
                style={{
                  width: 85,
                  height:
                    v * (374 / Math.max(1, ...units)) * ease(f, 1 + i * 7, 47),
                  position: "relative",
                  borderRadius: "17px 17px 0 0",
                  background: p.accent,
                  backgroundImage:
                    i === 6 ? "none" : "linear-gradient(#fffd,#fffa)",
                }}
              >
                <span
                  style={{
                    fontSize: 26,
                    position: "absolute",
                    top: "100%",
                    left: "50%",
                    transform: "translateX(-50%)",
                    marginTop: 19,
                    color: gray,
                  }}
                >
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]}
                </span>
                {i === 6 && (
                  <div
                    style={{
                      position: "absolute",
                      top: -85,
                      right: -34,
                      padding: "15px 25px",
                      borderRadius: 20,
                      background: ink,
                      color: "white",
                      fontWeight: 540,
                      fontSize: fit(money(p, v), 31, 208),
                      opacity: ease(f, 78, 17),
                    }}
                  >
                    {money(p, v)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
}
