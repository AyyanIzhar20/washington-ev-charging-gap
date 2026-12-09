import { useState } from "react";
import type { County } from "./metrics";
import { project } from "./geography";
import { count, decimal } from "./story";

type Station = {
  id: number;
  name: string;
  city: string;
  state: string;
  coordinates: [number, number];
};
type Candidate = {
  county: string;
  countyId: string;
  route: string;
  gapMiles: number;
  countyMiles: number;
  bev: number;
  dcFastSites: number;
  dcFastPorts: number;
  evsPerPort: number | null;
  from: Station;
  to: Station;
  coordinates: [number, number][];
};
export type Shortlist = {
  corridorDesignationsDate: string;
  washingtonChargingDate: string;
  neighborChargingDate: string;
  stationOffsetMiles: number;
  minimumCountyOverlapMiles: number;
  candidates: Candidate[];
};

export default function Recommendations({
  view,
  shortlist,
  counties,
}: {
  view: string;
  shortlist: Shortlist;
  counties: County[];
}) {
  const [id, setId] = useState(shortlist.candidates[0]?.countyId);
  const row =
    shortlist.candidates.find((r) => r.countyId === id) ??
    shortlist.candidates[0];
  if (!row)
    return (
      <div className="empty">
        No candidates met the statewide screening criteria.
      </div>
    );
  const endpoints = [row.from, row.to];
  const points = [
    ...row.coordinates,
    ...endpoints.map((s) => s.coordinates),
  ].map(([lng, lat]) => project(lng, lat));
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = Math.min(...ys),
    ymax = Math.max(...ys);
  const span = Math.max(32, xmax - xmin + 22, (ymax - ymin + 18) * 1.6),
    height = span / 1.6;
  const left = (xmin + xmax - span) / 2,
    top = (ymin + ymax - height) / 2;
  const shared = shortlist.candidates.filter(
    (c) =>
      c.countyId !== row.countyId &&
      c.route === row.route &&
      c.from.id === row.from.id &&
      c.to.id === row.to.id,
  );
  if (view === "Evidence")
    return (
      <>
        <h2>Why these five counties?</h2>
        <p className="subtitle">
          Counties with high EVs per plug or no qualifying plugs, ranked by
          measured highway gap and then fully electric registrations.
        </p>
        <div className="table-scroll" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {[
                  "County",
                  "Route",
                  "Gap (mi)",
                  "In county (mi)",
                  "Fully electric EVs",
                  "Fast locations",
                  "Fast plugs",
                  "EVs per plug",
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shortlist.candidates.map((r) => (
                <tr key={r.countyId}>
                  <th>{r.county}</th>
                  <td>{r.route}</td>
                  <td>{r.gapMiles}</td>
                  <td>{r.countyMiles}</td>
                  <td>{count.format(r.bev)}</td>
                  <td>{r.dcFastSites}</td>
                  <td>{r.dcFastPorts}</td>
                  <td>
                    {r.evsPerPort === null
                      ? "No plugs"
                      : decimal.format(r.evsPerPort)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details>
          <summary>How the gaps were measured</summary>
          <p>
            Counties qualify when EVs per plug exceed the statewide ratio or
            registered EVs have no qualifying plugs. Distances follow continuous
            designated highway segments between listed fast charging sites
            within {shortlist.stationOffsetMiles} mile of the route, including
            sites in Oregon and Idaho. At least{" "}
            {shortlist.minimumCountyOverlapMiles} mile of the gap must fall
            within the county.
          </p>
          <p>
            Thurston and Mason share one US-101 gap. These candidates need
            site-level review of access, usage, uptime and grid capacity.
          </p>
          <p>
            Corridors {shortlist.corridorDesignationsDate} · Washington stations{" "}
            {shortlist.washingtonChargingDate} · Neighboring stations{" "}
            {shortlist.neighborChargingDate}
          </p>
        </details>
      </>
    );
  return (
    <>
      <h2>Where are the gaps in highway fast charging?</h2>
      <p className="subtitle">
        Five counties for closer investigation along designated electric vehicle
        corridors.
      </p>
      <label className="inline-select">
        Candidate
        <select value={row.countyId} onChange={(e) => setId(e.target.value)}>
          {shortlist.candidates.map((c) => (
            <option key={c.countyId} value={c.countyId}>
              {c.county} · {c.route}
            </option>
          ))}
        </select>
      </label>
      <div className="map-layout">
        <div className="corridor">
          <svg
            viewBox={[left, top, span, height].join(" ")}
            role="group"
            aria-label={
              row.route + " fast charging gap in " + row.county + " County"
            }
          >
            {counties.map((c) => (
              <path
                key={c.id}
                d={c.path}
                fill={c.id === row.countyId ? "#bed3f2" : "#e8edf2"}
                stroke="white"
                strokeWidth=".45"
              />
            ))}
            <polyline
              points={points
                .slice(0, row.coordinates.length)
                .map((p) => p.join(","))
                .join(" ")}
              fill="none"
              stroke="var(--blue)"
              strokeWidth={span / 130}
              role="img"
              aria-label={
                row.route +
                " · " +
                row.gapMiles +
                " miles between listed fast charging sites"
              }
              tabIndex={0}
              data-tip={
                row.route +
                " · " +
                row.gapMiles +
                " miles between listed fast charging sites"
              }
            />
            {endpoints.map((s, i) => {
              const [x, y] = project(...s.coordinates);
              const label = s.city + ", " + s.state;
              return (
                <g
                  key={s.id}
                  tabIndex={0}
                  data-tip={s.name + " · " + label}
                  aria-label={s.name + " · " + label}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={span / 85}
                    fill="white"
                    stroke="var(--blue)"
                    strokeWidth={span / 220}
                  />
                  <text
                    x={x}
                    y={y + (i ? 1 : -1) * span * 0.031}
                    textAnchor={x < left + span / 2 ? "start" : "end"}
                    dominantBaseline={i ? "hanging" : "auto"}
                    className="station-label"
                    style={{ fontSize: span / 38 }}
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <aside className="readout">
          <div className="scope">
            {row.county} · {row.route}
          </div>
          <strong className="hero-value">{row.gapMiles}</strong>
          <div className="unit">miles between fast charging sites</div>
          <dl>
            <div>
              <dt>Within {row.county} County</dt>
              <dd>{row.countyMiles} mi</dd>
            </div>
          </dl>
          {shared.length > 0 && (
            <small>
              This same gap crosses {shared.map((c) => c.county).join(", ")}{" "}
              County.
            </small>
          )}
        </aside>
      </div>
    </>
  );
}
