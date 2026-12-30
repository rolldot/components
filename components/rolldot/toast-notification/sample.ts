import type { ToastNotificationProps } from "./index";

/** The sign of a made-up company. It takes the colour of the print around it. */
const SIGN = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="-12 -12 24 24"><path d="M9.2 -2.3A9.5 9.5 0 1 0 3.5 8.8" fill="none" stroke="currentColor" stroke-width="5"/><circle r="3.4" fill="currentColor"/></svg>',
)}`;

export const toastNotificationSample = {
  notifications: [
    {
      app: "Deploys",
      title: "Build 412 is live",
      line: "All 36 checks passed.",
      time: "9:12",
    },
    {
      app: "Support",
      title: "3 new tickets",
      line: "Two of them about invoices.",
      time: "9:18",
    },
    {
      app: "Billing",
      title: "Invoice paid",
      line: "Windlecote, $31,200.",
      time: "9:26",
    },
    {
      app: "Calendar",
      title: "Standup moved",
      line: "Now at 10:30.",
      time: "9:33",
    },
    {
      app: "Tenure",
      title: "Tallowby may leave",
      line: "No login for 14 days. Call today.",
      time: "9:41",
      logo: SIGN,
    },
  ],
} satisfies ToastNotificationProps;
