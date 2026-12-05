# Washington EV adoption and public charging data

Join the processed files on `county_fips`, a five-character Census county identifier. The county summary and GeoJSON each contain all 39 Washington counties.

| File | Grain and use |
|---|---|
| `wa_county_ev_charging.csv` | One row per county. EV and station counts, public ports by level, population, and charging ratios. |
| `wa_public_charging_stations.csv` | One row per AFDC station ID. Coordinates, network, connectors, access flag, port counts, and county assignment method. |
| `wa_county_fleet_breakdown.csv` | One row per county, model year, make, model, and EV type. Includes vehicle count, count with reported range, and their mean range. Weight group means by `range_reported_evs` when combining them. |
| `wa_county_ev_history.csv` | One row per county and observed month. Includes registered BEVs, PHEVs, total EVs, and growth relative to the same month a year earlier where available. |
| `wa_counties.geojson` | Washington county polygons for the dashboard map. |
| `wa_corridor_shortlist.json` | Statewide DC fast charging feasibility shortlist, endpoint stations, and mapped gaps. |
| `validation.json` | Snapshot dates, source totals, and unmatched-record and assignment counts. |

## Source snapshots

- [Washington DOL EV Population Data](https://data.wa.gov/Transportation/Electric-Vehicle-Population-Data/f6w7-q2d2), October 31, 2026. The raw CSV is a projection of the fields used in the build. The JSON files preserve the source metadata and a separate count query by vehicle type for Washington addresses.
- [Washington DOL county registration history](https://data.wa.gov/d/3d5d-sdqb), January 2017 through October 2026. Monthly totals sum the source's vehicle-use categories.
- [AFDC All Stations API](https://developer.nlr.gov/docs/transportation/alt-fuel-stations-v1/all/), retrieved December 1, 2026, with `state=WA`, `fuel_type=ELEC`, `access=public`, and `status=E`. The scope follows AFDC's public classification and includes public stations flagged for access restrictions. Those flags are retained in the station file.
- [Census 2025 county population estimates](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/counties/totals/co-est2025-alldata.csv), July 1, 2025, and [2025 county cartographic boundaries](https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_county_500k.zip).
- [USDOT National Transportation Atlas Database Alternative Fuel Corridors](https://services.arcgis.com/xOi1kZaI0eWDREZv/ArcGIS/rest/services/NTAD_Alternative_Fuel_Corridors/FeatureServer/0), Round 8 designations updated January 16, 2025 and retrieved December 5, 2026. The GeoJSON in `data/raw/alternative_fuel_corridors.geojson` includes 29 Washington, 28 Oregon, and 59 Idaho EV corridor features with either ready or pending designations. The neighboring-state features support follow-up analysis near the state line. The current charging station export covers Washington.

## Counting and coverage

- County EV counts include current BEVs and PHEVs with Washington addresses and a county that matches the Census file. The 17 Washington-address records without a county match are counted in the audit. Vehicle identifiers are used to validate uniqueness and are omitted from processed files.
- One AFDC ID counts as one station. Public port totals sum Level 1, Level 2, and DC fast ports. Blank counts for individual levels contribute zero to the reported total. The audit tracks stations missing counts at every level. Station coordinates assigned 3,246 locations to counties. Seattle station 165339 was assigned to King County using ZIP 98136, which was associated with only King County in the matched Washington registration records.
- Use `level2_dc_fast_ports` for the headline denominator and `evs_per_level2_dc_fast_port` for the county ratio. `level2_dc_fast_stations` counts each station ID with at least one qualifying port once. The statewide ratio in `validation.json` divides county-assigned EVs by county-assigned qualifying ports.
- Ratios with a zero denominator are blank. Garfield has registered EVs and zero available public ports in this export. The snapshot dates differ by 31 days. The resulting ratio describes reported public supply relative to registered vehicles and cannot measure charging demand, reliability, or queues.
- A range of zero is treated as missing for range analysis. All matched vehicles contribute to registration totals. DOL no longer maintains BEV range, so compare reported-range counts with fleet counts before interpreting means.

## Rebuild from the saved snapshots

The inputs are in `data/raw/`. With Python installed, run these commands from the project root:

```powershell
python -m pip install pandas "shapely>=2" pyshp
python build_dataset.py
```

The build checks DOL totals against the separate source count query and reconciles AFDC station and port totals before writing the processed files.

## Rebuild the corridor shortlist

The corridor build uses the processed Washington county summary and station inventory, the federal corridor GeoJSON, the saved Washington AFDC response, and AFDC DC fast responses for Oregon and Idaho retrieved December 5, 2026. The named neighboring inputs are `data/raw/afdc-dc-fast-OR.json` and `data/raw/afdc-dc-fast-ID.json`. Request `fuel_type=ELEC`, `access=public`, `status=E`, and `ev_charging_level=dc_fast` for each state. [AFDC station API](https://developer.nlr.gov/docs/transportation/alt-fuel-stations-v1/all/)

```powershell
python -m pip install "shapely>=2" pyproj
python build_corridor_shortlist.py 2026-12-05
```

Counties qualify for review if their EV-to-port ratio exceeds the statewide baseline or they have registered EVs and zero qualifying ports. The script measures gaps between stations within one straight-line mile of continuous corridor lines in UTM Zone 10N. Each gap must overlap a qualifying county by at least one route mile. It picks the longest observed gap per county and ranks up to five counties by gap length, then BEV count. A gap can cross multiple counties. The endpoint records and simplified line geometry support reference checks in the dashboard. Unbracketed corridor stretches, disconnected geometry, international coverage, and driving detours are outside the measured gaps.
