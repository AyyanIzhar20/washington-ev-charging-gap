import { Heading } from "./motion";
import { useState } from "react";
import { AtlasMap } from "./atlas-map";
import { Plot } from "./plot";
import { Empty } from "./charts";
import { emptyTotals, ratio, ports, type Totals, type County } from "./metrics";
import { decimal, count } from "./story";
import palette from "./palette.json";

type Row = County & Totals;
const colors = palette.ramp;
const labels = ["<15", "15–<30", "30–<45", "45–<60", "60+"];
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
  const points = rows.map((r) => ({ detail: tip(r), key: r.id }));
  const x = rows.map((r) => Math.log10(1 + ports(r)));
  const reference = Array.from(
    { length: 71 },
    (_, i) => (i * Math.max(1, ...x)) / 70,
  );
  return (
    <Plot
      name="scatter"
      label="Electric vehicles and public plugs by county"
      entries={points}
      onSelect={choose}
      patches={[
        {
          x: reference,
          y: reference.map((v) => Math.log10(1 + benchmark * (10 ** v - 1))),
        },
        {
          x,
          y: rows.map((r) => Math.log10(1 + r.evs)),
          hovertext: points.map((p) => p.detail),
          marker: {
            size: rows.map((r) => (r.id === county ? 15 : 10)),
            color: rows.map((r) => (r.id === county ? palette.fast : palette.accent)),
            line: { color: "white", width: 1 },
          },
        },
      ]}
    />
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
        <Heading>How do counties compare?</Heading>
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
        <Heading>{view}</Heading>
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
        <Heading>Do public plugs follow EV ownership?</Heading>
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
          <Heading>Which counties have the most EVs per public plug?</Heading>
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
          <AtlasMap
            selected={county}
            choose={choose}
            counties={rows.map((r) => ({
              id: r.id,
              name: r.name,
              value: ratio(r),
              detail: tip(r),
            }))}
          />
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
                <i className="no-plugs" />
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
