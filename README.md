# Washington EV adoption and public charging gap

This project compares registered electric vehicles with available public charging across Washington's 39 counties. Its headline measure is registered EVs per public Level 2 or DC fast charging port.

- [Project plan](PROJECT_PLAN.md)
- [County dataset](data/wa_county_ev_charging.csv)
- [Data sources, methodology, and rebuild instructions](data/README.md)
- [Data validation results](data/validation.json)

The processed datasets are ready to use. Rebuilding requires the source snapshots described in the data documentation.

## Run the dashboard locally

Use Node.js 20.9 or later. From the project root, run `npm ci` and `npm run dev`, then open [localhost:3000](http://localhost:3000). Run `npm run build` to check the production build.

The county map and scatter plot share selections. Vehicle filters affect registrations, and infrastructure filters affect ports. Monthly history uses county and vehicle type.
