import { project } from "./geography";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Dashboard from "./dashboard";
import type { Shortlist } from "./recommendations";

type Ring = number[][];

async function csv(name: string) {
  const input = await readFile(join(process.cwd(), "data", name), "utf8");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') { field += char; i++; }
      else quoted = !quoted;
    } else if (!quoted && (char === "," || char === "\n")) {
      row.push(field);
      field = "";
      if (char === "\n") { rows.push(row); row = []; }
    } else if (char !== "\r" || quoted) field += char;
  }
  if (row.length || field) rows.push([...row, field]);
  const [headers, ...values] = rows;
  return values.map(cells => Object.fromEntries(headers.map((key, i) => [key, cells[i]])));
}

export default async function Page() {
  const [fleet, stations, history, geography, audit, shortlist] = await Promise.all([
    csv("wa_county_fleet_breakdown.csv"),
    csv("wa_public_charging_stations.csv"),
    csv("wa_county_ev_history.csv"),
    readFile(join(process.cwd(), "data/wa_counties.geojson"), "utf8"),
    readFile(join(process.cwd(), "data/validation.json"), "utf8"),
    readFile(join(process.cwd(), "data/wa_corridor_shortlist.json"), "utf8"),
  ]);
  const map = JSON.parse(geography) as { features: {
    properties: { county_fips: string; county: string };
    geometry: { type: "Polygon" | "MultiPolygon"; coordinates: Ring[] | Ring[][] };
  }[] };
  const counties = map.features.map(({ properties, geometry }) => {
    const rings = geometry.type === "Polygon" ? geometry.coordinates as Ring[] : (geometry.coordinates as Ring[][]).flat();
    const path = rings.map(ring => ring.map(([lng, lat], i) => {
      const [x, y] = project(lng, lat);
      return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join("") + "Z").join("");
    return { id: properties.county_fips, name: properties.county, path };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const dates = JSON.parse(audit);
  return <Dashboard counties={counties} benchmark={dates.statewide_evs_per_level2_dc_fast_port}
    shortlist={JSON.parse(shortlist) as Shortlist}
    dates={{ ev: dates.ev_snapshot_date, charging: dates.afdc_retrieved_date }}
    fleet={fleet.map(r => ({ county: r.county_fips, year: Number(r.model_year), make: r.make, model: r.model,
      type: r.ev_type, evs: Number(r.registered_evs), reported: Number(r.range_reported_evs),
      meanRange: r.mean_reported_range_miles ? Number(r.mean_reported_range_miles) : null }))}
    stations={stations.map(r => ({ county: r.county_fips, network: r.ev_network || "Unknown network",
      level2: Number(r.level2_ports), fast: Number(r.dc_fast_ports), missing: r.reported_port_counts_missing === "True" }))}
    history={history.map(r => ({ county: r.county_fips, month: r.month_end, bev: Number(r.bev), phev: Number(r.phev) }))} />;
}
