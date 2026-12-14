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
  percent,
  dots,
}: {
  samples: Sample[];
  unit: string;
  percent?: boolean;
  dots?: boolean;
}) {
  const name = dots ? "rangeYear" : percent ? "mix" : "history";
  return (
    <Plot
      name={name}
      label={unit}
      entries={samples}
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
