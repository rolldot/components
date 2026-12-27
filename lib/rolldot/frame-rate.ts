import { useCallback, useMemo } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";

/**
 * The one frame rate every component in the library is authored against.
 * A timing of "12" always means 12/30 of a second, whatever the composition
 * runs at.
 */
export const SCENE_FPS = 30;

/**
 * The current position on the 30 fps scene clock.
 *
 * Above 30 fps the result is fractional on purpose: a 60 fps composition gets
 * its extra frames as in-between values, so motion gains smoothness instead of
 * running at double speed.
 */
export function useSceneFrame(): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (frame * SCENE_FPS) / fps;
}

/**
 * Remotion's video config as a 30 fps scene sees it.
 *
 * The duration is deliberately left unrounded. It is a length on the scene
 * clock, not a frame index handed back to Remotion, and rounding would make
 * the last scene frame drift away from the real end of the composition at
 * rates that do not divide evenly into 30.
 */
export function useSceneConfig(): ReturnType<typeof useVideoConfig> {
  const config = useVideoConfig();
  // Keyed on the config object itself, so callers can safely list the
  // result in their own dependency arrays.
  return useMemo(
    () => ({
      ...config,
      fps: SCENE_FPS,
      durationInFrames: (config.durationInFrames * SCENE_FPS) / config.fps,
    }),
    [config],
  );
}

/**
 * Converter for handing scene timings back to Remotion.
 *
 * Remotion rejects fractional values in places such as `<Sequence from>`, so
 * this is the only direction that rounds.
 */
export function useCompositionFrames(): (sceneFrames: number) => number {
  const { fps } = useVideoConfig();
  return useCallback(
    (sceneFrames: number) => Math.round((sceneFrames * fps) / SCENE_FPS),
    [fps],
  );
}

/**
 * Converter for reading a length given in the composition's own frames on the
 * scene clock. Nothing is rounded, because scene frames may be fractional.
 */
export function useSceneFrameCount(): (compositionFrames: number) => number {
  const { fps } = useVideoConfig();
  return useCallback(
    (compositionFrames: number) => (compositionFrames * SCENE_FPS) / fps,
    [fps],
  );
}
