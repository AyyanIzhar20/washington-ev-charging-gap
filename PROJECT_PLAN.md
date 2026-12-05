# Washington EV adoption and the public charging gap

Where does public charging supply appear low relative to the number of EVs registered locally, and which counties merit a closer look for DC fast charging? The dashboard will cover all 39 Washington counties. County comparisons will show the EV registration date and charging inventory date alongside the results.

## Metrics and filter behavior

The headline metric is registered EVs divided by available public Level 2 plus DC fast ports. Compute the statewide value from summed counts. Show the numerator, denominator, port mix and distinct station count in the tooltip. Count each qualifying AFDC station ID once even if the site offers both levels. Preserve Level 1 counts as supporting inventory. Use `level2_dc_fast_ports` and `evs_per_level2_dc_fast_port` in the county summary for the default charts and rankings.

| Control | Applies to | Expected result |
|---|---|---|
| County | Vehicles and infrastructure | Map, charts, KPIs and detail table use the same geographic selection. |
| Vehicle filters — make, model year, BEV/PHEV | EV records | Selecting Tesla changes the numerator and retains all qualifying ports. Model year describes the current fleet. |
| Infrastructure filters — level and network | Station records and their port counts | Selecting DC fast counts only DC fast ports, including at mixed-level stations. Selecting a network retains all qualifying EVs. Offer Level 2 and DC fast for the headline ratio. |

Apply both filter groups independently before dividing. Label the numerator and denominator with the active selections. A positive port count and zero matching EVs gives zero. A zero denominator gives a blank ratio and a “No matching ports” label. Identify missing port data separately. Historical charts use county and available vehicle-type fields; indicate which controls apply when a source lacks make, model year or network.

## Range reporting

Keep every eligible registration in fleet counts, including vehicles with zero or missing range. Use positive reported ranges for range statistics. Put coverage directly on the chart and in tooltips, for example “Range reported for 420 of 1,000 EVs (42%).” Show sample sizes for each make or model-year comparison and a “No reported range” state for empty groups. Combine subgroup means using the number of vehicles with reported range. Explain that Washington DOL no longer maintains BEV range and that reporting coverage can change across model years.

## Dashboard and presentation

- Place the county map beside a linked EV-versus-port scatter plot. Show the statewide benchmark and label outliers with their underlying counts.
- Support the main comparison with monthly registration history, make/model rankings, BEV/PHEV mix, range by model year, a make-by-model-year heatmap, port mix, network breakdowns and a searchable county table.
- End with **Where to build next**. Use the full statewide snapshot for a reproducible shortlist of up to five counties for DC fast charging feasibility review. Keep it visibly labeled as a statewide result when users explore filters elsewhere.

### How to choose the shortlist

1. Use a dated official Alternative Fuel Corridors highway layer. Identify corridors intersecting each county and map existing available public DC fast sites along those routes. Record the route, search distance and data date. Review gaps across county boundaries so a nearby site in the next county is considered.
2. Screen corridor counties for above-statewide EVs per Level 2 plus DC fast port, or registered EVs with zero such ports. Distinguish overlapping indicators of need by reporting absolute BEV count, existing DC fast sites and ports, and the longest observed route distance between qualifying fast-charging sites. Flag uncertain coverage at route endpoints.
3. Prioritize verified corridor gaps by descending gap distance, then BEV count as a tie-breaker. Publish the candidate table and one evidence-based sentence per county explaining which route warrants review. Include fewer than five if the evidence supports fewer. County ratios measure public supply relative to local registrations; traffic, site access, uptime and grid capacity require further investigation before siting.

## Delivery and acceptance checks

| Week | Work and owner | Acceptance check |
|---|---|---|
| 1 | Hassan updates the existing data build and gathers corridor geometry. Maryam designs the filter groups and chart labels. Ayyan defines shared county selection. | Reconcile the new denominator to the Level 2 and DC fast source totals. Verify one mixed-level site, a zero-port county and a model-year group with missing range. |
| 2 | Ayyan integrates the KPIs, map, scatter plot and historical trend using the proposed Next.js and TypeScript stack. | Tesla alone preserves the baseline port count. A network alone preserves the baseline EV count. Combined selections match independent sums. |
| 3 | Add supporting charts, table, range coverage and corridor shortlist. | Missing-range records remain in adoption totals. Confirm every shortlisted county's route, gap and station counts against the map. |
| 4 | All three team members test, document and present the findings. | Deliver the deployed dashboard, documented datasets, rebuild scripts, methods report and presentation. Check mobile layout, keyboard navigation, filter reset and empty states. |
