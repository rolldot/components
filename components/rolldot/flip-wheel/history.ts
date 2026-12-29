export type FlipWheelEntry = {
  /** What stands large on the leaf. */
  value: string;
  /** Small, at the upper right. */
  date?: string;
};

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** "JAN 12" or "12 Jan": the days before it, as a calendar has them. */
const days = (text: string, count: number): string[] | null => {
  const found = /^(?:([a-z]{3})\s+(\d{1,2})|(\d{1,2})\s+([a-z]{3}))$/i.exec(
    text.trim(),
  );
  if (!found) return null;
  const name = found[1] ?? found[4] ?? "";
  let month = MONTHS.indexOf(name.toUpperCase());
  let day = Number(found[2] ?? found[3]);
  if (month < 0 || day < 1 || day > 31) return null;
  const wide = (found[2] ?? found[3] ?? "").startsWith("0");
  const out: string[] = [];
  for (let k = 0; k < count; k++) {
    day -= 1;
    if (day < 1) {
      month = (month + 11) % 12;
      day = DAYS[month] ?? 30;
    }
    const m = MONTHS[month] ?? "";
    const said =
      name === name.toUpperCase()
        ? m
        : `${m.slice(0, 1)}${m.slice(1).toLowerCase()}`;
    const d = wide ? String(day).padStart(2, "0") : String(day);
    out.unshift(found[1] ? `${said} ${d}` : `${d} ${said}`);
  }
  return out;
};

type Figure = {
  before: string;
  whole: number;
  /** Digits behind the point. */
  decimals: number;
  after: string;
  write: (n: number) => string;
};

/** Takes the number out of a text and says how to write another one in its place. */
const figure = (text: string): Figure | null => {
  const found = /^(.*?)(\d[\d.,'\u202f\u00a0 ]*\d|\d)(\D*)$/.exec(text);
  if (!found) return null;
  const [, before = "", number = "", after = ""] = found;
  const marks = [...number].filter((c) => !/\d/.test(c));
  const runs = number.split(/\D/);
  const last = runs[runs.length - 1] ?? "";
  const grouped =
    marks.length > 0 &&
    runs.slice(1).every((r) => r.length === 3) &&
    (runs[0] ?? "").length <= 3;
  const plain = (n: number, decimals = 0) => ({
    before,
    after,
    whole: n,
    decimals,
  });
  if (marks.length > 1 && !grouped) {
    // 2.4.1: every place counts to nine. With longer places only the last one counts.
    if (runs.every((r) => r.length === 1) && marks.every((m) => m === "."))
      return {
        ...plain(Number(runs.join(""))),
        write: (n) => [...String(n).padStart(runs.length, "0")].join("."),
      };
    // 2.10.0 came after 2.9.0, not after 2.10.-1.
    if (Number(last) === 0 && marks[marks.length - 1] === ".") {
      const middle = runs[runs.length - 2] ?? "";
      return {
        ...plain(Number(middle)),
        before: `${before}${number.slice(0, -last.length - 1 - middle.length)}`,
        after: `.${last}${after}`,
        write: String,
      };
    }
    const head = number.slice(0, number.length - last.length);
    return {
      ...plain(Number(last)),
      before: before + head,
      write: (n) =>
        String(n).padStart(last.startsWith("0") ? last.length : 1, "0"),
    };
  }
  if (grouped) {
    const mark = marks[0] ?? "";
    return {
      ...plain(Number(runs.join(""))),
      write: (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, mark),
    };
  }
  if (marks.length === 1)
    return {
      ...plain(Number(runs.join("")), last.length),
      write: (n) => {
        const digits = String(n).padStart(last.length + 1, "0");
        return `${digits.slice(0, -last.length)}${marks[0]}${digits.slice(-last.length)}`;
      },
    };
  return {
    ...plain(Number(number)),
    write: (n) =>
      String(n).padStart(number.startsWith("0") ? number.length : 1, "0"),
  };
};

/** A step that suits the figure: 48,200 counts in hundreds, 2.0 in tenths, 87 in ones. */
const stepOf = (n: number, count: number) => {
  let step = 1;
  while (n % (step * 10) === 0 && n / (step * 10) > count) step *= 10;
  return step;
};

/**
 * What the leaves say on the way to `value`, the oldest first. Where nothing came before, a leaf stays blank:
 * its text is empty then.
 */
export const leavesFor = (
  value: string,
  count: number,
  from?: string,
  history?: readonly (string | FlipWheelEntry)[],
): FlipWheelEntry[] => {
  const fill = (list: FlipWheelEntry[]) => {
    const kept = list.slice(-count);
    return [
      ...Array.from({ length: count - kept.length }, () => ({ value: "" })),
      ...kept,
    ];
  };
  if (history?.length) {
    const list = history.map((h) => (typeof h === "string" ? { value: h } : h));
    // The list may end with the figure itself. It has a leaf of its own.
    if (list[list.length - 1]?.value === value) list.pop();
    return fill(list);
  }
  const calendar = from ? null : days(value, count);
  if (calendar) return fill(calendar.map((v) => ({ value: v })));
  const end = figure(value);
  if (!end) return fill(from ? [{ value: from }] : []);
  const said = (n: number) => ({
    value: `${end.before}${end.write(n)}${end.after}`,
  });
  const start = from ? figure(from) : null;
  if (start) {
    // Evenly from one to the other. A short way does not say the same figure twice.
    const first = Math.round(
      start.whole * 10 ** (end.decimals - start.decimals),
    );
    const way = end.whole - first;
    const steps = Math.min(count, Math.abs(way));
    const list = Array.from({ length: steps }, (_, k) =>
      said(Math.round(first + (way * k) / steps)),
    );
    return fill(list);
  }
  // Before v3 came v2.9: a version has more steps behind it than its number.
  if (/^v ?\d$/i.test(value) && end.whole > 0) {
    const list = leavesFor(`${value}.0`, count);
    return fill(list.filter((e) => e.value));
  }
  const step = stepOf(end.whole, count);
  const least = step > 1 || end.whole === 0 ? 0 : 1;
  const list: FlipWheelEntry[] = [];
  for (let n = end.whole - step; n >= least && list.length < count; n -= step)
    list.unshift(said(n));
  return fill(list);
};
