"use client";
import type { CSSProperties } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type LedgerApprovalId, ledgerApprovalTimeline } from "./timeline";

export interface LedgerApprovalProps extends ProductMotionProps {
  /** Draws only the invoice and journal, without backdrop or 3D tilt, so it sits inside your own layout. */
  inline?: boolean;
  /** Company name on the paper invoice. */
  vendor?: string;
  /** Invoice number on the paper and at the top of the journal entry. */
  invoice?: string;
  /** Invoice total, also booked as debit and credit. Clamped to 0 through 99999999.99. */
  amount?: number;
  /** Currency the amount is formatted in. */
  currency?: "USD" | "GBP" | "EUR";
  /** Account name in the debit row of the journal. */
  debit?: string;
  /** Account name in the credit row of the journal. */
  credit?: string;
  /** Moves, trims or stretches single parts: "open", "debit", "credit", "balance", "approve", "posted", "stamp". */
  timing?: Timing<LedgerApprovalId>;
}

const row: CSSProperties = { display: "flex", alignItems: "center", gap: 10 };
const center: CSSProperties = { ...row, justifyContent: "center" };
const cells: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 146px 146px",
  alignItems: "center",
  textAlign: "right",
  letterSpacing: "-.02em",
};
const teeth = Array.from(
  { length: 41 },
  (_, i) => `${100 - i * 2.5}% ${i % 2 === 0 ? 100 : 98}%`,
).join(", ");
const bars =
  "2113121231121312214321131121213211321214213121322111231212122131113232";
// The fine banknote linework is static. Only the scanning light moves.
const engraving = Array.from({ length: 36 }, (_, i) => {
  const h = i * 2.9;
  return `M-12 ${10 + h}C88 ${36 - h} 153 ${h + 90} 352 ${66 - h}`;
});
function Clip() {
  return (
    <div
      style={{
        position: "absolute",
        left: 38,
        top: -17,
        transform: "rotate(4deg)",
        filter: "drop-shadow(3px 4px 2px #15181b54)",
      }}
    >
      <svg
        width="32"
        height="90"
        viewBox="0 0 32 90"
        fill="none"
        strokeLinecap="round"
        style={{
          // In the line, also where Tailwind makes every symbol a block.
          display: "inline",
          verticalAlign: "baseline",
        }}
      >
        <path
          d="M25 14V67A10 10 0 0 1 5 67V15C5 1 29 1 29 16V19"
          stroke="#474a49"
          strokeWidth="5"
        />
        <path
          d="M24 13V66A10 10 0 0 1 4 66V14C4 0 28 0 28 15V18"
          stroke="#b6bec2"
          strokeWidth="3.3"
        />
        <path
          d="M23 14V66A10 10 0 0 1 3 66V14C3 0 27 0 27 15V18"
          stroke="#fff"
          strokeWidth="1.25"
        />
      </svg>
    </div>
  );
}

