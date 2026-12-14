import { Heading } from "./motion";
import { useState } from "react";
import { Empty, LineChart, Ranking } from "./charts";
import { count, decimal, readableMonth, vehicleTypes } from "./story";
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
  const mix = view === "Vehicle mix";
  const months = new Map<string, { bev: number; phev: number }>();
  for (const r of history) {
    if (county && r.county !== county) continue;
    const m = months.get(r.month) ?? { bev: 0, phev: 0 };
    m.bev += r.bev;
    m.phev += r.phev;
    months.set(r.month, m);
  }
  const samples = [...months]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, { bev, phev }]) => {
      const total = bev + phev;
      const value = mix
        ? total
          ? (100 * bev) / total
          : null
        : type === "BEV"
          ? bev
          : type === "PHEV"
            ? phev
            : total;
      const label = readableMonth(month);
      const detail = mix
        ? label +
          " · " +
          count.format(bev) +
          " fully electric (" +
          (total ? decimal.format((100 * bev) / total) + "%" : "—") +
          ") · " +
          count.format(phev) +
          " plug-in hybrids (" +
          (total ? decimal.format((100 * phev) / total) + "%" : "—") +
          ")"
        : label + " · " + count.format(value ?? 0) + " registered vehicles";
      return { time: Date.parse(month), label, value, detail };
    });
  return (
    <>
      <Heading>
        {mix
          ? "What share of EVs are fully electric?"
          : "How has EV ownership changed?"}
      </Heading>
      <p className="subtitle">
        {mix
          ? "Fully electric share of monthly EV registrations"
          : (vehicleTypes[type] || "All electric vehicles") +
            " on the register each month"}
      </p>
      {samples.some((p) => p.value !== null) ? (
        <LineChart
          samples={samples}
          unit={mix ? "Fully electric share" : "Registered vehicles"}
          percent={mix}
        />
      ) : (
        <Empty>
          No monthly observations for this selection. Choose another county.
        </Empty>
      )}
    </>
  );
}
