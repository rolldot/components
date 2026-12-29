# Rolldot components

83 React components for launch films, product demos and release videos in [Remotion](https://www.remotion.dev). You copy the source into your project and change it there.

See every component move at [rolldot.dev](https://rolldot.dev/docs/getting-started/introduction).

## Install

Add the Rolldot registry to `components.json` in your Remotion project:

```json
{
  "registries": {
    "@rolldot": "https://rolldot.dev/r/{name}.json"
  }
}
```

Then add a component with the shadcn CLI:

```bash
npx shadcn@latest add @rolldot/status-change
```

The [installation guide](https://rolldot.dev/docs/getting-started/installation) covers a new project from start to first render. You can also copy a folder from `components/rolldot` by hand, together with every file it imports from `components/rolldot` and `lib/rolldot`. The imports expect `@/` to point at your source folder.

## Components

### Camera

- [Camera Move](https://rolldot.dev/docs/camera/camera-move): Films your own React interface in one continuous camera move, with a macro lens, one lamp and real depth of field.
- [Name Wall](https://rolldot.dev/docs/camera/name-wall): Hangs your sentence in a wall of names. The first line says the problem while three names go out, the second catches them on small cards, all in one camera move.
- [Dot Wall](https://rolldot.dev/docs/camera/dot-wall): Ends your film on a wall of fine dots. They light up as your logo, then a wave of light writes your sentence and address, all in one camera move.
- [Terminal Run](https://rolldot.dev/docs/camera/terminal-run): Films a terminal window in one camera move. The command is typed in close-up, the output runs while the camera pulls back, and it settles on the result line in your accent color.
- [Editor Type](https://rolldot.dev/docs/camera/editor-type): Films a code editor in one camera move. The first line is typed in close-up, the file fills while the camera pulls back, and it settles on the line that matters, lifted in your accent color.
- [Diff Review](https://rolldot.dev/docs/camera/diff-review): Films a code change in one camera move. The old line is struck in close-up, the new lines are typed below it while the camera pulls back, and it settles on the new lines, lifted in your accent color.
- [Screenshot Move](https://rolldot.dev/docs/camera/screenshot-move): Films one screenshot of your product in a single camera move. The picture stands in a dark room as a window, the camera goes from spot to spot in close-up and settles on the whole screen.
- [Screenshot Walk](https://rolldot.dev/docs/camera/screenshot-walk): Films several screenshots of your product, one after another, in a single camera move. The pictures float side by side on a dark wall as a row of windows, the camera pauses on one detail of each and settles on the last one.
- [Team Cursors](https://rolldot.dev/docs/camera/team-cursors): Films a team at work on your React interface. Named mouse pointers go to the elements they work on, one after another, the camera follows in close-up and settles on the whole screen with every pointer at rest.
- [Opening Line](https://rolldot.dev/docs/camera/opening-line): Opens your film on one statement under a wall lamp. The lamp comes on from left to right, the camera travels with its light along the first line, and the light then reaches down for the rest.
- [Metric Tape](https://rolldot.dev/docs/camera/metric-tape): Shows the one figure your film rests on, read off a measuring tape. The tape runs under a fixed mark, slows down and stops at your value, all in one camera move.
- [Customer Quote](https://rolldot.dev/docs/camera/customer-quote): One sentence a customer said, as a shot of its own. The camera reads it line by line from close by and steps back, the key phrase lifts off the wall in your color, and the name plate rises last.
- [Logo Close](https://rolldot.dev/docs/camera/logo-close): Ends your film on your logo as a raised sign on a wall. A lamp comes in low and climbs: first only the edges catch it, then long shadows swing round and shrink, and the color arrives last.
- [Logo Board](https://rolldot.dev/docs/camera/logo-board): Mills the logos of your customers into one metal plate, a cell for each. The camera starts low at the first cut, a lamp slides across and fills one logo after the other with light, and the last picture holds the whole board.

### Transitions

- [Fold Wipe](https://rolldot.dev/docs/transitions/fold-wipe): Sweep four diagonal sheets of color across the cut between two Remotion scenes.
- [Focus Cut](https://rolldot.dev/docs/transitions/focus-cut): Cuts between two Remotion scenes by racking focus. The outgoing scene falls out of focus like a lens losing it, the frame is soft light for a moment, and the incoming scene is pulled sharp.
- [Cross Dissolve](https://rolldot.dev/docs/transitions/cross-dissolve): Changes softly from one Remotion scene to the next, the way a film dissolve looks. The incoming scene is exposed over the outgoing one, the frame keeps its light all the way, and both pictures go slightly soft half-way so two sharp texts never overlap at full contrast.

### Product scenes

- [Feedback Stack](https://rolldot.dev/docs/product-scenes/feedback-stack): Animate incoming customer messages in Remotion, then fold the cards into a single stack.
- [Merge Action](https://rolldot.dev/docs/product-scenes/merge-action): Select duplicate reports in a Remotion inbox and merge them into one issue with every reporter attached.
- [Delivery Receipt](https://rolldot.dev/docs/product-scenes/delivery-receipt): Show a delivery confirmation in Remotion with a check mark for each recipient.
- [Motion Cursor](https://rolldot.dev/docs/product-scenes/motion-cursor): Move a pointer along a curved path and time each click to a frame in Remotion.
- [Status Change](https://rolldot.dev/docs/product-scenes/status-change): Animate a status badge through a pending state to success or failure in Remotion.
- [Action Dropdown](https://rolldot.dev/docs/product-scenes/action-dropdown): Open a dropdown, highlight a row and commit a selection in Remotion.
- [Product Window](https://rolldot.dev/docs/product-scenes/product-window): Frame any React interface in an animated app or browser window for Remotion.
- [Smart Input](https://rolldot.dev/docs/product-scenes/smart-input): Animate text entry, corrections and submission with a frame-accurate caret in Remotion.
- [AI Composer](https://rolldot.dev/docs/product-scenes/ai-composer): Attach context, choose a model and submit a prompt in a Remotion video.
- [Agent Activity](https://rolldot.dev/docs/product-scenes/agent-activity): Show a sequence of tasks and count records as an agent works in Remotion.
- [Result Reveal](https://rolldot.dev/docs/product-scenes/result-reveal): Reveal ranked results or your own content from a loading skeleton in Remotion.
- [Streaming Response](https://rolldot.dev/docs/product-scenes/streaming-response): Stream formatted text word by word with a timed cursor in Remotion.
- [Approval Action](https://rolldot.dev/docs/product-scenes/approval-action): Animate a review decision and its confirmation in Remotion.
- [Range Switch](https://rolldot.dev/docs/product-scenes/range-switch): Change the selected reporting period with a precisely timed pointer and segmented control in Remotion.
- [Metric Pulse](https://rolldot.dev/docs/product-scenes/metric-pulse): Count from one metric to another while tracing a sparkline and calculating the percentage change in Remotion.
- [Target Tracker](https://rolldot.dev/docs/product-scenes/target-tracker): Track a goal with an animated dial, percentage and remaining amount in Remotion.
- [Channel Mix](https://rolldot.dev/docs/product-scenes/channel-mix): Compare revenue shares with a segmented bar, aligned totals and percentages in Remotion.
- [Trend Compare](https://rolldot.dev/docs/product-scenes/trend-compare): Compare two time series with a moving value marker and a shaded line chart in Remotion.
- [Retention Grid](https://rolldot.dev/docs/product-scenes/retention-grid): Animate a cohort heatmap with monthly customer retention percentages in Remotion.
- [Revenue Dashboard](https://rolldot.dev/docs/product-scenes/revenue-dashboard): Animate a complete revenue dashboard with six synchronized React components in Remotion.
- [Action Focus](https://rolldot.dev/docs/product-scenes/action-focus): Move from a pull request to a tilted close-up of the approval button, then pull back to show all four checks passing.
- [Adaptive Plan](https://rolldot.dev/docs/product-scenes/adaptive-plan): Animate a follow-up request that adds a fourth task to a working checklist and opens a report comparing two groups.
- [Breakpoint Fan](https://rolldot.dev/docs/product-scenes/breakpoint-fan): Animate a responsive website in Remotion. A pointer opens a size menu and adds tablet and phone layouts beside the desktop design.
- [Code Mirror Card](https://rolldot.dev/docs/product-scenes/code-mirror-card): Show a JSX accent prop changing the cover of a music player in Remotion. The editor and the pinned preview share one color on every frame.
- [Command Zoom](https://rolldot.dev/docs/product-scenes/command-zoom): Pull back from a glass search field as a query types itself, then move the highlight through three results and press Return.
- [Connector Path](https://rolldot.dev/docs/product-scenes/connector-path): Guide one cursor through a workspace menu, connector picker and access request in a Remotion product demo.
- [Device Continuity](https://rolldot.dev/docs/product-scenes/device-continuity): Launch a site in Remotion and keep the hero artwork in view as a phone widens into a laptop and the page rearranges around it.
- [Onboarding Flow](https://rolldot.dev/docs/product-scenes/onboarding-flow): Animate a workspace setup with a guided choice and a completion state.
- [Sign In](https://rolldot.dev/docs/product-scenes/sign-in): Show a passkey prompt, a fingerprint scan and a successful sign-in.
- [Plan Switcher](https://rolldot.dev/docs/product-scenes/plan-switcher): Switch between monthly and yearly billing with animated prices and savings.
- [Meeting Scheduler](https://rolldot.dev/docs/product-scenes/meeting-scheduler): Choose a date, pick a time and confirm a meeting on a calendar.
- [File Upload](https://rolldot.dev/docs/product-scenes/file-upload): Drop a file into an upload area and follow its progress to completion.
- [Team Invite](https://rolldot.dev/docs/product-scenes/team-invite): Invite a teammate, choose their access level and confirm the invitation.
- [Live Collaboration](https://rolldot.dev/docs/product-scenes/live-collaboration): Move two cursors over a shared canvas to compose a launch poster.
- [Comment Thread](https://rolldot.dev/docs/product-scenes/comment-thread): Type a reply, post it and resolve a design review thread.
- [Notification Center](https://rolldot.dev/docs/product-scenes/notification-center): Open a notification inbox, read a project update and clear the unread badge.
- [App Integration](https://rolldot.dev/docs/product-scenes/app-integration): Connect two apps and follow a project update through the new integration.
- [Smartphone Mockup](https://rolldot.dev/docs/product-scenes/smartphone-mockup): Animate a phone in perspective with your own screenshot or React screen.
- [Touch Gesture](https://rolldot.dev/docs/product-scenes/touch-gesture): Place a tap, swipe or long press over a product screen.
- [Swipe Carousel](https://rolldot.dev/docs/product-scenes/swipe-carousel): Swipe between illustrated destinations or your own cards, then tap a call to action.
- [Mobile Notification](https://rolldot.dev/docs/product-scenes/mobile-notification): Reveal a lock screen alert and expand it to show what changed.
- [Mobile Activity](https://rolldot.dev/docs/product-scenes/mobile-activity): Track a trip or task with an animated progress line and live status.
- [Product Spotlight](https://rolldot.dev/docs/product-scenes/product-spotlight): Pull back from a machined speaker or your own product, then reveal a two-line headline.
- [Storefront](https://rolldot.dev/docs/product-scenes/storefront): Frame a product detail page and follow the pointer to the purchase button.
- [Express Checkout](https://rolldot.dev/docs/product-scenes/express-checkout): Show a one-item checkout with free delivery, a payment click and a confirmation.
- [Order Receipt](https://rolldot.dev/docs/product-scenes/order-receipt): Print a receipt while the order moves through a stock check to fulfillment.
- [Parcel Delivery](https://rolldot.dev/docs/product-scenes/parcel-delivery): Pack a product into a folding parcel, apply a shipping label or show the delivery confirmation.
- [Shipment Tracking](https://rolldot.dev/docs/product-scenes/shipment-tracking): Follow a parcel on a moving street map with a synchronized progress bar and arrival time.
- [Sales Overview](https://rolldot.dev/docs/product-scenes/sales-overview): Turn seven daily order counts and a unit price into a weekly revenue dashboard.
- [Payment Card](https://rolldot.dev/docs/product-scenes/payment-card): Rotate an engraved business card under moving light, reveal its available balance or close on a wordmark.
- [Payment Received](https://rolldot.dev/docs/product-scenes/payment-received): Count up a deposit on a field of engraved lines and bring the payer into view.
- [Transaction Feed](https://rolldot.dev/docs/product-scenes/transaction-feed): Move through a bank activity list and focus a pointer on the first transaction for review.
- [Payment Transfer](https://rolldot.dev/docs/product-scenes/payment-transfer): Send a luminous pulse between two accounts and show an arrival confirmation.
- [Cash Flow](https://rolldot.dev/docs/product-scenes/cash-flow): Plot an opening balance, one inflow and one expense on a moving step chart with the net change.
- [Cash Allocation](https://rolldot.dev/docs/product-scenes/cash-allocation): Lift a reserve out of a layered ring and count the amounts set aside and available to spend.
- [Ledger Approval](https://rolldot.dev/docs/product-scenes/ledger-approval): Animate an invoice becoming a balanced journal entry in Remotion. A pointer approves the entry and the receipt gets a confirmation stamp.
- [Linked Charts](https://rolldot.dev/docs/product-scenes/linked-charts): Animate two dashboard metrics in Remotion with a shared cursor, daily tooltips and a camera that follows the comparison.
- [Live Style Edit](https://rolldot.dev/docs/product-scenes/live-style-edit): Animate an on-canvas text edit in Remotion. A pointer selects the second line of a headline, applies a color and leaves the finished page in view.
- [Pinned Annotation](https://rolldot.dev/docs/product-scenes/pinned-annotation): Mark a detail with a box, arrow and label that stay attached as the camera pulls back to reveal the whole interface.
- [Resolution Trail](https://rolldot.dev/docs/product-scenes/resolution-trail): Animate a bug report in Remotion, highlight a one-line code change and keep the passing tests beside the resolved status.
- [Search Reel](https://rolldot.dev/docs/product-scenes/search-reel): Turn a search status into a moving row of colorful mobile dashboards in Remotion. One screen enlarges and plays its chart.
- [Shared Element Transition](https://rolldot.dev/docs/product-scenes/shared-element-transition): Move a task from a list into a calendar in Remotion, or animate your own React element between two rectangles.
- [Source Stream](https://rolldot.dev/docs/product-scenes/source-stream): Animate a daily recap in Remotion. Four source cards converge on a question and return as a timeline with timestamps and matching icons.
- [Verb Loop](https://rolldot.dev/docs/product-scenes/verb-loop): Keep a product name in place while short use cases roll through the same line in Remotion.
- [Window Timeline](https://rolldot.dev/docs/product-scenes/window-timeline): Turn a stack of three app windows into a daily activity timeline in Remotion. Each session keeps its title, color, icon and start time as the view changes.
- [Workspace Pullback](https://rolldot.dev/docs/product-scenes/workspace-pullback): Pull back from a single design window in Remotion to reveal a full creative workspace with four companion tools and a dock.

## Feedback

Open an issue with the component name, your Remotion version and what happened. This repository is generated from the Rolldot website, so a pull request can't be merged here directly. We apply accepted changes at the source.

## License

[MIT](LICENSE), for personal and commercial videos. Keep the license notice when you share the source code. The license does not cover the Rolldot name and logo. Remotion has [its own license](https://www.remotion.dev/license).

Rolldot is based on [Remocn](https://github.com/Remocn/remocn), also MIT. Its notice is part of the license file.
