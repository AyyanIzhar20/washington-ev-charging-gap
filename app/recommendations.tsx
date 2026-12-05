import { useState } from "react";
import type { County } from "./metrics";

type Station = { id: number; name: string; city: string; state: string; coordinates: [number, number] };
type Candidate = {
  county: string; countyId: string; route: string; gapMiles: number; countyMiles: number;
  bev: number; dcFastSites: number; dcFastPorts: number; evsPerPort: number | null;
  from: Station; to: Station; coordinates: [number, number][];
};
export type Shortlist = {
  corridorDesignationsDate: string; washingtonChargingDate: string; neighborChargingDate: string;
  stationOffsetMiles: number; minimumCountyOverlapMiles: number; candidates: Candidate[];
};

const count = new Intl.NumberFormat("en-US");
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const x = (longitude: number) => (longitude + 125) * 40;
const y = (latitude: number) => (49.1 - latitude) * 59;

export default function Recommendations({ shortlist, counties }: { shortlist: Shortlist; counties: County[] }) {
  const [selectedId, setSelectedId] = useState(shortlist.candidates[0]?.countyId);
  const selected = shortlist.candidates.find(row => row.countyId === selectedId);
  const shared = selected ? shortlist.candidates.filter(row => row.countyId !== selected.countyId &&
    row.route === selected.route && row.from.id === selected.from.id && row.to.id === selected.to.id) : [];
  return <section className="panel recommendations">
    <h2>Where to build next</h2>
    <p>Counties where it may be worth looking for new public fast charging locations. This statewide view uses the full dataset.</p>
    {selected ? <>
      <div className="recommendation-layout">
        <div className="recommendation-map">
          <svg viewBox="0 0 350 230" role="img" aria-label={`${selected.route} gap between ${selected.from.city} and ${selected.to.city}, highlighting ${selected.county} County`}>
            {counties.map(county => <path key={county.id} d={county.path} fillRule="evenodd"
              className={county.id === selected.countyId ? "corridor-county highlighted" : "corridor-county"} />)}
            <polyline className="corridor-line" points={selected.coordinates.map(([lng, lat]) => `${x(lng)},${y(lat)}`).join(" ")} />
            {[selected.from, selected.to].map(station => <circle key={station.id} r="3.1"
              cx={x(station.coordinates[0])} cy={y(station.coordinates[1])} className="corridor-station">
              <title>{station.name}</title>
            </circle>)}
          </svg>
        </div>
        <div className="recommendation-details" aria-live="polite">
          <h3>{selected.county} County · {selected.route}</h3>
          <p className="gap-value"><strong>{decimal.format(selected.gapMiles)}</strong> miles between listed fast charging locations</p>
          <p>Review {selected.route} between {selected.from.city} and {selected.to.city}. About {decimal.format(selected.countyMiles)} miles of this stretch run through {selected.county} County.</p>
          {shared.length > 0 && <p className="shared-gap">This gap also crosses {shared.map(row => row.county).join(", ")} County on the shortlist.</p>}
          <dl className="corridor-endpoints">
            {[selected.from, selected.to].map(station => <div key={station.id}>
              <dt>{station.city}, {station.state}</dt><dd>{station.name}</dd>
            </div>)}
          </dl>
        </div>
      </div>
      <div className="table-scroll" role="region" aria-label="Charging feasibility shortlist table" tabIndex={0}><table>
        <caption>Counties ranked by the longest gap, then by the number of fully electric vehicles</caption>
        <thead><tr><th scope="col">County</th><th scope="col">Route</th><th scope="col">Gap (mi)</th><th scope="col">Within county (mi)</th>
          <th scope="col">Fully electric vehicles</th><th scope="col">Fast charging locations</th><th scope="col">Fast plugs</th><th scope="col">Vehicles per plug</th></tr></thead>
        <tbody>{shortlist.candidates.map(row => <tr key={row.countyId}>
          <th scope="row"><button type="button" aria-pressed={selectedId === row.countyId} onClick={() => setSelectedId(row.countyId)}>{row.county}</button></th>
          <td>{row.route}</td><td>{decimal.format(row.gapMiles)}</td><td>{decimal.format(row.countyMiles)}</td>
          <td>{count.format(row.bev)}</td><td>{count.format(row.dcFastSites)}</td><td>{count.format(row.dcFastPorts)}</td>
          <td>{row.evsPerPort === null ? "No public plugs" : decimal.format(row.evsPerPort)}</td>
        </tr>)}</tbody>
      </table></div>
    </> : <p>No counties met both the vehicles-per-plug and highway gap criteria in these records.</p>}
    <details className="corridor-method">
      <summary>How we measured the gaps</summary>
      <p>Counties entered the screen when they had more EVs per Level 2 or DC fast port than the statewide ratio, or had registered EVs and zero qualifying ports. Gaps follow continuous federal corridor geometry between consecutive listed DC fast stations within {shortlist.stationOffsetMiles} straight-line mile of the route. At least {shortlist.minimumCountyOverlapMiles} route mile must fall inside a county. Sections beyond the first or last matched station have uncertain coverage and are excluded.</p>
      <p>Route distances are estimates. Confirm driving access, operating hours, compatibility, traffic and grid capacity before making siting decisions.</p>
      <p>Federal corridor designations: {shortlist.corridorDesignationsDate}. AFDC station snapshots: Washington {shortlist.washingtonChargingDate}, Oregon and Idaho {shortlist.neighborChargingDate}.</p>
    </details>
  </section>;
}
