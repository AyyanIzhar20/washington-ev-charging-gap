import type { Fleet, History } from "./metrics";
import { count, decimal, questions, readableMonth, vehicleTypes } from "./story";

function monthlyCounts(history: History[], county: string) {
  const months = new Map<string, { month: string; bev: number; phev: number }>();
  for (const row of history) {
    if (county && row.county !== county) continue;
    const month = months.get(row.month) ?? { month: row.month, bev: 0, phev: 0 };
    month.bev += row.bev;
    month.phev += row.phev;
    months.set(row.month, month);
  }
  return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
}

function rankFleet(fleet: Fleet[], key: (row: Fleet) => string) {
  const counts = new Map<string, number>();
  for (const row of fleet) {
    const label = key(row);
    if (label) counts.set(label, (counts.get(label) ?? 0) + row.evs);
  }
  return [...counts].sort(([a, ca], [b, cb]) => cb - ca || a.localeCompare(b));
}

export default function Ownership({ history, fleet, county, type, place }: {
  history: History[]; fleet: Fleet[]; county: string; type: string; place: string;
}) {
  const months = monthlyCounts(history, county);
  const trend = months.map(({ month, bev, phev }) => ({ month, evs: type === "BEV" ? bev : type === "PHEV" ? phev : bev + phev }));
  const first = trend[0];
  const last = trend.at(-1);
  const topBrands = rankFleet(fleet, row => row.make).slice(0, 5);
  const topModels = rankFleet(fleet, row => row.model ? `${row.make} ${row.model}` : "").slice(0, 5);
  const modelYears = [...new Set(fleet.map(row => row.year))].filter(Boolean).sort((a, b) => a - b).slice(-6);
  const brandYears = new Map<string, number>();
  for (const row of fleet) {
    const key = `${row.make}:${row.year}`;
    brandYears.set(key, (brandYears.get(key) ?? 0) + row.evs);
  }
  const heatMax = Math.max(1, ...topBrands.flatMap(([make]) => modelYears.map(year => brandYears.get(`${make}:${year}`) ?? 0)));
  const max = Math.max(1, ...trend.map(row => row.evs));
  const path = trend.map((row, i) => {
    const elapsed = Date.parse(row.month) - Date.parse(first.month);
    const duration = Math.max(1, Date.parse(last!.month) - Date.parse(first.month));
    return `${i ? "L" : "M"}${800 * elapsed / duration} ${180 - 160 * row.evs / max}`;
  }).join(" ");
  const annual = [...new Map(months.map(row => [row.month.slice(0, 4), row])).values()].filter(row => row.bev + row.phev > 0);
  const startMix = annual[0];
  const endMix = annual.at(-1);
  const bevShare = (row: { bev: number; phev: number }) => 100 * row.bev / (row.bev + row.phev);
  const vehicle = (vehicleTypes[type] || "Electric").toLowerCase();

  return <div className="story-stack">
    <section className="panel history story-section" aria-labelledby={questions[2].id}>
      <h2 id={questions[2].id} tabIndex={-1}>Registered vehicles over time</h2>
      <p className="story-answer">
        {first && last ? <>{place} had <strong>{count.format(last.evs)} registered {vehicle} vehicles</strong> in {readableMonth(last.month)}, compared with {count.format(first.evs)} in {readableMonth(first.month)}.</> : "No monthly registration history is available for this county."}
        {topBrands.length > 0 && <> <strong>{topBrands[0][0]}</strong> leads the current selection.</>}
      </p>
      {first && last && <><div className="history-plot">
        <div className="history-scale" aria-hidden="true">{[1, .5, 0].map(tick => <span key={tick}>{count.format(Math.round(tick * max))}</span>)}</div>
        <svg viewBox="0 0 800 180" preserveAspectRatio="none" role="img" aria-label={`Monthly registrations in ${place} from ${readableMonth(first.month)} to ${readableMonth(last.month)}`}>
          {[20, 100, 180].map(y => <line key={y} className="gridline" x1="0" x2="800" y1={y} y2={y} />)}
          {trend.length > 1 ? <><path className="trend-fill" d={`${path} L800 180 L0 180 Z`} /><path className="trend-line" d={path} /></> :
            <line className="trend-line" x1="0" x2="800" y1={180 - 160 * first.evs / max} y2={180 - 160 * first.evs / max} />}
        </svg>
      </div><div className="trend-summary"><span>{readableMonth(first.month)} <strong>{count.format(first.evs)}</strong></span>
        <span>{readableMonth(last.month)} <strong>{count.format(last.evs)}</strong></span></div></>}
      <p className="story-note">Monthly totals use county and vehicle type. Brand rankings use current records.</p>
      {topBrands.length > 0 ? <details className="story-details">
        <summary>Explore details: brands, models, and model years</summary>
        <div className="story-rankings">
          <section><h3>Most common brands</h3><ol>{topBrands.map(([name, total]) => <li key={name}>{name} <strong>{count.format(total)}</strong></li>)}</ol></section>
          <section><h3>Most common models</h3><ol>{topModels.map(([name, total]) => <li key={name}>{name} <strong>{count.format(total)}</strong></li>)}</ol></section>
        </div>
        {modelYears.length > 0 && <div className="table-scroll" role="region" aria-label="Brand by model year" tabIndex={0}>
          <table><caption>Current registrations by brand and model year, showing the five leading brands and up to six recent model years</caption>
            <thead><tr><th scope="col">Brand</th>{modelYears.map(year => <th key={year} scope="col">{year}</th>)}</tr></thead>
            <tbody>{topBrands.map(([name]) => <tr key={name}><th scope="row">{name}</th>{modelYears.map(year => {
              const value = brandYears.get(`${name}:${year}`) ?? 0;
              return <td key={year} style={{ backgroundColor: `rgba(20, 109, 86, ${0.26 * value / heatMax})` }}>{count.format(value)}</td>;
            })}</tr>)}</tbody>
          </table>
        </div>}
      </details> : <p>No vehicles match the current brand, model year, and vehicle type filters.</p>}
    </section>
    <section className="panel chart story-section" aria-labelledby={questions[3].id}>
      <h2 id={questions[3].id} tabIndex={-1}>Fully electric vs. plug-in hybrid</h2>
      {startMix && endMix ? <>
        <p className="story-answer">Fully electric vehicles made up <strong>{decimal.format(bevShare(endMix))}%</strong> of EVs in {place} in {readableMonth(endMix.month)}{startMix !== endMix && <>, compared with {decimal.format(bevShare(startMix))}% in {readableMonth(startMix.month)}</>}.</p>
        <div className="legend story-legend"><span><i className="mix-electric" />Fully electric</span><span><i className="mix-hybrid" />Plug-in hybrid</span></div>
        <ul className="bar-list mix-list">{annual.map(row => <li key={row.month}>
          <div className="bar-heading"><strong>{readableMonth(row.month)}</strong><span>{count.format(row.bev + row.phev)} vehicles</span></div>
          <div className="bar-track" aria-hidden="true"><i className="mix-electric" style={{ width: `${bevShare(row)}%` }} />
            <i className="mix-hybrid" style={{ width: `${100 - bevShare(row)}%` }} /></div>
          <small>{count.format(row.bev)} fully electric · {count.format(row.phev)} plug-in hybrids</small>
        </li>)}</ul>
        <p className="story-note">Each bar uses the latest month available for that year. This comparison uses county and includes both vehicle types.</p>
      </> : <p>No registrations are available for this county in the historical data.</p>}
    </section>
  </div>;
}
