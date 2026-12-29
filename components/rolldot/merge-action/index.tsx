"use client";
import {
  FoldAvatar,
  FoldCheck,
  type FoldSceneProps,
  FoldStage,
  foldClip,
  foldEase,
  foldPeople,
  foldPop,
  useFoldScene,
} from "@/lib/rolldot/fold-scene";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type MergeActionId,
  mergeActionDefaults,
  mergeActionTimeline,
} from "./timeline";

export interface MergeActionProps extends FoldSceneProps {
  /** Heading above the list of reports. It fades out during the merge. */
  title?: string;
  /** Report texts, one row each, checked and merged into one issue. Up to five, and an empty list shows one. */
  reports?: string[];
  /** Names in the rows and avatar initials, matched to reports by position. Missing names are filled in. */
  people?: string[];
  /** Button text, where `{count}` is the number of reports. With one report, "Merge `{count}` reports" reads "Merge report". */
  action?: string;
  /** Title of the new issue that replaces the list after the click. Long titles get smaller. */
  result?: string;
  /** Issue ID shown above the new issue title. */
  issue?: string;
  /** Moves, trims or stretches single parts: "inbox", "row:0", "row:1" and so on, "pointer", "merge". */
  timing?: Timing<MergeActionId>;
}

export function MergeAction(props: MergeActionProps) {
  const scene = useFoldScene(props);
  const { frame, length, glide } = scene;
  const tl = useTimeline(mergeActionTimeline, props, length, props.timing);
  const reports = props.reports?.length
    ? props.reports.slice(0, 5)
    : mergeActionDefaults.slice(0, props.reports ? 1 : undefined);
  const n = reports.length;
  const {
    title = "Customer reports",
    action,
    result = "Checkout freezes in Safari",
    issue = "FLD-248",
    people = foldPeople,
  } = props;
  const label = (
    n === 1 && (!action || action === "Merge {count} reports")
      ? "Merge report"
      : (action ?? "Merge {count} reports")
  ).replace(/\{count\}/g, String(n));
  const enter = tl.get("inbox").progress(frame);
  const cursor = tl.get("pointer").progress(frame);
  const progress = tl.get("merge").progress(frame);
  // Release the click first, then fold the rows into the new issue.
  const controls = 1 - foldEase(Math.min(1, progress / 0.24));
  const merge = foldEase(Math.max(0, (progress - 0.24) / 0.76));
  const rows = 1 - foldEase(Math.min(1, merge / 0.56));
  const issueReveal = foldEase(Math.max(0, (merge - 0.42) / 0.58));
  const press =
    Math.max(0, 1 - Math.abs(1 - cursor) * 6) * Math.max(0, 1 - progress * 6);
  const rowH = n === 5 ? 72 : 83;
  const rowCenter = (index: number) =>
    30 + 38 + 19 + rowH * index + (rowH - 9) / 2;
  const gather = foldEase(Math.max(0, Math.min(1, (progress - 0.32) / 0.4)));
  const h = 195 + n * rowH;
  const { accent, dark, muted, panel, line } = scene;
  const selected = reports.filter(
    (_, i) => tl.get(`row:${i}`).progress(frame) > 0.35,
  ).length;
  return (
    <FoldStage scene={scene} warm>
      <div
        style={{
          ...panel,
          position: "relative",
          width: 870,
          height: h + (260 - h) * merge,
          opacity: Math.min(1, enter * 4),
          transform: `perspective(2200px) translateY(${(1 - foldPop(enter)) * 105}px) rotateY(${-9 * (1 - cursor) + 3 * merge}deg) rotateZ(${-3 * (1 - cursor)}deg) scale(${0.94 + 0.06 * enter + 0.07 * cursor - 0.07 * merge})${glide(enter < 1 || (cursor > 0 && cursor < 1) || (merge > 0 && merge < 1))}`,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: "30px 35px",
            opacity: rows,
          }}
        >
          <div
            style={{
              ...foldClip,
              fontSize: 31,
              lineHeight: "38px",
              letterSpacing: "-.045em",
              fontWeight: 600,
              marginBottom: 19,
              opacity: controls,
            }}
          >
            {title}
          </div>
          {reports.map((message, i) => {
            const name = people[i] || foldPeople[i];
            const p = tl.get(`row:${i}`).progress(frame);
            return (
              <div
                key={i}
                style={{
                  ...panel,
                  boxShadow: "none",
                  borderRadius: 13,
                  display: "flex",
                  alignItems: "center",
                  gap: 17,
                  height: rowH - 9,
                  marginBottom: 9,
                  padding: "0 21px",
                  background: dark ? "#ffffff09" : "#fff",
                  border: `1px solid ${p > 0.35 ? accent : line}`,
                  transform: `translateY(${(130 - rowCenter(i)) * merge}px) scaleY(${1 - merge})`,
                }}
              >
                <div
                  style={{
                    width: 23,
                    height: 23,
                    boxSizing: "border-box",
                    borderRadius: 7,
                    display: "grid",
                    placeItems: "center",
                    border: `2px solid ${p > 0.35 ? accent : muted}`,
                    background: p > 0.35 ? accent : "transparent",
                    transform: `scale(${1 + 0.22 * Math.sin(Math.PI * p)})`,
                    color: "white",
                  }}
                >
                  {p > 0.35 && <FoldCheck />}
                </div>
                <div style={{ flex: "0 0 43px" }} />
                <span
                  style={{
                    ...foldClip,
                    width: 144,
                    fontSize: 20,
                    color: muted,
                    letterSpacing: "-.03em",
                  }}
                >
                  {name}
                </span>
                <span
                  style={{
                    ...foldClip,
                    flex: 1,
                    fontSize: 23,
                    letterSpacing: "-.035em",
                  }}
                >
                  {message}
                </span>
              </div>
            );
          })}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: 20,
              opacity: controls,
            }}
          >
            <span
              style={{ fontSize: 21, color: muted, letterSpacing: "-.025em" }}
            >
              {selected} selected
            </span>
            <div style={{ position: "relative" }}>
              <div
                style={{
                  ...foldClip,
                  maxWidth: 520,
                  background: accent,
                  color: "white",
                  fontSize: 23,
                  padding: "15px 25px",
                  fontWeight: 600,
                  letterSpacing: "-.035em",
                  borderRadius: 14,
                  opacity: selected === n ? 1 : 0.5,
                  transform: `scale(${1 - 0.07 * press})`,
                  boxShadow: "inset 0 1px 2px #fff5,0 6px 16px #0002",
                }}
              >
                {label}
              </div>
              <svg
                width="51"
                height="55"
                viewBox="0 0 40 44"
                style={{
                  position: "absolute",
                  bottom: -13,
                  right: -24,
                  filter: "drop-shadow(0 3px 4px #0006)",
                  transformOrigin: "5px 5px",
                  opacity: Math.min(1, cursor * 5),
                  transform: `translate(${130 * (1 - foldEase(cursor))}px,${110 * (1 - foldEase(cursor)) - 30 * Math.sin(cursor * Math.PI)}px) scale(${1 - 0.2 * press})`,
                }}
              >
                <path
                  d="M5 4L34 23L21 25L14 38Z"
                  stroke="#111"
                  strokeWidth="2"
                  fill="white"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            inset: 40,
            opacity: issueReveal,
            transform: `translateY(${(1 - issueReveal) * 6}px)`,
          }}
        >
          <div
            style={{
              ...foldClip,
              color: muted,
              fontSize: 20,
              lineHeight: "24px",
              letterSpacing: ".025em",
            }}
          >
            {issue}
          </div>
          <div
            style={{
              ...foldClip,
              margin: "15px 0 24px",
              lineHeight: "56px",
              fontSize: Math.min(48, 1540 / Math.max(1, result.length)),
              fontWeight: 600,
              letterSpacing: "-.055em",
            }}
          >
            {result}
          </div>
          <div
            style={{
              fontSize: 22,
              lineHeight: "47px",
              paddingLeft: 38 * n + 27,
              color: muted,
            }}
          >
            {n} linked {n === 1 ? "report" : "reports"}
          </div>
        </div>
        {/* Each avatar travels from its row to the linked reports. */}
        {reports.map((_, i) => {
          const x = 35 + 1 + 21 + 23 + 17;
          const y = rowCenter(i) - 43 / 2;
          const endX = 40 + i * 38;
          const endY = 40 + 24 + 15 + 56 + 24;
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: x,
                top: y,
                transformOrigin: "top left",
                transform: `translate(${(endX - x) * gather}px, ${(endY - y) * gather}px) scale(${1 + (4 / 43) * gather})`,
              }}
            >
              <FoldAvatar
                name={people[i] || foldPeople[i]}
                index={i}
                size={43}
              />
            </div>
          );
        })}
      </div>
    </FoldStage>
  );
}
