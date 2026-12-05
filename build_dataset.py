"""Build Washington county EV and charger data from the snapshots in data/raw."""

import io
import json
import re
from pathlib import Path
from zipfile import ZipFile

import pandas as pd
import shapefile
from shapely.geometry import Point, mapping, shape
from shapely.strtree import STRtree


DATA = Path(__file__).resolve().parent / "data"
RAW = DATA / "raw"
PORT_FIELDS = {
    "ev_level1_evse_num": "level1_ports",
    "ev_level2_evse_num": "level2_ports",
    "ev_dc_fast_num": "dc_fast_ports",
}
EV_TYPES = {
    "Battery Electric Vehicle (BEV)": "BEV",
    "Plug-in Hybrid Electric Vehicle (PHEV)": "PHEV",
}


def load_json(name):
    return json.loads((RAW / name).read_text(encoding="utf-8"))


def county_boundaries():
    with ZipFile(RAW / "counties.zip") as archive:
        stem = next(name[:-4] for name in archive.namelist() if name.endswith(".shp"))
        reader = shapefile.Reader(
            shp=io.BytesIO(archive.read(stem + ".shp")),
            shx=io.BytesIO(archive.read(stem + ".shx")),
            dbf=io.BytesIO(archive.read(stem + ".dbf")),
        )
        counties = {
            item.record.GEOID: (item.record.NAME, shape(item.shape.__geo_interface__))
            for item in reader.iterShapeRecords()
            if item.record.STATEFP == "53"
        }
    assert len(counties) == 39 and all(geom.is_valid for _, geom in counties.values())
    return dict(sorted(counties.items()))


def load_fleet(county_codes):
    fleet = pd.read_csv(RAW / "wa-ev.csv", dtype={"zip_code": str, "dol_vehicle_id": str})
    fleet = fleet.loc[fleet["state"].eq("WA")].copy()
    control = {item["ev_type"]: int(item["n"]) for item in load_json("wa-ev-control.json")}
    assert fleet["ev_type"].value_counts().to_dict() == control
    assert fleet["dol_vehicle_id"].notna().all() and fleet["dol_vehicle_id"].is_unique
    fleet["county_fips"] = fleet["county"].map(county_codes)
    fleet["ev_type"] = fleet["ev_type"].map(EV_TYPES)
    assert fleet["ev_type"].notna().all()
    fleet["range_miles"] = fleet["electric_range"].where(fleet["electric_range"].gt(0))
    return fleet


def load_stations(counties, fleet):
    afdc = load_json("afdc.json")
    stations = pd.DataFrame(afdc["fuel_stations"])
    assert len(stations) == afdc["total_results"] and stations["id"].is_unique
    for column, value in {"state": "WA", "status_code": "E", "access_code": "public",
                          "fuel_type_code": "ELEC"}.items():
        assert stations[column].eq(value).all()

    fips_codes = list(counties)
    tree = STRtree([geom for _, geom in counties.values()])
    zip_groups = fleet.dropna(subset=["county_fips"]).groupby("zip_code")["county_fips"]
    unambiguous_zips = zip_groups.agg(["first", "nunique"]).query("nunique == 1")["first"]

    def assign_county(station):
        if pd.notna(station.longitude) and pd.notna(station.latitude):
            matches = tree.query(Point(station.longitude, station.latitude), predicate="covered_by")
            if len(matches) == 1:
                return fips_codes[matches[0]], "coordinates"
        county = unambiguous_zips.get(station.zip)
        if county is not None:
            return county, "registration_zip"
        return None, "unassigned"

    assignments = [assign_county(row) for row in stations.itertuples(index=False)]
    stations[["county_fips", "county_assignment"]] = pd.DataFrame(assignments)
    stations["reported_port_counts_missing"] = stations[list(PORT_FIELDS)].isna().all(axis=1)
    stations = stations.rename(columns=PORT_FIELDS)
    for column in PORT_FIELDS.values():
        assert stations[column].dropna().ge(0).all()
        stations[column] = stations[column].fillna(0).astype(int)
    stations["public_ports"] = stations[list(PORT_FIELDS.values())].sum(axis=1)
    stations["level2_dc_fast_ports"] = stations["level2_ports"] + stations["dc_fast_ports"]
    assert stations["public_ports"].sum() == afdc["station_counts"]["fuels"]["ELEC"]["total"]
    stations["connector_types"] = stations["ev_connector_types"].apply(
        lambda values: "|".join(values or [])
    )
    return stations


