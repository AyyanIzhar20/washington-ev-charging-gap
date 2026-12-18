import { Heading } from "./motion";
import { useState } from "react";
import { Empty, LineChart, Ranking } from "./charts";
import { count, readableMonth, vehicleTypes } from "./story";
import VehicleMix from "./vehicle-mix";
import type { Fleet, History } from "./metrics";

export default function Ownership({
  view,
  fleet,
  history,
  county,
  type,
}: {
  view: string;
  fleet: Fleet[];
  history: History[];
  county: string;
  type: string;
}) {
  const [group, setGroup] = useState("Brand");
  if (view === "Brands & models") {
    const counts = new Map<string, number>();
    for (const r of fleet) {
      const name =
        group === "Brand" ? r.make : r.model && r.make + " " + r.model;
      if (name) counts.set(name, (counts.get(name) ?? 0) + r.evs);
    }
    const rows = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([name, value]) => ({
        name,
        value,
        detail: name + " · " + count.format(value) + " registered EVs",
      }));
    return (
      <>
        <Heading>
          Which {group === "Brand" ? "brands" : "models"} are most common?
        </Heading>
        <p className="subtitle">Top five by current registrations</p>
        <div className="segment">
          {["Brand", "Model"].map((g) => (
            <button
              key={g}
              aria-pressed={group === g}
              onClick={() => setGroup(g)}
            >
              {g}
            </button>
          ))}
        </div>
        {rows.length ? (
          <Ranking rows={rows} />
        ) : (
          <Empty>
            No matching registrations. Clear a vehicle filter to see more
            brands.
          </Empty>
        )}
      </>
    );
  }
  const months = new Map<string, { bev: number; phev: number }>();
  for (const r of history) {
    if (county && r.county !== county) continue;
    const m = months.get(r.month) ?? { bev: 0, phev: 0 };
    m.bev += r.bev;
    m.phev += r.phev;
    months.set(r.month, m);
  }
  const series = [...months]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, counts]) => ({ month, label: readableMonth(month), ...counts }));
  if (view === "Vehicle mix") {
    return <VehicleMix series={series} county={county} />;
  }
  const samples = series.map(({ month, label, bev, phev }) => {
    const value = type === "BEV" ? bev : type === "PHEV" ? phev : bev + phev;
    const detail = label + " · " + count.format(value) + " registered vehicles";
    return { time: Date.parse(month), label, value, detail };
  });
  return (
    <>
      <Heading>How has EV ownership changed?</Heading>
      <p className="subtitle">
        {vehicleTypes[type] || "All electric vehicles"} on the register each month
      </p>
      {samples.length ? (
        <LineChart samples={samples} unit="Registered vehicles" />
      ) : (
        <Empty>
          No monthly observations for this selection. Choose another county.
        </Empty>
      )}
    </>
  );
}
