import type { Dataset, RouteResult } from "./api";

export interface Filters {
  hidden: Set<string>; // vessel names; new vessels start visible
  from: string; // YYYY-MM-DD or empty
  to: string;
  routes: Set<string>; // ticked unique_fk values; none ticked means all
}

export const NO_FILTERS: Filters = { hidden: new Set(), from: "", to: "", routes: new Set() };

const LOCAL_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" });

type Span = { vessel: string; start_ts: number; end_ts: number };

/** Whether the vessel is selected and the whole span touches the date range. */
const matches = (item: Span, { hidden, from, to }: Filters) =>
  !hidden.has(item.vessel) &&
  (!from || LOCAL_DATE.format(item.end_ts * 1000) >= from) &&
  (!to || LOCAL_DATE.format(item.start_ts * 1000) <= to);

export const visibleIds = (datasets: Dataset[], filters: Filters): Set<number> =>
  new Set(datasets.filter((d) => matches(d, filters)).map((d) => d.id));

export const visibleRoutes = (routes: RouteResult[], filters: Filters): RouteResult[] =>
  routes.filter((r) => matches(r, filters) && (!filters.routes.size || filters.routes.has(r.unique_fk)));
