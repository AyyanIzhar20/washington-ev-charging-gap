export type Fleet = { county: string; year: number; make: string; model: string; type: string; evs: number; reported: number; meanRange: number | null };
export type Station = { county: string; network: string; level2: number; fast: number; missing: boolean };
export type County = { id: string; name: string; path: string };
export type History = { county: string; month: string; bev: number; phev: number };
export type Filters = { make: string; type: string; from: string; to: string; level: string; network: string };
export const defaults: Filters = { make: "", type: "", from: "", to: "", level: "", network: "" };
export type Totals = { evs: number; reported: number; stations: number; level2: number; fast: number; missing: number };

export const emptyTotals = (): Totals => ({ evs: 0, reported: 0, stations: 0, level2: 0, fast: 0, missing: 0 });
export const ports = (row: Totals) => row.level2 + row.fast;
export const ratio = (row: Totals) => ports(row) ? row.evs / ports(row) : null;

function matchesVehicle(row: Fleet, filters: Filters) {
  return (!filters.make || row.make === filters.make) &&
    (!filters.type || row.type === filters.type) &&
    (!filters.from || row.year >= Number(filters.from)) &&
    (!filters.to || row.year <= Number(filters.to));
}

function selectedPorts(row: Station, level: string) {
  return { level2: level === "fast" ? 0 : row.level2, fast: level === "level2" ? 0 : row.fast };
}

export function filteredFleet(fleet: Fleet[], filters: Filters, county: string) {
  return fleet.filter(row => (!county || row.county === county) && matchesVehicle(row, filters));
}

export function reportedRange(fleet: Fleet[], groupBy: "year" | "make") {
  const groups = new Map<string, { evs: number; reported: number; weightedMiles: number }>();
  for (const row of fleet) {
    const group = groupBy === "year" ? String(row.year) : row.make;
    const record = groups.get(group) ?? { evs: 0, reported: 0, weightedMiles: 0 };
    record.evs += row.evs;
    if (row.meanRange !== null && row.meanRange > 0) {
      record.reported += row.reported;
      record.weightedMiles += row.meanRange * row.reported;
    }
    groups.set(group, record);
  }
  return Array.from(groups, ([label, { evs, reported, weightedMiles }]) => ({
    label, evs, reported, meanRange: reported ? weightedMiles / reported : null,
  })).sort((a, b) => groupBy === "year" ? Number(b.label) - Number(a.label) : b.evs - a.evs);
}

export function portsByNetwork(stations: Station[], filters: Filters, county: string) {
  const networks = new Map<string, { level2: number; fast: number; stations: number; counties: Map<string, number> }>();
  for (const row of stations) {
    if (!row.county || (county && row.county !== county) || (filters.network && row.network !== filters.network)) continue;
    const { level2, fast } = selectedPorts(row, filters.level);
    if (!level2 && !fast) continue;
    const network = networks.get(row.network) ?? { level2: 0, fast: 0, stations: 0, counties: new Map<string, number>() };
    network.level2 += level2;
    network.fast += fast;
    network.stations += 1;
    network.counties.set(row.county, (network.counties.get(row.county) ?? 0) + level2 + fast);
    networks.set(row.network, network);
  }
  return Array.from(networks, ([network, counts]) => ({
    network, ...counts, ports: counts.level2 + counts.fast,
  })).sort((a, b) => b.ports - a.ports || a.network.localeCompare(b.network));
}

export function summarize(counties: County[], fleet: Fleet[], stations: Station[], filters: Filters) {
  const totals = new Map(counties.map(({ id }) => [id, emptyTotals()]));
  for (const row of fleet) {
    if (!matchesVehicle(row, filters)) continue;
    const county = totals.get(row.county);
    if (!county) continue;
    county.evs += row.evs;
    county.reported += row.reported;
  }
  for (const row of stations) {
    if (filters.network && row.network !== filters.network) continue;
    const county = totals.get(row.county);
    if (!county) continue;
    const { level2, fast } = selectedPorts(row, filters.level);
    county.level2 += level2;
    county.fast += fast;
    county.stations += Number(level2 + fast > 0);
    county.missing += Number(row.missing);
  }
  return counties.map(county => ({ ...county, ...totals.get(county.id)! }));
}
