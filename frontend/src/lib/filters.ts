import type { Dataset, RouteResult } from "./api";

export interface Filters {
  hidden: Set<string>; // vessel names; new vessels start visible
  from: string; // YYYY-MM-DD or empty
  to: string;
  unticked: Set<string>; // unique_fk values left out; new routes start ticked
  offMonths: Set<number>; // 1 to 12, UTC+7, left out; every month starts ticked
}

export const NO_FILTERS: Filters = { hidden: new Set(), from: "", to: "", unticked: new Set(), offMonths: new Set() };

const LOCAL_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" });

type Span = { vessel: string; start_ts: number; end_ts: number };

/** Whether the vessel is selected and the whole span touches the date range. */
const monthOf = (ts: number) => Number(LOCAL_DATE.format(ts * 1000).slice(5, 7));

const matches = (item: Span, { hidden, from, to, offMonths }: Filters) =>
  !hidden.has(item.vessel) &&
  (!offMonths.has(monthOf(item.start_ts)) || !offMonths.has(monthOf(item.end_ts))) &&
  (!from || LOCAL_DATE.format(item.end_ts * 1000) >= from) &&
  (!to || LOCAL_DATE.format(item.start_ts * 1000) <= to);

export const visibleIds = (datasets: Dataset[], filters: Filters): Set<number> =>
  new Set(datasets.filter((d) => matches(d, filters)).map((d) => d.id));

export const visibleRoutes = (routes: RouteResult[], filters: Filters): RouteResult[] =>
  routes.filter((r) => matches(r, filters) && !filters.unticked.has(r.unique_fk));
