import { useState } from "react";
import { Empty, LineChart } from "./charts";
import {
  portsByNetwork,
  reportedRange,
  type Filters,
  type Fleet,
  type Station,
  type County,
} from "./metrics";
import { count, decimal } from "./story";

export function RangeView({ view, fleet }: { view: string; fleet: Fleet[] }) {
  const byBrand = view === "By brand";
  const groups = reportedRange(fleet, byBrand ? "make" : "year");
  const brands = groups
    .filter((r) => r.reported > 0)
    .sort((a, b) => b.reported - a.reported || a.label.localeCompare(b.label))
    .slice(0, 5)
    .sort(
      (a, b) => b.meanRange! - a.meanRange! || a.label.localeCompare(b.label),
    );
  const coverage = (r: (typeof groups)[number]) =>
    count.format(r.reported) +
    " of " +
    count.format(r.evs) +
    " (" +
    decimal.format((100 * r.reported) / r.evs) +
    "%)";
  const detail = (r: (typeof groups)[number]) =>
    r.label +
    " · " +
    (r.meanRange === null
      ? "Range unreported"
      : decimal.format(r.meanRange) + " miles") +
    " · " +
    coverage(r) +
    " reported";
  const years = new Map(
    groups.filter((g) => Number(g.label) > 0).map((g) => [Number(g.label), g]),
  );
  const samples = [];
  if (!byBrand && years.size)
    for (
      let year = Math.min(...years.keys());
      year <= Math.max(...years.keys());
      year++
    ) {
      const g = years.get(year);
      samples.push({
        time: year,
        label: String(year),
        value: g?.meanRange ?? null,
        detail: g ? detail(g) : year + " · No observations",
      });
    }
  const ceiling = Math.max(
    50,
    Math.ceil(Math.max(...brands.map((r) => r.meanRange!), 0) / 50) * 50,
  );
  return (
    <>
      <h2>
        {byBrand
          ? "How does reported range vary by brand?"
          : "How does reported range vary by model year?"}
      </h2>
      <p className="subtitle">
        {byBrand
          ? "Five brands with the most vehicles reporting a range."
          : "Each point represents vehicles from one model year."}{" "}
        Averages use reported miles only.
      </p>
      {brands.length === 0 ? (
        <Empty>
          No vehicles here have a reported range. Try another vehicle type or
          widen the filters.
        </Empty>
      ) : byBrand ? (
        <div className="dot-table">
          <div className="dot-row headings">
            <span>Brand</span>
            <span>Average miles</span>
            <span>Range reported</span>
          </div>
          {brands.map((r) => (
            <div
              className="dot-row"
              key={r.label}
              tabIndex={0}
              data-tip={detail(r)}
              aria-label={detail(r)}
            >
              <b>{r.label}</b>
              <div className="dot-scale">
                <i style={{ left: (100 * r.meanRange!) / ceiling + "%" }} />
                <span>{decimal.format(r.meanRange!)}</span>
              </div>
              <span>{coverage(r)}</span>
            </div>
          ))}
          <div className="dot-row axis">
            <span />
            <div>
              <span>0</span>
              <span>{ceiling} mi</span>
            </div>
          </div>
        </div>
      ) : (
        <LineChart samples={samples} unit="Average reported miles" dots />
      )}
      <p className="note">
        Washington stopped updating ranges for fully electric vehicles. Coverage
        varies by brand and model year.
      </p>
    </>
  );
}

export function Charging({
  view,
  stations,
  filters,
  county,
  counties,
}: {
  view: string;
  stations: Station[];
  filters: Filters;
  county: string;
  counties: County[];
}) {
  const speed = view === "Charging speed";
  const rows = portsByNetwork(
    stations,
    speed ? { ...filters, level: "" } : filters,
    county,
  );
  const [all, setAll] = useState(false);
  const [network, setNetwork] = useState("");
  const selected = rows.find((r) => r.network === network) ?? rows[0];
  const fast = rows.reduce((n, r) => n + r.fast, 0),
    total = rows.reduce((n, r) => n + r.ports, 0);
  return (
    <>
      <h2>
        {speed
          ? "What share of public plugs are fast?"
          : "Which networks operate the most plugs?"}
      </h2>
      <p className="subtitle">
        {speed
          ? "Standard and fast plugs across the selected area."
          : "Networks ranked by public plugs. Select a network for its locations."}
      </p>
      {!total ? (
        <Empty>No matching plugs. Change the county or network filter.</Empty>
      ) : speed ? (
        <>
          <strong className="hero-value">
            {decimal.format((fast / total) * 100)}%
          </strong>
          <div className="unit">of public plugs offer fast charging</div>
          <div className="share-track">
            {[
              ["Fast", fast],
              ["Standard", total - fast],
            ].map(([label, n]) => (
              <div
                key={label}
                className={label === "Fast" ? "fast" : "standard"}
                role="img"
                aria-label={
                  label +
                  " · " +
                  count.format(Number(n)) +
                  " of " +
                  count.format(total) +
                  " public plugs"
                }
                tabIndex={0}
                data-tip={
                  label +
                  " · " +
                  count.format(Number(n)) +
                  " of " +
                  count.format(total) +
                  " plugs (" +
                  decimal.format((100 * Number(n)) / total) +
                  "%)"
                }
                style={{ width: (100 * Number(n)) / total + "%" }}
              />
            ))}
          </div>
          <div className="keys">
            <span>
              <i className="fast" />
              Fast · {count.format(fast)}
            </span>
            <span>
              <i className="standard" />
              Standard · {count.format(total - fast)}
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="keys">
            <span>
              <i className="standard" />
              Standard
            </span>
            <span>
              <i className="fast" />
              Fast
            </span>
          </div>
          <div className="rank-list">
            {(all ? rows : rows.slice(0, 5)).map((r) => (
              <button
                className="rank-row"
                aria-pressed={selected.network === r.network}
                key={r.network}
                onClick={() => setNetwork(r.network)}
                data-tip={
                  r.network +
                  " · " +
                  count.format(r.level2) +
                  " standard + " +
                  count.format(r.fast) +
                  " fast = " +
                  count.format(r.ports) +
                  " plugs"
                }
              >
                <span>{r.network}</span>
                <span className="track">
                  <i
                    className="standard"
                    style={{ width: (100 * r.level2) / rows[0].ports + "%" }}
                  />
                  <i
                    className="fast"
                    style={{ width: (100 * r.fast) / rows[0].ports + "%" }}
                  />
                </span>
                <b>{count.format(r.ports)}</b>
              </button>
            ))}
          </div>
          {rows.length > 5 && (
            <button className="plain" onClick={() => setAll(!all)}>
              {all ? "Show top five" : "Show all " + rows.length + " networks"}
            </button>
          )}
          <div className="detail-strip">
            <b>{selected.network}</b>
            <span>
              {count.format(selected.stations)} locations across{" "}
              {selected.counties.size}{" "}
              {selected.counties.size === 1 ? "county" : "counties"}
            </span>
            <small>
              Most plugs in{" "}
              {Array.from(selected.counties)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(
                  ([id, n]) =>
                    counties.find((c) => c.id === id)?.name +
                    " (" +
                    count.format(n) +
                    ")",
                )
                .join(", ")}
            </small>
          </div>
        </>
      )}
    </>
  );
}
