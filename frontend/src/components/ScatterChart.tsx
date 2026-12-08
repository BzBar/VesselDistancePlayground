import { ScatterChart as Scatter } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { LabelLayout } from "echarts/features";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

echarts.use([Scatter, GridComponent, TooltipComponent, LabelLayout, CanvasRenderer]);

export interface Point {
  vessel: string;
  x: number;
  y: number;
  color: string;
}

/** One point per vessel: total actual Nm against average Diff %, labelled with the vessel name. */
export default function ScatterChart({ title, points }: { title: string; points: Point[] }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const chart = echarts.init(box.current!);
    chart.setOption({
      animation: false,
      grid: { left: 8, right: 40, top: 24, bottom: 24, containLabel: true },
      tooltip: {
        trigger: "item",
        renderMode: "richText",
        formatter: (p: { data: { name: string; value: [number, number] } }) => `${p.data.name}\nTotal actual: ${p.data.value[0].toFixed(2)} Nm\nAvg Diff: ${p.data.value[1].toFixed(2)}%`,
      },
      xAxis: { type: "value", name: "Total actual distance (Nm)", nameLocation: "middle", nameGap: 28, axisLabel: { color: "#475569" }, splitLine: { lineStyle: { color: "#e2e8f0" } } },
      yAxis: { type: "value", name: "Avg Diff %", axisLabel: { color: "#475569" }, splitLine: { lineStyle: { color: "#e2e8f0" } } },
      series: [{
        type: "scatter",
        symbolSize: 12,
        label: { show: true, formatter: "{b}", position: "right", distance: 14, color: "#334155" },
        labelLine: { show: true },
        labelLayout: { moveOverlap: "shiftY" },
        data: points.map((p) => ({ name: p.vessel, value: [Number(p.x.toFixed(3)), Number(p.y.toFixed(3))], itemStyle: { color: p.color } })),
      }],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [points]);

  return <div ref={box} role="img" aria-label={`${title}. The Top-N tables above list the same vessels.`} className="h-80" />;
}
