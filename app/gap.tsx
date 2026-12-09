import { useState } from "react";
import { Empty, usePlotWidth } from "./charts";
import { emptyTotals, ratio, ports, type Totals, type County } from "./metrics";
import { decimal, count } from "./story";

type Row = County & Totals;
const colors = ["#E7EFFB", "#BED3F2", "#88AFE3", "#4D80C8", "#234F96"];
const labels = ["<15", "15–<30", "30–<45", "45–<60", "60+"];
function paint(r: Row) {
  const n = ratio(r);
  return n === null
    ? "url(#no-plugs)"
    : colors[Math.min(4, Math.floor(n / 15))];
}
function tip(r: Row) {
  return (
    r.name +
    " County · " +
    count.format(r.evs) +
    " EVs · " +
    count.format(ports(r)) +
    " public plugs · " +
    (ratio(r) === null
      ? "No matching plugs"
      : decimal.format(ratio(r)!) + " EVs per plug") +
    (r.missing ? " · Some plug counts unreported" : "")
  );
}
function selectable(r: Row, county: string, choose: (id: string) => void) {
  return {
    tabIndex: 0,
    role: "button",
    "aria-label": tip(r),
    "data-tip": tip(r),
    "aria-pressed": county === r.id,
    onClick: () => choose(r.id),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        choose(r.id);
      }
    },
  };
}
function Scatter({
  rows,
  county,
  choose,
  benchmark,
}: {
  rows: Row[];
  county: string;
  choose: (id: string) => void;
  benchmark: number;
}) {
  const { ref, width } = usePlotWidth();
  const left = 64,
    right = width - 14,
    bottom = 262,
    top = 30;
  const maxX = Math.max(1000, ...rows.map(ports)),
    maxY = Math.max(100000, ...rows.map((r) => r.evs), maxX * benchmark);
  const scale = (v: number, max: number) => Math.log1p(v) / Math.log1p(max);
  const x = (v: number) => left + (right - left) * scale(v, maxX),
    y = (v: number) => bottom - (bottom - top) * scale(v, maxY);
  const ticks = [0, 10, 100, 1000, 10000, 100000];
  const reference = Array.from({ length: 75 }, (_, i) =>
    Math.expm1((i * Math.log1p(maxX)) / 74),
  );
  return (
    <div ref={ref} className="plot">
      <svg
        viewBox={`0 0 ${width} 314`}
        role="group"
        aria-label="Electric vehicles versus public plugs by county"
      >
        <text x={left} y="14">
          Registered EVs
        </text>
        {ticks
          .filter((t) => t <= maxY)
          .map((t) => (
            <g key={t}>
              <line className="grid" x1={left} x2={right} y1={y(t)} y2={y(t)} />
              <text x={left - 8} y={y(t) + 4} textAnchor="end">
                {count.format(t)}
              </text>
            </g>
          ))}
        {ticks
          .filter((t) => t <= maxX)
          .map((t) => (
            <text key={t} x={x(t)} y={bottom + 20} textAnchor="middle">
              {count.format(t)}
            </text>
          ))}
        <text x={(right + left) / 2} y={bottom + 44} textAnchor="middle">
          Public plugs
        </text>
        <polyline
          className="baseline"
          points={reference.map((p) => x(p) + "," + y(p * benchmark)).join(" ")}
        />
        {[...rows]
          .sort((a, b) => Number(a.id === county) - Number(b.id === county))
          .map((r) => (
            <circle
              key={r.id}
              cx={x(ports(r))}
              cy={y(r.evs)}
              r={r.id === county ? 7 : 5}
              className="point"
              fill={ports(r) ? colors[4] : "#666"}
              {...selectable(r, county, choose)}
            />
          ))}
      </svg>
    </div>
  );
}

