import { BarChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

echarts.use([BarChart, DataZoomComponent, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

export interface Bar {
  name: string;
  actual: number;
  segmental: number;
  color?: string; // of the Actual bar, to tell vessels apart
}

const INK = "#475569";

/** Actual against segmental distance, one pair of bars per item: horizontal, or left to right for dates. */
export default function DistanceChart({ title, items, dates = false, unit = "Nm" }: { title: string; items: Bar[]; dates?: boolean; unit?: string }) {
  const box = useRef<HTMLDivElement>(null);
  // Dates keep one height and zoom instead: years of them would exceed the canvas limit.
  const height = dates ? 320 : Math.max(160, items.length * 44 + 60);

  useEffect(() => {
    const chart = echarts.init(box.current!);
    const series = (name: string, key: "actual" | "segmental", color: string) => ({
      name,
      type: "bar" as const,
      color,
      barMaxWidth: 14,
      barGap: "15%",
      itemStyle: { borderRadius: dates ? [4, 4, 0, 0] : [0, 4, 4, 0] },
      data: items.map((item) => ({ value: Number(item[key].toFixed(3)), ...(key === "actual" && item.color ? { itemStyle: { color: item.color } } : {}) })),
    });
    const values = { type: "value" as const, axisLabel: { color: INK }, splitLine: { lineStyle: { color: "#e2e8f0" } } };
    const names = { type: "category" as const, data: items.map((item) => item.name) };
    chart.setOption({
      animation: false,
      grid: { left: 8, right: 24, top: 36, bottom: dates ? 48 : 8, containLabel: true },
      legend: { top: 0, left: 0, textStyle: { color: INK } },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v: unknown) => `${Number(v).toFixed(3)} ${unit}`, renderMode: "richText" },
      xAxis: dates ? { ...names, axisLabel: { color: INK } } : values,
      yAxis: dates ? values : { ...names, inverse: true, axisLabel: { color: INK, width: 220, overflow: "truncate" } },
      dataZoom: dates ? [{ type: "slider", bottom: 8, height: 20 }] : [],
      series: [series("Actual", "actual", "#0284c7"), series("Segmental", "segmental", "#eb6834")],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [items, height, dates]);

  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-3">
      <figcaption className="mb-2 text-sm font-semibold">{title} ({unit})</figcaption>
      <div className="max-h-96 overflow-y-auto">
        <div ref={box} role="img" aria-label={`${title}. The table below lists the same values.`} style={{ height }} />
      </div>
    </figure>
  );
}
