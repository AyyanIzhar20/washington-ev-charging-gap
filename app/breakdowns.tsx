import { portsByNetwork, reportedRange } from "./metrics";
import type { County, Filters, Fleet, Station } from "./metrics";
import { count, decimal, questions } from "./story";
import { useState } from "react";

export default function Breakdowns({ fleet, stations, filters, county, counties }: {
  fleet: Fleet[]; stations: Station[]; filters: Filters; county: string; counties: County[];
}) {
  const [group, setGroup] = useState<"year" | "make">("year");
  const [allRanges, setAllRanges] = useState(false);
  const [allNetworks, setAllNetworks] = useState(false);
  const ranges = reportedRange(fleet, group);
  const networks = portsByNetwork(stations, filters, county);
  const allLevels = filters.level ? portsByNetwork(stations, { ...filters, level: "" }, county) : networks;
  const maxRange = Math.max(1, ...ranges.map(row => row.meanRange ?? 0));
  const example = ranges.find(row => row.meanRange !== null);
  const place = counties.find(row => row.id === county)?.name || "Washington";
  const names = new Map(counties.map(row => [row.id, row.name]));
  const fast = allLevels.reduce((sum, row) => sum + row.fast, 0);
  const total = allLevels.reduce((sum, row) => sum + row.ports, 0);
  const fastShare = total ? 100 * fast / total : 0;
  const leader = networks[0];
  const groupName = group === "year" ? "model years" : "brands";

  return <div className="story-stack breakdowns">
    <section className="panel chart story-section" aria-labelledby={questions[4].id}>
      <h2 id={questions[4].id} tabIndex={-1}>Average reported electric range</h2>
      <p className="story-answer">{example && example.meanRange !== null ? <>
        {example.label} averages <strong>{decimal.format(example.meanRange)} miles</strong> among {count.format(example.reported)} of {count.format(example.evs)} vehicles with range recorded.
      </> : "No vehicles in this selection have a reported electric driving range."}</p>
      <div className="story-switch" role="group" aria-label="Group reported range by">
        <button type="button" aria-pressed={group === "year"} onClick={() => { setGroup("year"); setAllRanges(false); }}>Model year</button>
        <button type="button" aria-pressed={group === "make"} onClick={() => { setGroup("make"); setAllRanges(false); }}>Brand</button>
      </div>
      {ranges.length > 0 && <>
        <ul className="bar-list" id="range-list">{(allRanges ? ranges : ranges.slice(0, 5)).map(row => <li key={row.label}>
          <div className="bar-heading"><strong>{row.label === "0" ? "Unknown year" : row.label}</strong>
            <span>{row.meanRange === null ? "No reported range" : `${decimal.format(row.meanRange)} miles`}</span></div>
          <div className="bar-track" aria-hidden="true"><i style={{ width: `${100 * (row.meanRange ?? 0) / maxRange}%` }} /></div>
          <small>{count.format(row.reported)} of {count.format(row.evs)} vehicles have a reported range ({decimal.format(100 * row.reported / row.evs)}%)</small>
        </li>)}</ul>
        {ranges.length > 5 && <button className="breakdown-toggle" aria-expanded={allRanges} aria-controls="range-list" onClick={() => setAllRanges(!allRanges)}>
          {allRanges ? `Show five ${groupName}` : `Show all ${ranges.length} ${groupName}`}
        </button>}
      </>}
      <p className="story-note">Washington stopped updating range for fully electric vehicles. Missing ranges are excluded.</p>
    </section>
    <section className="panel chart story-section" aria-labelledby={questions[5].id}>
      <h2 id={questions[5].id} tabIndex={-1}>Fast vs. standard charging</h2>
      <p className="story-answer">{total ? <><strong>{count.format(fast)} of {count.format(total)} public plugs</strong> in {place}{filters.network && ` on ${filters.network}`} offer fast charging ({decimal.format(fastShare)}%).</> :
        "No public charging plugs match this county and network selection."}</p>
      {total > 0 && <>
        <div className="bar-track story-share" aria-hidden="true">
          <i className="fast-key" style={{ width: `${fastShare}%` }} />
          <i className="level2-key" style={{ width: `${100 - fastShare}%` }} />
        </div>
        <div className="legend story-legend"><span><i className="fast-key" />{count.format(fast)} fast</span>
          <span><i className="level2-key" />{count.format(total - fast)} standard (Level 2)</span></div>
      </>}
      <p className="story-note">Both speeds shown. County and network filters apply.</p>
    </section>
    <section className="panel chart story-section" aria-labelledby={questions[6].id}>
      <h2 id={questions[6].id} tabIndex={-1}>Public plugs by network</h2>
      <p className="story-answer">{leader ? <><strong>{leader.network}</strong> has {count.format(leader.ports)} public plugs across {leader.counties.size} {leader.counties.size === 1 ? "county" : "counties"} in this view.</> : "No public charging plugs match this selection."}</p>
      {leader && <>
        <div className="legend breakdown-legend"><span><i className="level2-key" />Standard (Level 2)</span><span><i className="fast-key" />Fast</span></div>
        <ul className="bar-list" id="network-list">{(allNetworks ? networks : networks.slice(0, 5)).map(row => {
          const locations = [...row.counties].sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b));
          const leadingCounties = locations.slice(0, 3).map(([id, plugs]) => `${names.get(id) || id} (${count.format(plugs)})`);
          return <li key={row.network}>
            <div className="bar-heading"><strong>{row.network}</strong><span>{count.format(row.ports)} plugs</span></div>
            <div className="bar-track" aria-hidden="true">
              <i className="level2-key" style={{ width: `${100 * row.level2 / leader.ports}%` }} />
              <i className="fast-key" style={{ width: `${100 * row.fast / leader.ports}%` }} /></div>
            <small>{count.format(row.level2)} standard · {count.format(row.fast)} fast · {count.format(row.stations)} {row.stations === 1 ? "location" : "locations"}</small>
            <small className="network-locations">{locations.length === 1 ? "County" : "Counties with the most plugs"}: {leadingCounties.join(", ")}{locations.length > 3 && ` and ${locations.length - 3} more`}</small>
          </li>;
        })}</ul>
        {networks.length > 5 && <button className="breakdown-toggle" aria-expanded={allNetworks} aria-controls="network-list" onClick={() => setAllNetworks(!allNetworks)}>
          {allNetworks ? "Show top five networks" : `Show all ${networks.length} networks`}
        </button>}
      </>}
    </section>
  </div>;
}
