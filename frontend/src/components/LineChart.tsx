import { LineChart as Line } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

import { MONTHS } from "../lib/insight";

echarts.use([Line, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

export interface Series {
  name: string;
  values: (number | null)[]; // January to December
  color: string;
  dashed?: boolean;
}

/** One line per series over January to December. A month without a value leaves a gap. */
export default function LineChart({ title, unit, series }: { title: string; unit: string; series: Series[] }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const chart = echarts.init(box.current!);
    chart.setOption({
      animation: false,
      grid: { left: 8, right: 24, top: 56, bottom: 8, containLabel: true },
      legend: { top: 0, left: 0, textStyle: { color: "#475569" } },
      tooltip: { trigger: "axis", valueFormatter: (v: unknown) => (v == null ? "No data" : `${Number(v).toFixed(2)} ${unit}`), renderMode: "richText" },
      xAxis: { type: "category", data: MONTHS },
      yAxis: { type: "value", name: unit, axisLabel: { color: "#475569" }, splitLine: { lineStyle: { color: "#e2e8f0" } } },
      series: series.map((s) => ({
        name: s.name,
        type: "line",
        color: s.color,
        symbolSize: s.dashed ? 0 : 6,
        lineStyle: { type: s.dashed ? "dashed" : "solid", width: s.dashed ? 1.5 : 2 },
        data: s.values.map((v) => (v === null ? null : Number(v.toFixed(3)))),
      })),
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [series, unit]);

  return <div ref={box} role="img" aria-label={`${title}. The table below lists the same values.`} className="h-80" />;
}
