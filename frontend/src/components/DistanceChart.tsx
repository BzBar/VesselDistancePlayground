import { BarChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

echarts.use([BarChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

export interface Bar {
  name: string;
  actual: number;
  segmental: number;
}

const INK = "#475569";

/** Actual against segmental distance, one pair of horizontal bars per item. */
export default function DistanceChart({ title, items }: { title: string; items: Bar[] }) {
  const box = useRef<HTMLDivElement>(null);
  const height = Math.max(160, items.length * 44 + 60);

  useEffect(() => {
    const chart = echarts.init(box.current!);
    const series = (name: string, key: "actual" | "segmental", color: string) => ({
      name,
      type: "bar" as const,
      color,
      barMaxWidth: 14,
      barGap: "15%",
      itemStyle: { borderRadius: [0, 4, 4, 0] },
      data: items.map((item) => Number(item[key].toFixed(3))),
    });
    chart.setOption({
      animation: false,
      grid: { left: 8, right: 24, top: 36, bottom: 8, containLabel: true },
      legend: { top: 0, left: 0, textStyle: { color: INK } },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v: unknown) => `${Number(v).toFixed(3)} Nm`, renderMode: "richText" },
      xAxis: { type: "value", axisLabel: { color: INK }, splitLine: { lineStyle: { color: "#e2e8f0" } } },
      yAxis: { type: "category", inverse: true, data: items.map((item) => item.name), axisLabel: { color: INK, width: 220, overflow: "truncate" } },
      series: [series("Actual", "actual", "#0284c7"), series("Segmental", "segmental", "#eb6834")],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [items, height]);

  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-3">
      <figcaption className="mb-2 text-sm font-semibold">{title} (Nm)</figcaption>
      <div className="max-h-96 overflow-y-auto">
        <div ref={box} role="img" aria-label={`${title}. The table below lists the same values.`} style={{ height }} />
      </div>
    </figure>
  );
}