def ratio(numerator, denominator, multiplier=1):
    return (multiplier * numerator / denominator.where(denominator.gt(0))).round(4)


def county_summary(counties, fleet, stations):
    result = pd.DataFrame(
        {"county": {fips: name for fips, (name, _) in counties.items()}}
    ).rename_axis("county_fips")
    population = pd.read_csv(RAW / "population.csv", encoding="latin-1",
                             dtype={"STATE": str, "COUNTY": str})
    population = population.loc[population["SUMLEV"].eq(50) & population["STATE"].eq("53")]
    pop_by_fips = population.set_index(population["STATE"] + population["COUNTY"])
    result["population_2025"] = pop_by_fips["POPESTIMATE2025"]
    assert result["population_2025"].gt(0).all()

    for category in EV_TYPES.values():
        count = fleet.loc[fleet["ev_type"].eq(category)].groupby("county_fips").size()
        result[category.lower()] = count.reindex(result.index, fill_value=0)
    result["registered_evs"] = result["bev"] + result["phev"]
    by_county = stations.groupby("county_fips")
    result["public_stations"] = by_county.size().reindex(result.index, fill_value=0)
    qualifying_stations = stations.loc[stations["level2_dc_fast_ports"].gt(0)]
    result["level2_dc_fast_stations"] = qualifying_stations.groupby("county_fips").size().reindex(
        result.index, fill_value=0
    )
    for column in [*PORT_FIELDS.values(), "public_ports", "level2_dc_fast_ports",
                   "reported_port_counts_missing"]:
        result[column] = by_county[column].sum().reindex(result.index, fill_value=0).astype(int)

    result["evs_per_level2_dc_fast_port"] = ratio(
        result["registered_evs"], result["level2_dc_fast_ports"]
    )
    result["evs_per_public_port"] = ratio(result["registered_evs"], result["public_ports"])
    result["evs_per_public_station"] = ratio(result["registered_evs"], result["public_stations"])
    result["evs_per_1000_residents"] = ratio(result["registered_evs"], result["population_2025"], 1000)
    result["public_ports_per_100000_residents"] = ratio(
        result["public_ports"], result["population_2025"], 100000
    )
    result["dc_fast_share_pct"] = ratio(result["dc_fast_ports"], result["public_ports"], 100)
    result["bevs_per_dc_fast_port"] = ratio(result["bev"], result["dc_fast_ports"])
    result["port_coverage"] = "reported_ports"
    result.loc[result["public_ports"].eq(0), "port_coverage"] = "zero_reported_ports"
    result.loc[result["reported_port_counts_missing"].gt(0), "port_coverage"] = "incomplete"
    assert result["registered_evs"].sum() == fleet["county_fips"].notna().sum()
    assert result["public_stations"].sum() == stations["county_fips"].notna().sum()
    assert result["public_ports"].sum() == stations.loc[stations["county_fips"].notna(), "public_ports"].sum()
    assert result["level2_dc_fast_ports"].eq(result["level2_ports"] + result["dc_fast_ports"]).all()
    return result.reset_index()


def registration_history(county_codes):
    history = pd.read_csv(RAW / "wa-ev-history.csv")
    history = history.loc[history["State"].eq("WA")].copy()
    history["county_fips"] = history["County"].map(county_codes)
    history["month_end"] = pd.to_datetime(history["Date"], format="%B %d %Y")
    count_fields = {
        "Battery Electric Vehicles (BEVs)": "bev",
        "Plug-In Hybrid Electric Vehicles (PHEVs)": "phev",
        "Electric Vehicle (EV) Total": "registered_evs",
    }
    history = history.rename(columns=count_fields)
    counts = list(count_fields.values())
    assert (history["bev"] + history["phev"]).eq(history["registered_evs"]).all()
    monthly = history.groupby(["county_fips", "month_end"], as_index=False)[counts].sum()
    prior = monthly[["county_fips", "month_end", "registered_evs"]].copy()
    prior["month_end"] += pd.offsets.MonthEnd(12)
    prior = prior.rename(columns={"registered_evs": "prior_year_evs"})
    monthly = monthly.merge(prior, on=["county_fips", "month_end"], how="left", validate="one_to_one")
    monthly["yoy_ev_growth_pct"] = ratio(
        monthly["registered_evs"] - monthly["prior_year_evs"], monthly["prior_year_evs"], 100
    )
    monthly["prior_year_evs"] = monthly["prior_year_evs"].astype("Int64")
    missing = history.loc[history["county_fips"].isna(), "registered_evs"]
    return monthly, {"rows": len(missing), "sum_of_monthly_ev_counts": int(missing.sum())}