function Invoice({
  vendor,
  invoice,
  value,
  open,
  stamp,
}: {
  vendor: string;
  invoice: string;
  value: string;
  open: number;
  stamp: number;
}) {
  return (
    <div
      style={{
        position: "absolute",
        width: 328,
        height: 400,
        filter: "drop-shadow(0 18px 22px #02101060)",
        transform: `translateX(${341 * (1 - open)}px) rotate(${-4 * open}deg) scale(${1.15 - 0.15 * open})`,
      }}
    >
      {[1, 2].map((n) => (
        <div
          key={n}
          style={{
            position: "absolute",
            inset: "4px",
            background: "linear-gradient(100deg,#b4b8aa,#f8f8ef,#babbb2)",
            borderRadius: "8px 8px 0 0",
            boxShadow: "0 7px 15px #101e2233",
            transform: `rotate(${(3 - n) * (3 + open * 2)}deg) translateY(${(3 - n) * 6}px)`,
          }}
        />
      ))}
      <div
        style={{
          position: "relative",
          boxSizing: "border-box",
          height: "100%",
          clipPath: `polygon(0 0,100% 0,${teeth})`,
          background:
            "linear-gradient(172deg,transparent 52%,#202e2a09 54%,#fff5 55%,transparent 62%),repeating-linear-gradient(176deg,#52554e05 0px, transparent .9px,transparent 2.4px),linear-gradient(100deg,#e1e3dd,#fcfdf7 12%,#f4f4ed 71%,#e0e1db 94%,#f9faf3)",
          padding: "36px 29px",
          color: "#192622",
          borderRadius: "10px 10px 0 0",
          textAlign: "center",
        }}
      >
        <svg
          width="328"
          height="104"
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            color: "#164d43",
            opacity: 0.18,
          }}
        >
          {engraving.map((d) => (
            <path
              key={d}
              d={d}
              stroke="currentColor"
              strokeWidth=".8"
              fill="none"
            />
          ))}
        </svg>
        <svg
          aria-hidden="true"
          width="56"
          height="46"
          viewBox="0 0 56 46"
          style={{ display: "block", margin: "0 auto" }}
        >
          <path
            fill="currentColor"
            d="M1 43 23 3h12L13 43Zm17 0 19-35 6 11-13 24Zm17 0 10-19 10 19Z"
          />
        </svg>
        <div
          style={{
            ...motionClip,
            fontSize: 30,
            fontWeight: 700,
            margin: "10px 0 4px",
          }}
        >
          {vendor}
        </div>
        <div
          style={{
            ...motionClip,
            fontSize: 17,
            fontFamily: "Menlo,monospace",
            letterSpacing: ".025em",
            color: "#505b54",
          }}
        >
          {invoice}
        </div>
        <div
          style={{ margin: "23px 0 20px", borderTop: "2px dashed #19262242" }}
        />
        <div style={{ color: "#616860", fontSize: 18, letterSpacing: 0 }}>
          Invoice total
        </div>
        <div
          style={{
            lineHeight: "72px",
            fontSize: Math.min(50, 425 / value.length),
            letterSpacing: "-.055em",
            fontWeight: 600,
          }}
        >
          {value}
        </div>
        <div
          style={{
            ...center,
            height: 44,
            marginTop: 16,
            opacity: 1 - stamp,
            gap: 0,
          }}
        >
          {Array.from(bars, (width, i) => (
            <div
              key={`bar-${i}`}
              style={{
                width: Number(width) * 1.8,
                height: "100%",
                background: i % 2 ? "transparent" : "#29312c",
              }}
            />
          ))}
        </div>
        <div
          style={{
            position: "absolute",
            top: 302,
            left: 65,
            width: 198,
            boxSizing: "border-box",
            borderRadius: 6,
            border: "3px solid",
            outline: "1px solid",
            outlineOffset: 4,
            maskImage:
              "repeating-linear-gradient(8deg,#000 0px,#000 2.4px,#0008 3.1px,#000 3.7px)",
            color: "#13744f",
            fontSize: 25,
            lineHeight: "45px",
            letterSpacing: ".09em",
            fontWeight: 700,
            opacity: stamp,
            transform: `rotate(-6deg) scale(${1.5 - 0.5 * stamp})`,
          }}
        >
          APPROVED
        </div>
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            height: 74,
            borderBottom: "2px solid #53eda4",
            background: "linear-gradient(transparent,#46d9ad36)",
            top: open * 405 - 73,
            opacity: Math.sin(Math.PI * open),
          }}
        />
      </div>
      <Clip />
    </div>
  );
}

function Check({ progress }: { progress: number }) {
  return (
    <svg
      aria-hidden="true"
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" opacity=".65" />
      <path
        d="m7.5 12 3 3 6-6"
        pathLength="1"
        strokeDasharray="1"
        strokeDashoffset={1 - progress}
      />
    </svg>
  );
}