export default function Gap({
  view,
  rows,
  county,
  select,
  benchmark,
}: {
  view: string;
  rows: Row[];
  county: string;
  select: (id: string) => void;
  benchmark: number;
}) {
  const [search, setSearch] = useState("");
  const choose = (id: string) => select(id === county ? "" : id);
  const ranked = rows
    .filter((r) => ports(r) > 0)
    .sort((a, b) => ratio(b)! - ratio(a)!);
  const selected = rows.find((r) => r.id === county);
  const total =
    selected ??
    rows.reduce((sum, r) => {
      for (const key of Object.keys(sum) as (keyof Totals)[])
        sum[key] += r[key];
      return sum;
    }, emptyTotals());
  if (view === "County table") {
    const table = rows
      .filter(
        (r) =>
          (!county || county === r.id) &&
          r.name.toLowerCase().includes(search.toLowerCase()),
      )
      .sort((a, b) => (ratio(b) ?? -1) - (ratio(a) ?? -1));
    return (
      <>
        <h2>How do counties compare?</h2>
        <label className="search">
          Search counties
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="table-scroll" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {[
                  "County",
                  "EVs",
                  "Standard plugs",
                  "Fast plugs",
                  "Locations",
                  "EVs per plug",
                  "Range reported",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.map((r) => (
                <tr key={r.id}>
                  <th>
                    <button className="plain" onClick={() => choose(r.id)}>
                      {r.name}
                    </button>
                  </th>
                  <td>{count.format(r.evs)}</td>
                  <td>{count.format(r.level2)}</td>
                  <td>{count.format(r.fast)}</td>
                  <td>{count.format(r.stations)}</td>
                  <td>
                    {ratio(r) === null ? "No plugs" : decimal.format(ratio(r)!)}
                    {r.missing > 0 && " · incomplete"}
                  </td>
                  <td>
                    {count.format(r.reported)} of {count.format(r.evs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!table.length && (
          <Empty>
            No counties match. Clear the search or change the county selection.
          </Empty>
        )}
      </>
    );
  }
  if (!rows.some((r) => r.evs > 0 || ports(r) > 0)) {
    return (
      <>
        <h2>{view}</h2>
        <Empty>
          No registered vehicles or public plugs match these filters. Clear a
          vehicle or charging filter to broaden the comparison.
        </Empty>
      </>
    );
  }
  if (view === "EVs vs. plugs")
    return (
      <>
        <h2>Do public plugs follow EV ownership?</h2>
        <p className="subtitle">
          Each dot is a county. Above the dashed line, more EVs share each plug
          than the statewide average.
        </p>
        <Scatter
          rows={rows}
          county={county}
          choose={choose}
          benchmark={benchmark}
        />
        <p className="note">
          Dashed line · {decimal.format(benchmark)} EVs per plug statewide
          before filters. Axis spacing compresses larger counts.
        </p>
      </>
    );
  return (
    <>
      <div className="map-title">
        <div>
          <h2>Which counties have the most EVs per public plug?</h2>
          <p className="subtitle">
            {ranked[0]?.evs
              ? ranked[0].name +
                " County leads with " +
                decimal.format(ratio(ranked[0])!) +
                " EVs per plug among counties with matching plugs."
              : "Compare registered vehicles and public plugs across Washington."}
          </p>
        </div>
      </div>
      <div className="map-layout">
        <div className="map-area">
          <svg
            viewBox="-16 -14 357 231"
            role="group"
            aria-label="Washington counties colored by EVs per public plug"
          >
            <defs>
              <pattern
                id="no-plugs"
                patternUnits="userSpaceOnUse"
                width="3"
                height="3"
              >
                <rect width="3" height="3" fill="#f7f8fa" />
                <path
                  d="M-1 1L1 -1 M0 3L3 0 M2 4L4 2"
                  stroke="#737e90"
                  strokeWidth=".6"
                />
              </pattern>
              <pattern
                id="latlon"
                width="40"
                height="59"
                patternUnits="userSpaceOnUse"
                x="0"
                y="5.9"
              >
                <path
                  d="M40 0H0V59"
                  fill="none"
                  stroke="#d6dfe8"
                  strokeWidth=".55"
                  strokeDasharray="1 2"
                />
              </pattern>
            </defs>
            <rect
              x="-16"
              y="-14"
              width="357"
              height="231"
              fill="url(#latlon)"
            />
            <g className="geo-label">
              <text x="175" y="-2">
                BRITISH COLUMBIA
              </text>
              <text x="175" y="211">
                OREGON
              </text>
              <text x="332" y="101" transform="rotate(90 332 101)">
                IDAHO
              </text>
              <text x="1" y="91" transform="rotate(-90 1 91)">
                Pacific Ocean
              </text>
            </g>
            {[...rows]
              .sort((a, b) => Number(a.id === county) - Number(b.id === county))
              .map((r) => (
                <path
                  key={r.id}
                  d={r.path}
                  fillRule="evenodd"
                  fill={paint(r)}
                  className="county-shape"
                  {...selectable(r, county, choose)}
                />
              ))}
            <g className="county-labels" aria-hidden="true">
              {[
                { name: "Mason", x: 67, y: 104 },
                { name: "Adams", x: 261, y: 125 },
                { name: "Garfield", x: 298, y: 162 },
              ].map((p) => (
                <text key={p.name} x={p.x} y={p.y} textAnchor="middle">
                  {p.name}
                </text>
              ))}
            </g>
          </svg>
          <div className="map-key">
            <b>EVs per plug</b>
            <div>
              {labels.map((l, i) => (
                <span key={l}>
                  <i style={{ background: colors[i] }} />
                  {l}
                </span>
              ))}
              <span>
                <i className="hatch" />
                No plugs
              </span>
            </div>
          </div>
        </div>
        <aside className="readout" aria-live="polite">
          <div className="scope">
            <i />
            {selected ? selected.name + " County" : "Washington"}
          </div>
          <strong className="hero-value">
            {ratio(total) === null ? "—" : decimal.format(ratio(total)!)}
          </strong>
          <div className="unit">
            {ports(total)
              ? "EVs per public plug"
              : "No qualifying public plugs"}
          </div>
          <dl>
            <div>
              <dt>Registered EVs</dt>
              <dd>{count.format(total.evs)}</dd>
            </div>
            <div>
              <dt>Public plugs</dt>
              <dd>{count.format(ports(total))}</dd>
            </div>
            <div>
              <dt>Charging locations</dt>
              <dd>{count.format(total.stations)}</dd>
            </div>
          </dl>
          <small>
            {selected
              ? "Statewide reference · " +
                decimal.format(benchmark) +
                " EVs per plug"
              : "Select a county on the map to explore its figures."}
          </small>
          {total.missing > 0 && (
            <small>Some locations have unreported plug counts.</small>
          )}
        </aside>
      </div>
    </>
  );
}
