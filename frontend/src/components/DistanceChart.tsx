import { BarChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useMemo, useRef, useState } from "react";

import { sortBars, type SortKey } from "../lib/insight";

echarts.use([BarChart, DataZoomComponent, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

export interface Bar {
  name: string;
  actual: number;
  segmental: number;
  color?: string; // of the Actual bar, to tell vessels apart
}

const INK = "#475569";

const SORT_KEYS: [SortKey, string][] = [["name", "Name"], ["actual", "Actual"], ["segmental", "Segmental"], ["diff", "Diff"]];

/** Actual against segmental distance, one pair of bars per item: horizontal, vertical, or left to right for dates. sortable adds the sort controls; the given order stays until one is used. */
export default function DistanceChart({ title, items: given, dates = false, vertical = false, sortable = false, unit = "Nm" }: { title: string; items: Bar[]; dates?: boolean; vertical?: boolean; sortable?: boolean; unit?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" } | null>(null);
  const items = useMemo(() => (sortable && sort ? sortBars(given, sort.key, sort.dir) : given), [given, sortable, sort]);
  const up = dates || vertical;
  // Dates keep one height and zoom instead: years of them would exceed the canvas limit.
  const height = up ? 320 : Math.max(160, items.length * 44 + 60);

  useEffect(() => {
    const chart = echarts.init(box.current!);
    const series = (name: string, key: "actual" | "segmental", color: string) => ({
      name,
      type: "bar" as const,
      color,
      barMaxWidth: 14,
      barGap: "15%",
      itemStyle: { borderRadius: up ? [4, 4, 0, 0] : [0, 4, 4, 0] },
      data: items.map((item) => ({ value: Number(item[key].toFixed(3)), ...(key === "actual" && item.color ? { itemStyle: { color: item.color } } : {}) })),
    });
    const values = { type: "value" as const, axisLabel: { color: INK }, splitLine: { lineStyle: { color: "#e2e8f0" } } };
    const names = { type: "category" as const, data: items.map((item) => item.name) };
    chart.setOption({
      animation: false,
      grid: { left: 8, right: 24, top: 36, bottom: dates ? 48 : 8, containLabel: true },
      legend: { top: 0, left: 0, textStyle: { color: INK } },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v: unknown) => `${Number(v).toFixed(3)} ${unit}`, renderMode: "richText" },
      xAxis: up ? { ...names, axisLabel: { color: INK } } : values,
      yAxis: up ? values : { ...names, inverse: true, axisLabel: { color: INK, width: 220, overflow: "truncate" } },
      dataZoom: dates ? [{ type: "slider", bottom: 8, height: 20 }] : [],
      series: [series("Actual", "actual", "#0284c7"), series("Segmental", "segmental", "#eb6834")],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [items, height, dates, up]);

  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-3">
      <figcaption className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold">
        <span className="mr-auto">{title} ({unit})</span>
        {sortable && (
          <span className="flex items-center gap-1 text-xs font-normal">
            <select aria-label="Sort by" value={sort?.key ?? ""} onChange={(e) => setSort({ key: e.target.value as SortKey, dir: sort?.dir ?? "asc" })} className="rounded-md border border-slate-300 bg-white px-1 py-0.5">
              {!sort && <option value="">Default order</option>}
              {SORT_KEYS.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
            <button type="button" disabled={!sort} onClick={() => setSort({ key: sort!.key, dir: sort!.dir === "asc" ? "desc" : "asc" })} className="rounded-md border border-slate-300 bg-white px-2 py-0.5 disabled:opacity-50">
              {sort?.dir === "desc" ? "Desc" : "Asc"}
            </button>
          </span>
        )}
      </figcaption>
      <div className="max-h-96 overflow-y-auto">
        <div ref={box} role="img" aria-label={`${title}. The table below lists the same values.`} style={{ height }} />
      </div>
    </figure>
  );
}
