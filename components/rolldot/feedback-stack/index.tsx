"use client";
import {
  FoldAvatar,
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
  type FeedbackStackId,
  feedbackStackDefaults,
  feedbackStackTimeline,
} from "./timeline";

export interface FeedbackStackProps extends FoldSceneProps {
  /** Headline above the cards, where `{count}` becomes the number of reports and "Three reports." is rewritten to match it. */
  title?: string;
  /** Message texts, one card each, up to five, and an empty list shows one example card. */
  reports?: string[];
  /** Sender names on the cards and their avatar initials, matched to reports by position. Missing names are filled in. */
  people?: string[];
  /** Source label after each sender name, matched to reports by position. A missing entry shows only the name. */
  channels?: string[];
  /** Short time text on the right of each card, matched to reports by position. A missing entry shows nothing. */
  times?: string[];
  /** Folds the cards into a tight stack after all of them have arrived. */
  collapse?: boolean;
  /** Moves, trims or stretches single parts: "heading", "card:0", "card:1" and so on, "fold". */
  timing?: Timing<FeedbackStackId>;
}

export function FeedbackStack(props: FeedbackStackProps) {
  const scene = useFoldScene({ theme: "light", ...props });
  const { frame, length, glide } = scene;
  const tl = useTimeline(feedbackStackTimeline, props, length, props.timing);
  const reports = props.reports?.length
    ? props.reports.slice(0, 5)
    : feedbackStackDefaults.slice(0, props.reports ? 1 : undefined);
  const n = reports.length;
  const {
    people = foldPeople,
    channels = ["Email", "Chat", "Feedback"],
    times = ["2m", "4m", "7m"],
    collapse = true,
  } = props;
  const title =
    props.title === undefined || props.title === "Three reports."
      ? n === 3
        ? "Three reports."
        : n === 1
          ? "One report."
          : `${n} reports.`
      : props.title.replace(/\{count\}/g, String(n));
  const reveal = tl.get("heading").progress(frame);
  const fold = collapse ? foldEase(tl.get("fold").progress(frame)) : 0;
  const gap = n > 4 ? 101 : 118;
  // Leave each trailing edge visible even after scaling the back cards.
  const stackStep = n > 3 ? 17 : 22;
  return (
    <FoldStage scene={scene}>
      <div
        style={{
          width: 830,
          perspective: 1600,
          transform: `scale(${0.97 + 0.03 * reveal})${glide(reveal < 1)}`,
        }}
      >
        <div
          style={{
            ...foldClip,
            textAlign: "center",
            fontWeight: 600,
            fontSize: Math.min(86, 1600 / Math.max(1, title.length)),
            letterSpacing: "-.055em",
            wordSpacing: ".035em",
            marginBottom: n > 3 ? 31 : 58,
            opacity: 1 - (1 - reveal) ** 3,
            transform: `translateY(${(1 - foldPop(reveal)) * 46 + (fold * (gap - stackStep) * (n - 1)) / 2}px)`,
          }}
        >
          {title}
        </div>
        <div style={{ height: gap * n, position: "relative" }}>
          {reports.map((message, i) => {
            const name = people[i] || foldPeople[i];
            const p = tl.get(`card:${i}`).progress(frame);
            const lift = foldPop(p);
            const dx = (i - (n - 1) / 2) * 29;
            const y = (i - (n - 1) / 2) * (gap - stackStep);
            return (
              <div
                key={i}
                style={{
                  ...scene.panel,
                  position: "absolute",
                  left: 52,
                  right: 52,
                  height: gap - 16,
                  top: gap * i,
                  zIndex: n - i,
                  display: "flex",
                  alignItems: "center",
                  gap: 19,
                  padding: "0 30px",
                  opacity: Math.min(1, p * 4),
                  transformOrigin: "50% 20%",
                  transform: `translate3d(${dx * (1 - fold) - 65 * (1 - lift)}px,${45 * (1 - lift) - y * fold}px,0) rotateX(${-32 * (1 - lift) + Math.sin(fold * Math.PI) * 23}deg) rotate(${(i % 2 ? 1 : -1) * 0.6 * (1 - fold)}deg) scale(${0.94 + 0.06 * lift - 0.048 * i * fold})${glide(p < 1 || (fold > 0 && fold < 1))}`,
                }}
              >
                <FoldAvatar index={i} name={name} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      ...foldClip,
                      color: scene.muted,
                      fontSize: 18,
                      marginBottom: 5,
                      fontWeight: 500,
                      letterSpacing: "-.025em",
                    }}
                  >
                    {name}
                    {channels[i] && `\u3000·\u3000${channels[i]}`}
                  </div>
                  <div
                    style={{
                      ...foldClip,
                      fontSize: 25,
                      letterSpacing: "-.04em",
                      fontWeight: 500,
                    }}
                  >
                    {message}
                  </div>
                </div>
                <div
                  style={{
                    ...foldClip,
                    fontSize: 17,
                    color: scene.muted,
                    maxWidth: 78,
                  }}
                >
                  {times[i]}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </FoldStage>
  );
}
