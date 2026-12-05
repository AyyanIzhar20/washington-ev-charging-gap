"""Screen county charging gaps along the saved federal EV corridor network."""

from collections import Counter, defaultdict
import csv
from datetime import date
import json
from pathlib import Path
import sys

from pyproj import Transformer
from shapely import get_parts, line_merge, union_all
from shapely.geometry import Point, shape
from shapely.ops import substring, transform
from shapely.strtree import STRtree


DATA = Path(__file__).resolve().parent / "data"
RAW = DATA / "raw"
METERS_PER_MILE = 1609.344
MAX_OFFSET_MILES = 1
MIN_COUNTY_OVERLAP_MILES = 1
PROJECT = Transformer.from_crs("EPSG:4326", "EPSG:32610", always_xy=True).transform
UNPROJECT = Transformer.from_crs("EPSG:32610", "EPSG:4326", always_xy=True).transform
ROUTE_TYPES = {"I": "I", "U": "US", "S": "SR"}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def read_csv(path):
    with path.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


def load_stations():
    records = {}
    for state, file in (("WA", "afdc.json"), ("OR", "afdc-dc-fast-OR.json"),
                        ("ID", "afdc-dc-fast-ID.json")):
        response = read_json(RAW / file)
        stations = response["fuel_stations"]
        if not stations or len(stations) != response["total_results"]:
            raise ValueError(f"Incomplete AFDC station response for {state}")
        for row in stations:
            if (row["state"], row["access_code"], row["status_code"], row["fuel_type_code"]) != (
                state, "public", "E", "ELEC"
            ):
                raise ValueError(f"Unexpected AFDC station scope: {row['id']}")
            if row["id"] in records:
                raise ValueError(f"Duplicate AFDC station ID: {row['id']}")
            if (row["ev_dc_fast_num"] or 0) > 0:
                records[row["id"]] = row
    return records


def corridor_lines():
    groups = defaultdict(list)
    wa_routes = set()
    for feature in read_json(RAW / "alternative_fuel_corridors.geojson")["features"]:
        props = feature["properties"]
        key = (props["ROADTYPE"], props["NUMBER"])
        groups[key].append(transform(PROJECT, shape(feature["geometry"])))
        if props["STATE"] == "WA":
            wa_routes.add(key)

    for road_type, number in sorted(wa_routes):
        # A meter of precision joins coincident endpoints across source features.
        # Disconnected or branched geometry is measured by continuous line only.
        merged = line_merge(union_all(groups[(road_type, number)], grid_size=1))
        for line in get_parts(merged):
            if line.length:
                yield f"{ROUTE_TYPES[road_type]}-{number}", line


def observed_gaps(records):
    located = [row for row in records.values()
               if row["longitude"] is not None and row["latitude"] is not None]
    positions = [transform(PROJECT, Point(row["longitude"], row["latitude"])) for row in located]
    tree = STRtree(positions)
    for route, line in corridor_lines():
        nearby = tree.query(line, predicate="dwithin",
                            distance=MAX_OFFSET_MILES * METERS_PER_MILE)
        stops = sorted((line.project(positions[i]), located[i]["id"]) for i in nearby)
        for (start, start_id), (end, end_id) in zip(stops, stops[1:]):
            if end - start < MIN_COUNTY_OVERLAP_MILES * METERS_PER_MILE:
                continue
            yield route, substring(line, start, end), start_id, end_id


def build(neighbor_snapshot):
    audit = read_json(DATA / "validation.json")
    baseline = audit["evs_with_county"] / audit["county_assigned_level2_dc_fast_ports"]
    boundaries = {
        feature["id"]: transform(PROJECT, shape(feature["geometry"]))
        for feature in read_json(DATA / "wa_counties.geojson")["features"]
    }
    eligible = {
        row["county_fips"]: row for row in read_csv(DATA / "wa_county_ev_charging.csv")
        if int(row["registered_evs"]) > baseline * int(row["level2_dc_fast_ports"])
    }
    records = load_stations()
    sites = Counter(row["county_fips"] for row in read_csv(DATA / "wa_public_charging_stations.csv")
                    if int(row["dc_fast_ports"]) > 0)

    def station(id):
        row = records[id]
        return {"id": id, "name": row["station_name"], "city": row["city"], "state": row["state"],
                "coordinates": [row["longitude"], row["latitude"]]}

    best = {}
    for route, gap, start, end in observed_gaps(records):
        for fips, row in eligible.items():
            within = gap.intersection(boundaries[fips]).length / METERS_PER_MILE
            length = gap.length / METERS_PER_MILE
            if within < MIN_COUNTY_OVERLAP_MILES or (fips in best and length <= best[fips]["gapMiles"]):
                continue
            best[fips] = {
                "county": row["county"], "countyId": fips, "route": route, "gapMiles": length,
                "countyMiles": within, "bev": int(row["bev"]), "dcFastSites": sites[fips],
                "dcFastPorts": int(row["dc_fast_ports"]),
                "evsPerPort": float(row["evs_per_level2_dc_fast_port"]) if row["level2_dc_fast_ports"] != "0" else None,
                "from": station(start), "to": station(end),
                "coordinates": [[round(lng, 5), round(lat, 5)]
                                for lng, lat in transform(UNPROJECT, gap.simplify(75)).coords],
            }
    ranked = sorted(best.values(), key=lambda row: (-row["gapMiles"], -row["bev"], row["county"]))[:5]
    for row in ranked:
        row["gapMiles"] = round(row["gapMiles"], 1)
        row["countyMiles"] = round(row["countyMiles"], 1)
    return {
        "corridorDesignationsDate": "2025-01-16",
        "washingtonChargingDate": audit["afdc_retrieved_date"],
        "neighborChargingDate": neighbor_snapshot,
        "stationOffsetMiles": MAX_OFFSET_MILES,
        "minimumCountyOverlapMiles": MIN_COUNTY_OVERLAP_MILES,
        "stationsByState": dict(Counter(row["state"] for row in records.values())),
        "stationsWithoutCoordinates": sum(row["latitude"] is None or row["longitude"] is None
                                          for row in records.values()),
        "candidates": ranked,
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python build_corridor_shortlist.py YYYY-MM-DD")
    snapshot = date.fromisoformat(sys.argv[1]).isoformat()
    output = DATA / "wa_corridor_shortlist.json"
    output.write_text(json.dumps(build(snapshot), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
