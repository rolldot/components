---
name: remotion-product-video
description: Use when making a product demo, launch video, feature announcement, changelog clip or animated UI scene with Remotion or React. Also when a video should show an app window, cursor click, dashboard, terminal run, code change, camera move over a real interface or a logo ending, and when @rolldot components or templates are mentioned.
license: MIT
---

# Remotion product video

[Rolldot](https://rolldot.dev) has 91 Remotion components and 9 complete films for software videos. They are free, MIT-licensed and arrive as React source. No account or API key.

It covers interfaces in motion. For captions, voiceover, maps or talking-head footage, use the [Remotion skills](https://www.remotion.dev/docs/agents/skills) instead.

## Pick a route

| The brief | Route |
| --- | --- |
| A complete film, own name and copy, no fixed storyboard | **Template.** Pick one below, download `https://rolldot.dev/templates/<id>.zip`, follow its `README.md` |
| Specific scenes, a fixed length, or an existing Remotion project | **Components.** Steps below |
| The user's own React interface should be on screen | **Components**, with that interface as children of `product-window` or `camera-move` |
| Only screenshots exist | **Components:** `screenshot-move` for one, `screenshot-walk` for several |

| Template `<id>` | Made for | Length |
| --- | --- | --- |
| `orbit-team` | B2B SaaS | 36 s |
| `ostway` | Mobile app | 32 s |
| `bodeca` | E-commerce | 34 s |
| `rill` | Business banking | 32 s |
| `aster` | AI research assistant | 36 s |
| `vela` | SaaS launch film | 36 s |
| `plenra` | Product launch | 13 s |
| `fennock` | Feature reveal | 12.5 s |
| `monthra` | Data story | 13 s |

Watch them at https://rolldot.dev/templates. With the MCP server `https://rolldot.dev/mcp` connected, `create_product_video` fills one from a brief.

## Settle these before building

Product name, the one action to show, exact on-screen text, accent color, length, format. Ask once for what is missing. If nobody can answer, choose, and list every line of copy you invented in your final message.

## Template, step by step

1. Unzip, run `npm install`, set brand, lines and accent in `src/settings.json`.
2. The shots hold more sample text than the settings: people, file names, a partner app, the logo. Find it with `grep -rnE "<old brand>|<old names>" src` and replace it in the shot files.
3. Colors other than the accent are in the shot files too.
4. Look at one still per shot, at rest and at each click. Then `npm run render`.
5. Tell the user which features the film now implies, and that the music is AI-generated.

## Components, step by step

1. **Choose** from https://rolldot.dev/llms-components.txt. One table: what each looks like, when to avoid it, its length. Skip `llms-full.txt`, it is over 300 KB.
2. **Read** `https://rolldot.dev/docs/<section>/<name>.md` for each one you chose. Take props from there, never from memory. The exported `...Props` type in the installed file lists every one.
3. **Set up** the `@/` alias and a `components.json` as in https://rolldot.dev/docs/getting-started/installation.md, unless the project has both. `@rolldot` itself needs no setup. New project: `npx create-video@latest --yes --blank --no-tailwind <dir>`.
4. **Install** all of them at once: `npx shadcn@latest add @rolldot/product-window @rolldot/motion-cursor --yes`. If a page has "Set up rendering", copy its `Config.setChromiumOpenGlRenderer("angle")` line into `remotion.config.ts`. Such a scene needs a graphics card. On a server or in a cloud sandbox, choose components without that section: there it takes minutes per picture, fails or stays blank.
5. **Plan the time**, then write the composition.
6. **Look at stills**, fix, render: `npx remotion render <id> out/video.mp4`

## Plan the time

Component props such as `at`, `delay`, `changeAt` and `duration` count 30 fps units at every frame rate. `Sequence` and `durationInFrames` count real frames. Camera components can count in seconds instead: `at` in the `shots` and `pointer` of `camera-move` does, and so do helpers whose name ends in `Seconds`. The page says which. Convert with the installed helper:

```tsx
import { Sequence } from "remotion";
import { useCompositionFrames } from "@/lib/rolldot/frame-rate";
import { StatusChange } from "@/components/rolldot/status-change";

export function Shot() {
  const f = useCompositionFrames(); // 30 fps units -> real frames
  return (
    <Sequence from={f(90)} durationInFrames={f(150)}>
      {/* 60 and 120 stay in 30 fps units, also at 60 fps */}
      <StatusChange initial="Draft" pending="Publishing" result="Live" changeAt={60} settleAt={120} />
    </Sequence>
  );
}
```

Add up the lengths of scenes that follow each other and subtract transition overlaps. A component inside another one runs at the same time, so count only the longer one. The table gives the length for the sample text, longer text takes longer. Give every final state at least 30 units to be read. Too long for the requested length? Drop a scene or shorten its text first. Keep `speed` at 1.2 or below.

## Look at stills

Render these and open the images: first frame, each click, each settled state, the middle of each transition, last frame.

```bash
npx remotion still <id> out/still-0.png --frame=0
```

| What you see | Fix |
| --- | --- |
| First frame of a scene empty or almost black | Wrap the scene in a second `<Sequence from={-f(12)}>`. It then starts 12 units in, so its own times such as `changeAt` come 12 units sooner. `camera-move` has `lightsOn={0}` for this. An ending that starts dark on purpose, such as `logo-close`, stays as it is |
| A headline contradicts the new state | Change it together with the state, or word it so it stays true |
| Cursor covers the button label | Aim at the lower right part of the button |
| Two texts on top of each other | Fade the first out completely before the second starts |
| Text touches or leaves the frame | Shorten the text or reduce `scale` |
| Doubled check mark or symbol | The component draws it. Remove it from your text |
| Transition looks messy | Start it after both scenes are at rest, or use a hard cut |

Done means: the MP4 exists, has the requested length and size, and you have looked at every still in the list.

## License

The components are MIT. Remotion has its own license: free for individuals and companies with up to 3 employees, a paid Company License above that. Tell the user when it may apply.
