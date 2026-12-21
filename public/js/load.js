// load.js — how full a stretch of days is, as one blunt word.
//
// Pure and DOM-free on purpose: the week board shows it in its toolbar, and
// the connector (mcp/src/planner.js) imports this same file so Claude reports
// exactly the tier the app shows.
//
// The measure is open work per remaining day (or open items per day). A task without a time estimate
// counts as DEFAULT_MINUTES — a guess, but a list of twelve unestimated tasks
// is not an empty day, and counting them as zero would say it was.

export const DEFAULT_MINUTES = 25;

// The meter as it ships. `by` picks the measure: minutes of open work per
// remaining day, or open items per remaining day. Each measure keeps its own
// four upper bounds (levels 1-4; level 5 is anything above the last), so
// switching back and forth does not lose either set. Six labels: level 0 is an
// empty schedule, then lightest to heaviest. Settings > Appearance edits it.
export const DEFAULT_LOAD_METER = {
  by: 'minutes',
  limits: { minutes: [30, 60, 100, 150], items: [1, 2, 4, 6] },
  labels: ['Empty schedule', 'Light', 'Manageable', 'Busy', 'Stacked', "YOU'RE FUCKED"],
};

export const LABEL_MAX = 32;

/** A stored meter, repaired: unknown measure, missing or non-rising limits and
 *  blank labels fall back to the defaults, so a bad sync can never break the
 *  board. */
export function loadMeterConfig(raw) {
  const d = DEFAULT_LOAD_METER;
  const r = raw && typeof raw === 'object' ? raw : {};
  const limitsFor = (key) => {
    const list = Array.isArray(r.limits?.[key]) ? r.limits[key].map(Number) : null;
    const ok = list && list.length === 4 && list.every((n, i) => Number.isFinite(n) && n > 0 && (i === 0 || n > list[i - 1]));
    return ok ? list : [...d.limits[key]];
  };
  return {
    by: r.by === 'items' ? 'items' : 'minutes',
    limits: { minutes: limitsFor('minutes'), items: limitsFor('items') },
    labels: d.labels.map((fallback, i) => {
      const v = typeof r.labels?.[i] === 'string' ? r.labels[i].trim().slice(0, LABEL_MAX) : '';
      return v || fallback;
    }),
  };
}

/**
 * `openItems` — the unfinished tasks and routine days still ahead (each with
 * an optional `minutes`), each counted once however many days it spans.
 * `dayCount` — how many days they are spread over (today onwards).
 * `meter` — the user's settings.loadMeter (repaired here; defaults if absent).
 * Returns null when there are no days left to judge.
 */
export function classifyLoad(openItems, dayCount, meter) {
  if (!dayCount) return null;
  const m = loadMeterConfig(meter);
  const minutes = openItems.reduce((sum, t) => sum + (Number(t.minutes) || DEFAULT_MINUTES), 0);
  const perDay = minutes / dayCount;
  const itemsPerDay = openItems.length / dayCount;
  const value = m.by === 'items' ? itemsPerDay : perDay;
  const limits = m.limits[m.by];
  let level = 0;
  if (openItems.length) {
    const i = limits.findIndex(max => value <= max);
    level = i === -1 ? 5 : i + 1;
  }
  return {
    level,
    label: m.labels[level],
    by: m.by,
    openItems: openItems.length,
    itemsPerDay: Math.round(itemsPerDay * 10) / 10,
    minutes: Math.round(minutes),
    minutesPerDay: Math.round(perDay),
    days: dayCount,
  };
}
