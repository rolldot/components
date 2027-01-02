import {
  motionClip,
  motionEase,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { useTimeline } from "@/lib/rolldot/timeline";
import type { ChannelMixProps } from ".";
import { amountsOf, money, roundRows, three } from "./split";
import { channelMixTimeline, defaultLabels } from "./timeline";

const numbers = (input: string | readonly number[]) =>
  typeof input === "string"
    ? input.split(",").map((token) => (token.trim() ? Number(token) : NaN))
    : input;

/** The props, with the usual value wherever nothing is given. */
export const filled = (props: ChannelMixProps) => {
  const {
    inline = false,
    prefix = "$",
    title = "Revenue by channel",
    theme = "dark",
    fontFamily = "Instrument Sans",
    accent = "#ff5834",
    scale = 1,
    delay = 0,
    speed = 1,
  } = props;
  return {
    ...props,
    inline,
    previous: [...amountsOf(numbers(props.previous ?? [20000, 28000, 32000]))],
    values: [...amountsOf(numbers(props.values ?? [48000, 28800, 19200]))],
    labels: defaultLabels.map((key, i) => props.labels?.[i] ?? key),
    prefix,
    title,
    theme,
    fontFamily,
    accent,
    scale,
    delay,
    speed,
  };
};

/**
 * The flat card: what `inline` and a transparent background draw. Scenes that
 * only need the card import it from here and stay free of the soap.
 */
export function ChannelMixCard(given: ChannelMixProps) {
  const props = filled(given);
  const { inline, previous, values, labels, prefix, title, accent } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#fafafa" : "#191919"),
    background: props.background ?? (dark ? "#101010" : "#ededee"),
  });
  const timeline = useTimeline(
    channelMixTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = motionEase(
    timeline.get("distribution").progress(scene.frame),
  );
  const amounts = three(
    (i) => previous[i] + (values[i] - previous[i]) * progress,
  );
  const total = amounts.reduce((sum, n) => sum + n, 0);
  const shares = amounts.map((n) => (total ? (n / total) * 100 : 0));
  const dollars = roundRows(amounts, total);
  const percentages = roundRows(shares, total ? 100 : 0);
  const muted = dark ? "#99999f" : "#626267";
  const edge = dark ? "#ffffff18" : "#19191918";
  const surface = dark ? "#191919" : "#ffffff";
  const colors = [
    accent,
    dark ? "#dedee1" : "#38383d",
    dark ? "#696970" : "#a8a8ae",
  ];

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={600}
      designHeight={338}
    >
      <div
        style={{
          ...scene.panel,
          width: 440,
          height: 220,
          flexShrink: 0,
          padding: 24,
          borderColor: edge,
          borderRadius: 22,
          background: surface,
          boxShadow: inline
            ? "none"
            : dark
              ? "0 24px 60px #0006"
              : "0 24px 60px #0001",
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-.016em",
        }}
      >
        <div
          style={{
            ...motionClip,
            fontSize: 19,
            fontWeight: 500,
            lineHeight: "24px",
          }}
        >
          {title}
        </div>
        <div
          aria-hidden="true"
          style={{
            display: "flex",
            height: 16,
            margin: "18px 0 16px",
            borderRadius: 5,
            overflow: "hidden",
            background: edge,
          }}
        >
          {defaultLabels.map((key, i) => (
            <div
              key={key}
              style={{
                width: `${shares[i]}%`,
                background: colors[i],
                boxShadow: shares.slice(0, i).some((n) => n > 0)
                  ? `inset 2px 0 ${surface}`
                  : "none",
              }}
            />
          ))}
        </div>
        {defaultLabels.map((key, i) => (
          <div
            key={key}
            style={{
              display: "grid",
              gridTemplateColumns: "10px minmax(0, 1fr) 146px 60px",
              alignItems: "center",
              gap: 10,
              height: 32,
              fontSize: 16,
            }}
          >
            <span
              style={{ height: 10, borderRadius: 3, background: colors[i] }}
            />
            <span style={motionClip}>{labels[i]}</span>
            <span
              style={{ ...motionClip, textAlign: "right", fontWeight: 600 }}
            >
              {prefix}
              {money.format(dollars[i])}
            </span>
            <span style={{ color: muted, textAlign: "right" }}>
              {percentages[i]}%
            </span>
          </div>
        ))}
      </div>
    </ProductStage>
  );
}