def main():
    counties = county_boundaries()
    county_codes = {name: fips for fips, (name, _) in counties.items()}
    fleet = load_fleet(county_codes)
    stations = load_stations(counties, fleet)
    summary = county_summary(counties, fleet, stations)
    history, history_unmatched = registration_history(county_codes)
    metadata = load_json("wa-ev-metadata.json")
    period = metadata["metadata"]["custom_fields"]["Temporal"]["Period of Time"]
    ev_snapshot = pd.to_datetime(re.search(r"[A-Za-z]+ \d{1,2}, \d{4}", period).group()).date()

    fleet_breakdown = fleet.dropna(subset=["county_fips"]).groupby(
        ["county_fips", "model_year", "make", "model", "ev_type"], dropna=False, as_index=False
    ).agg(registered_evs=("dol_vehicle_id", "size"),
          range_reported_evs=("range_miles", "count"),
          mean_reported_range_miles=("range_miles", "mean"))
    fleet_breakdown["mean_reported_range_miles"] = fleet_breakdown["mean_reported_range_miles"].round(4)
    assert fleet_breakdown["registered_evs"].sum() == summary["registered_evs"].sum()
    station_fields = [
        "id", "county_fips", "county_assignment", "station_name", "city", "zip", "latitude",
        "longitude", "ev_network", "connector_types", "open_date", "restricted_access",
        *PORT_FIELDS.values(), "public_ports", "level2_dc_fast_ports", "reported_port_counts_missing",
    ]
    features = [
        {"type": "Feature", "id": fips, "properties": {"county_fips": fips, "county": name},
         "geometry": mapping(geom)}
        for fips, (name, geom) in counties.items()
    ]
    audit = {
        "ev_snapshot_date": str(ev_snapshot),
        "afdc_retrieved_date": "2026-12-01",
        "afdc_latest_station_update_utc": stations["updated_at"].max(),
        "population_reference_date": "2025-07-01",
        "county_count": len(summary),
        "wa_address_ev_records": len(fleet),
        "evs_with_county": int(summary["registered_evs"].sum()),
        "evs_without_county": int(fleet["county_fips"].isna().sum()),
        "afdc_public_available_stations": len(stations),
        "afdc_reported_public_ports": int(stations["public_ports"].sum()),
        "county_assigned_level2_dc_fast_ports": int(summary["level2_dc_fast_ports"].sum()),
        "county_assigned_level2_dc_fast_stations": int(summary["level2_dc_fast_stations"].sum()),
        "statewide_evs_per_level2_dc_fast_port": round(
            int(summary["registered_evs"].sum()) / int(summary["level2_dc_fast_ports"].sum()), 4
        ) if summary["level2_dc_fast_ports"].sum() else None,
        "station_county_assignment": stations["county_assignment"].value_counts().to_dict(),
        "unassigned_station_ids": stations.loc[stations["county_fips"].isna(), "id"].tolist(),
        "unassigned_station_ports": int(stations.loc[stations["county_fips"].isna(), "public_ports"].sum()),
        "stations_missing_all_port_counts": int(stations["reported_port_counts_missing"].sum()),
        "history_unmatched_counties": history_unmatched,
        "history_start": str(history["month_end"].min().date()),
        "history_end": str(history["month_end"].max().date()),
    }
    summary.to_csv(DATA / "wa_county_ev_charging.csv", index=False)
    stations[station_fields].sort_values("id").to_csv(DATA / "wa_public_charging_stations.csv", index=False)
    fleet_breakdown.to_csv(DATA / "wa_county_fleet_breakdown.csv", index=False)
    history.to_csv(DATA / "wa_county_ev_history.csv", index=False)
    (DATA / "wa_counties.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")),
        encoding="utf-8",
    )
    (DATA / "validation.json").write_text(json.dumps(audit, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(audit, indent=2))


if __name__ == "__main__":
    main()