export function LedgerApproval(props: LedgerApprovalProps) {
  const {
    inline = false,
    vendor = "Alto Works",
    invoice = "INV-2804",
    amount = 4860,
    currency = "USD",
    debit = "Studio rent",
    credit = "Accounts payable",
    accent = "#b6efa1",
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    background:
      props.background ??
      (dark
        ? "linear-gradient(127deg,#102524,#23463e 26%,#0f2725 47%,#071813 75%,#15332b)"
        : "linear-gradient(124deg,#c1d5cd,#eef5f1,#bdcfc9)"),
    ink: props.ink ?? (dark ? "#f5f8f6" : "#15251e"),
  });
  const { frame, edge } = scene;
  const timeline = useTimeline(
    ledgerApprovalTimeline,
    props,
    scene.length,
    props.timing,
  );
  const ease = (id: LedgerApprovalId) =>
    motionEase(timeline.get(id).progress(frame));
  const open = ease("open"),
    ready = ease("balance"),
    posted = ease("posted");
  const reveal = motionEase((open - 0.25) / 0.75);
  const { start, end, length } = timeline.get("approve");
  const tip = { x: 521, y: 305 };
  const cursor = samplePointer(
    [
      { frame: start, x: 638, y: 380 },
      { frame: start + length * 0.78, ...tip, bend: 0.14 },
      { frame: end, ...tip, click: true },
    ],
    frame,
  );
  const press =
    motionEase((cursor.age + 4) / 4) * (1 - motionEase(cursor.age / 7));
  const muted = dark ? "#a8b6b0" : "#596963";
  const success = dark ? "#b6efa1" : "#13744f";
  const value = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(
    Math.max(0, Math.min(99999999.99, Number.isFinite(amount) ? amount : 0)),
  );
  const rows = [
    { name: debit, progress: ease("debit"), side: "debit" },
    { name: credit, progress: ease("credit"), side: "credit" },
  ];

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={1220}
      designHeight={680}
    >
      {!inline && props.background === undefined && (
        <div
          style={{
            position: "absolute",
            width: 2200,
            height: 2150,
            pointerEvents: "none",
            transform: `rotate(24deg) translateX(${-74 * open + 24 * posted}px)`,
            background:
              "repeating-linear-gradient(90deg,transparent 0px,transparent 140px,#04191120 174px,#0219122a 250px,transparent 320px)",
          }}
        />
      )}
      <div
        style={{
          position: "relative",
          transform: inline
            ? undefined
            : `perspective(2200px) rotateY(${-12 * (1 - open) + 5 * (ready - posted)}deg) rotateX(${8 - 6 * open}deg) scale(${1.14 - 0.155 * open + 0.054 * (ready - posted)}) translateX(${-5 * (ready - posted)}px)`,
          width: 1010,
          height: 400,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <svg
          aria-hidden="true"
          width="62"
          height="22"
          viewBox="0 0 62 22"
          style={{ position: "absolute", left: 340, top: 189, opacity: reveal }}
          fill="none"
          stroke={muted}
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M2 11H58" strokeDasharray="3 6" />
          <path d="m50 3 8 8-8 8" />
        </svg>

        <div
          style={{
            ...scene.panel,
            position: "absolute",
            right: 0,
            top: 23,
            width: 596,
            height: 354,
            padding: "0 28px",
            borderRadius: 22,
            background: dark
              ? "linear-gradient(142deg,#293e39,#182c28 53%,#12211f)"
              : "linear-gradient(140deg,#fff,#f8fdfb)",
            border: dark ? "1px solid #edfff533" : "1px solid #fff",
            boxShadow:
              "0 30px 60px -15px #021f1770,0 6px 12px #020e1220,0 0 0 6px #ffffff10,inset 0 1px #ffffff2a",
            opacity: reveal,
            transform: `translateX(${-90 * (1 - reveal)}px) scale(${0.92 + 0.08 * reveal})`,
          }}
        >
          <div
            style={{
              ...row,
              height: 82,
              fontSize: 27,
              fontWeight: 600,
              gap: 14,
            }}
          >
            <svg
              aria-hidden="true"
              width="27"
              height="27"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 22a2 2 0 0 1-2-2V5a3 3 0 0 1 3-3h14v16H5a2 2 0 0 0 0 4h15M8 2v16M12 7h4M18 18v4" />
            </svg>
            Journal entry
            <span
              style={{
                ...motionClip,
                marginLeft: "auto",
                fontSize: 17,
                fontWeight: 500,
                letterSpacing: ".025em",
                color: muted,
                maxWidth: 207,
                padding: "7px 10px",
                borderRadius: 8,
                border: `1px solid ${edge}`,
                fontFamily: "Menlo,monospace",
              }}
            >
              {invoice}
            </span>
          </div>
          <div
            style={{
              ...cells,
              color: muted,
              fontSize: 17,
              height: 42,
              borderBottom: `1px solid ${edge}`,
            }}
          >
            <span style={{ textAlign: "left" }}>Account</span>
            <span>Debit</span>
            <span>Credit</span>
          </div>
          {rows.map(({ name, progress, side }) => (
            <div
              key={side}
              style={{
                ...cells,
                height: 64,
                borderBottom: `1px solid ${edge}`,
                fontSize: Math.min(21, 224 / value.length),
                fontWeight: 600,
              }}
            >
              <div
                style={{
                  ...motionClip,
                  paddingRight: 12,
                  textAlign: "left",
                  fontSize: 19,
                  fontWeight: 500,
                  opacity: progress,
                  transform: `translateX(${-12 * (1 - progress)}px)`,
                }}
              >
                <svg
                  aria-hidden="true"
                  width="26"
                  height="26"
                  viewBox="0 0 26 26"
                  style={{
                    // In the line, also where Tailwind makes every symbol a block.
                    display: "inline",
                    verticalAlign: "middle",
                    marginRight: 9,
                  }}
                >
                  <rect
                    width="26"
                    height="26"
                    rx="8"
                    fill={side === "debit" ? "#87c6ff" : "#80dca1"}
                    opacity=".17"
                  />
                  <path
                    fill="none"
                    stroke={
                      side === "debit"
                        ? dark
                          ? "#a8d7ff"
                          : "#315398"
                        : success
                    }
                    strokeWidth="1.8"
                    d="M7 13h12m-5-5 5 5-5 5"
                    transform={
                      side === "debit"
                        ? "rotate(45 13 13)"
                        : "rotate(-135 13 13)"
                    }
                  />
                </svg>
                {name}
              </div>
              {["debit", "credit"].map((column) => (
                <div
                  key={column}
                  style={{
                    opacity: progress,
                    color: column === side ? "inherit" : muted,
                    transform: `translateY(${12 * (1 - progress)}px)`,
                  }}
                >
                  {column === side ? value : "–"}
                </div>
              ))}
            </div>
          ))}
          <div
            style={{
              ...row,
              height: 100,
              justifyContent: "space-between",
              fontSize: 20,
              fontWeight: 600,
              opacity: ready,
              transform: `translateY(${8 * (1 - ready)}px)`,
            }}
          >
            <div style={{ ...row, color: muted }}>
              <Check progress={ready} />
              Balanced
            </div>
            <div
              style={{
                position: "relative",
                width: 230,
                height: 52,
                transform: `scale(${1 - 0.055 * press})`,
              }}
            >
              <div
                style={{
                  ...center,
                  position: "absolute",
                  inset: 0,
                  borderRadius: 12,
                  background: `linear-gradient(173deg,#ffffff4a,transparent 60%),${accent}`,
                  boxShadow:
                    "inset 0 1px 0 #ffffffbf,inset 0 -2px 2px #12192323,0 4px 8px #0001",
                  color: "#101e16",
                  opacity: 1 - motionEase(posted * 1.65),
                }}
              >
                Approve &amp; post
                <svg
                  aria-hidden="true"
                  width="23"
                  height="23"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 12h16m-7-7 7 7-7 7" />
                </svg>
              </div>
              <div
                style={{
                  ...center,
                  position: "absolute",
                  inset: 0,
                  color: success,
                  background: dark ? "#b6efa114" : "#15804f12",
                  borderRadius: 12,
                  opacity: motionEase((posted - 0.35) / 0.65),
                  transform: `translateY(${8 * (1 - posted)}px)`,
                }}
              >
                <Check progress={posted} />
                Posted to ledger
              </div>
            </div>
          </div>
          <ProductPointer
            {...cursor}
            size={38}
            accent={accent}
            opacity={motionEase((frame - start) / 6) * (1 - posted)}
          />
        </div>
        <Invoice {...{ vendor, invoice, value, open }} stamp={ease("stamp")} />
      </div>
    </ProductStage>
  );
}
