import { BarChart, LineChart as Line } from "echarts/charts";
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { LabelLayout } from "echarts/features";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useMemo, useRef, useState } from "react";

import { average, MONTHS } from "../lib/insight";
import ChartOptions, { DEFAULT_OPTIONS } from "./ChartOptions";

echarts.use([Line, BarChart, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, LabelLayout, CanvasRenderer]);

export interface Series {
  name: string;
  values: (number | null)[]; // January to December
  color: string;
}

const WIDTH = { thin: 1, normal: 2, thick: 4 };
const BAR = { thin: 6, normal: 12, wide: 20 };

/** One line (or bar) series per entry over January to December, each with a dashed average line. A month without a value leaves a gap. */
export default function LineChart({ title, unit, series }: { title: string; unit: string; series: Series[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const percent = unit === "%";
  const text = (v: number) => `${v.toFixed(2)}${percent ? "%" : ""}`;
  const key = useMemo(() => JSON.stringify(options), [options]);

  useEffect(() => {
    const o = options;
    const chart = echarts.init(box.current!);
    chart.setOption({
      animation: false,
      grid: { left: 8, right: o.avg ? 90 : 24, top: 56, bottom: 8, containLabel: true },
      legend: { top: 0, left: 0, right: 40, textStyle: { color: "#475569" } },
      tooltip: { trigger: "axis", valueFormatter: (v: unknown) => (v == null ? "No data" : `${Number(v).toFixed(2)} ${unit}`), renderMode: "richText" },
      xAxis: { type: "category", data: MONTHS },
      yAxis: { type: "value", name: unit, axisLabel: { color: "#475569" }, splitLine: { lineStyle: { color: "#e2e8f0" } } },
      series: series.map((s) => {
        const mean = average(s.values);
        return {
          name: s.name,
          type: o.type,
          color: s.color,
          symbolSize: 6,
          smooth: o.curve === "smooth",
          step: o.curve === "step" ? "middle" : false,
          barWidth: BAR[o.barWidth],
          lineStyle: { width: WIDTH[o.thickness] },
          label: { show: o.labels, position: "top", color: s.color, formatter: (p: { value: number | null }) => (p.value == null ? "" : text(p.value)) },
          labelLayout: { hideOverlap: false, moveOverlap: "shiftY" },
          data: s.values.map((v) => (v === null ? null : Number(v.toFixed(3)))),
          markLine: o.avg && mean !== null
            ? { silent: true, symbol: "none", lineStyle: { type: "dashed", color: s.color, width: 1.5 }, label: { show: true, position: "end", color: s.color, formatter: () => `avg ${text(mean)}` }, data: [{ yAxis: mean }] }
            : undefined,
        };
      }),
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
    // key stands for options, so the chart is rebuilt when one changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, unit, key]);

  return (
    <div className="relative">
      <ChartOptions value={options} onChange={setOptions} />
      <div ref={box} role="img" aria-label={`${title}. The table below lists the same values.`} className="h-80" />
    </div>
  );
}
