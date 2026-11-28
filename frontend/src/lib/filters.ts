import type { Dataset } from "./api";

export interface Filters {
  hidden: Set<string>; // vessel names; new vessels start visible
  from: string; // YYYY-MM-DD or empty
  to: string;
}

export const NO_FILTERS: Filters = { hidden: new Set(), from: "", to: "" };

const LOCAL_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" });

/** A whole dataset is shown when its vessel is selected and its time span touches the date range. */
export function visibleIds(datasets: Dataset[], { hidden, from, to }: Filters): Set<number> {
  return new Set(
    datasets
      .filter(
        (d) =>
          !hidden.has(d.vessel) &&
          (!from || LOCAL_DATE.format(d.end_ts * 1000) >= from) &&
          (!to || LOCAL_DATE.format(d.start_ts * 1000) <= to),
      )
      .map((d) => d.id),
  );
}
