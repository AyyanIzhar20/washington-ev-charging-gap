import type { ReactNode } from "react";
import { Plot } from "./plot";

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty" role="status">
      {children}
    </div>
  );
}
export type Sample = {
  time: number;
  label: string;
  value: number | null;
  detail: string;
};
export function LineChart({
  samples,
  unit,
  dots,
  yearWindow,
}: {
  samples: Sample[];
  unit: string;
  dots?: boolean;
  yearWindow?: readonly [number, number];
}) {
  const name = dots ? "rangeYear" : "history";
  return (
    <Plot
      name={name}
      label={unit}
      entries={samples}
      customize={yearWindow ? ({ layout }) => {
        layout.xaxis = {
          ...layout.xaxis,
          range: [yearWindow[0] - 0.3, yearWindow[1] + 0.3],
          tickmode: "linear",
          tick0: yearWindow[0],
          dtick: 1,
        };
      } : undefined}
      patches={[
        {
          x: samples.map((s) =>
            dots ? s.time : new Date(s.time).toISOString().slice(0, 10),
          ),
          y: samples.map((s) => s.value),
          hovertext: samples.map((s) => s.detail),
        },
      ]}
    />
  );
}
export function Ranking({
  rows,
}: {
  rows: { name: string; value: number; detail: string }[];
}) {
  return (
    <Plot
      name="ranking"
      label="Current registrations ranked by vehicle"
      entries={rows}
      patches={[
        {
          y: rows.map((r) => r.name),
          x: rows.map((r) => r.value),
          hovertext: rows.map((r) => r.detail),
          text: rows.map((r) => r.value.toLocaleString("en-US")),
          textposition: "auto",
        },
      ]}
    />
  );
}
