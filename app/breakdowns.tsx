import { Heading } from "./motion";
import { Plot } from "./plot";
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

const focusYears = [2010, 2021] as const;

export function RangeView({ view, fleet, fullyElectric }: {
  view: string;
  fleet: Fleet[];
  fullyElectric: boolean;
}) {
  const byBrand = view === "By brand";
  const [focused, setFocused] = useState(false);
  const canFocus = !byBrand && fullyElectric;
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
      let year: number = focused ? focusYears[0] : Math.min(...years.keys());
      year <= (focused ? focusYears[1] : Math.max(...years.keys()));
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
  return (
    <>
      <div className="range-heading">
        <Heading>
          {byBrand
            ? "How does reported range vary by brand?"
            : "How does reported range vary by model year?"}
        </Heading>
        {canFocus && (
          <button
            className="filter-btn range-focus"
            aria-pressed={focused}
            title={focused ? "Show all filtered years" : "Focus on model years 2010–2021"}
            onClick={() => setFocused(!focused)}
          >
            <svg viewBox="0 0 24 24" className="icon" fill="none" aria-hidden="true">
              <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Focus
          </button>
        )}
      </div>
      <p className="subtitle">
        {byBrand
          ? "Five brands with the most vehicles reporting a range."
          : focused
            ? "Showing model years 2010–2021."
            : "Each point represents vehicles from one model year."}{" "}
        Averages use reported miles only.
      </p>
      {focused && !samples.some((sample) => sample.value !== null) ? (
        <Empty>No reported ranges for 2010–2021. Turn off Focus or change the filters.</Empty>
      ) : brands.length === 0 ? (
        <Empty>
          No vehicles here have a reported range. Try another vehicle type or
          widen the filters.
        </Empty>
      ) : byBrand ? (
        <div className="range-comparison">
          <Plot
            name="rangeBrand"
            label="Average reported electric miles by brand"
            entries={brands.map((r) => ({ detail: detail(r) }))}
            height={260}
            patches={[
              {
                x: brands.map((r) => r.meanRange),
                y: brands.map((r) => r.label),
                hovertext: brands.map(detail),
              },
            ]}
          />
          <div className="coverage">
            <h3>Range reported</h3>
            {brands.map((r) => (
              <div key={r.label}>
                <b>{r.label}</b>
                <span>{coverage(r)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <LineChart samples={samples} unit="Average reported miles" dots yearWindow={focused ? focusYears : undefined} />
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
  const shown = all ? rows : rows.slice(0, 5);
  const networkDetail = (r: (typeof rows)[number]) =>
    r.network +
    " · " +
    count.format(r.level2) +
    " standard + " +
    count.format(r.fast) +
    " fast = " +
    count.format(r.ports) +
    " plugs";
  const speeds = [
    { name: "Standard", value: total - fast },
    { name: "Fast", value: fast },
  ].map((item) => ({
    ...item,
    detail:
      item.name +
      " · " +
      count.format(item.value) +
      " of " +
      count.format(total) +
      " plugs (" +
      decimal.format(total ? (100 * item.value) / total : 0) +
      "%)",
  }));
  return (
    <>
      <Heading>
        {speed
          ? "What share of public plugs are fast?"
          : "Which networks operate the most plugs?"}
      </Heading>
      <p className="subtitle">
        {speed
          ? "Standard and fast plugs across the selected area."
          : "Networks ranked by public plugs. Select a network for its locations."}
      </p>
      {!total ? (
        <Empty>No matching plugs. Change the county or network filter.</Empty>
      ) : speed ? (
        <>
          <strong className="hero-value fast-share">
            {decimal.format((fast / total) * 100)}%
          </strong>
          <div className="unit">of public plugs offer fast charging</div>
          <Plot
            name="speed"
            label="Standard and fast public plugs"
            height={72}
            entries={speeds.map((item) => ({ detail: item.detail }))}
            patches={speeds.map((item) => ({
              x: [item.value],
              hovertext: [item.detail],
            }))}
          />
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
          <Plot
            name="networks"
            label="Charging networks by public plugs"
            height={Math.max(240, shown.length * 30 + 60)}
            entries={shown.map((r) => ({
              key: r.network,
              detail: networkDetail(r),
            }))}
            onSelect={setNetwork}
            patches={["level2", "fast"].map((key) => ({
              x: shown.map((r) => (key === "fast" ? r.fast : r.level2)),
              y: shown.map((r) => r.network),
              hovertext: shown.map(networkDetail),
            }))}
          />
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
