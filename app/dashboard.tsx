"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Breakdowns from "./breakdowns";
import Ownership from "./ownership";
import Recommendations, { type Shortlist } from "./recommendations";
import { defaults, emptyTotals, filteredFleet, ports, ratio, summarize } from "./metrics";
import type { County, Filters, Fleet, History, Station, Totals } from "./metrics";
import { questions, rankCorrelation, vehicleTypes } from "./story";

const number = new Intl.NumberFormat("en-US");
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const palette = ["#d8e9dd", "#a5cdb8", "#65a68c", "#267c65", "#104d40"];
const noPorts = "#afbaca";
const tabs = [
  { id: "overview", label: "Overview" },
  { id: "history", label: "History" },
  { id: "breakdowns", label: "Breakdowns" },
  { id: "counties", label: "Counties" },
  { id: "recommendations", label: "Build next" },
] as const;
type Tab = (typeof tabs)[number]["id"];
const color = (value: number | null) => value === null ? noPorts :
  palette[value < 15 ? 0 : value < 30 ? 1 : value < 45 ? 2 : value < 60 ? 3 : 4];
const magnitude = (value: number) => Math.log10(value + 1);
const displayRatio = (value: number | null) => value === null ? "No matching plugs" : decimal.format(value);

function Select({ label, value, onChange, options }: {
  label: string; value: string; onChange: (value: string) => void; options: [string, string][];
}) {
  const id = useId();
  return <div className="select-field">
    <label htmlFor={id}>{label}</label>
    <div className="select-control">
      <select id={id} value={value} data-filtered={Boolean(value)} onChange={event => onChange(event.target.value)}>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </div>
  </div>;
}

function countyDescription(name: string, row: Totals) {
  return `${name}: ${number.format(row.evs)} electric vehicles, ${number.format(ports(row))} public plugs and ${number.format(row.stations)} charging locations. ${displayRatio(ratio(row))}${ports(row) ? " vehicles per plug" : ""}.${row.missing ? " Some locations have missing plug counts." : ""}`;
}

export default function Dashboard({ counties, fleet, stations, history, benchmark, dates, shortlist }: {
  counties: County[]; fleet: Fleet[]; stations: Station[]; history: History[];
  benchmark: number; dates: { ev: string; charging: string }; shortlist: Shortlist;
}) {
  const [county, setCounty] = useState("");
  const [filters, setFilters] = useState(defaults);
  const [search, setSearch] = useState("");
  const [hovered, setHovered] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [jump, setJump] = useState<{ id: string } | null>(null);
  const tabButtons = useRef<Partial<Record<Tab, HTMLButtonElement>>>({});

  useEffect(() => {
    if (!jump) return;
    const heading = document.getElementById(jump.id);
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [jump]);
  function selectTab(id: Tab) {
    if (id === activeTab) return;
    setHovered("");
    setActiveTab(id);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function goToQuestion(question: (typeof questions)[number]) {
    setHovered("");
    setActiveTab(question.tab);
    setJump({ id: question.id });
  }

  function handleTabKey(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const targets: Record<string, number> = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const id = tabs[target].id;
    selectTab(id);
    tabButtons.current[id]?.focus({ preventScroll: true });
  }
  const rows = useMemo(() => summarize(counties, fleet, stations, filters), [counties, fleet, stations, filters]);
  const selected = rows.find(row => row.id === county);
  const active = rows.find(row => row.id === hovered) || selected;
  const ranked = rows.filter(row => ports(row) > 0).sort((a, b) => ratio(b)! - ratio(a)!);
  const highest = ranked[0];
  const lowest = ranked.at(-1);
  const countyWithoutPlugs = rows.filter(row => row.evs > 0 && ports(row) === 0);
  const relationship = rankCorrelation(rows.map(row => [row.evs, ports(row)]));
  const selectedFleet = useMemo(() => filteredFleet(fleet, filters, county), [fleet, filters, county]);
  const hasVehicles = rows.some(row => row.evs > 0);
  const totals = selected || rows.reduce((result, row) => {
    for (const key of Object.keys(result) as (keyof Totals)[]) result[key] += row[key];
    return result;
  }, emptyTotals());
  const makeOptions = useMemo(() => [...new Set(fleet.map(row => row.make))].filter(Boolean).sort(), [fleet]);
  const networkOptions = useMemo(() => [...new Set(stations.map(row => row.network))].sort(), [stations]);
  const years = useMemo(() => [...new Set(fleet.map(row => row.year))].filter(Boolean).sort((a, b) => a - b).map(String), [fleet]);
  const options = (all: string, values: string[]): [string, string][] => [["", all], ...values.map((value): [string, string] => [value, value])];
  const update = (key: keyof Filters) => (value: string) => setFilters(previous => ({ ...previous, [key]: value }));
  const selectCounty = (id: string) => setCounty(previous => previous === id ? "" : id);
  const maxPorts = Math.max(1000, ...rows.map(ports));
  const maxEvs = Math.max(100000, ...rows.map(row => row.evs), benchmark * maxPorts);
  const chartX = (value: number) => 64 + 351 * magnitude(value) / magnitude(maxPorts);
  const chartY = (value: number) => 212 - 176 * magnitude(value) / magnitude(maxEvs);
  const reference = [0, 1, 3, 10, 30, 100, 300, 1000, maxPorts].filter(value => value <= maxPorts);
  const table = [...rows].filter(row => (!county || county === row.id) && row.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (ratio(b) ?? -1) - (ratio(a) ?? -1) || a.name.localeCompare(b.name));
  const filterSummary = [
    filters.make || "All brands", vehicleTypes[filters.type] || "Fully electric + plug-in hybrid",
    filters.from || filters.to ? `${filters.from || years[0]}–${filters.to || years.at(-1)}` : "All model years",
    filters.level === "fast" ? "Fast plugs" : filters.level === "level2" ? "Standard plugs" : "Standard + fast plugs",
    filters.network || "All networks",
  ];
  const activeFilterCount = Number(Boolean(county)) + Object.values(filters).filter(Boolean).length;
  const interaction = (id: string) => ({
    tabIndex: 0,
    role: "button",
    "aria-pressed": county === id,
    onClick: () => selectCounty(id),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectCounty(id); }
    },
    onFocus: () => setHovered(id), onBlur: () => setHovered(""),
    onMouseEnter: () => setHovered(id), onMouseLeave: () => setHovered(""),
  });

  return <>
    <header className="masthead"><div className="container mast-inner">
      <a className="brand" href="#dashboard" onClick={() => selectTab("overview")}><span className="brand-icon" aria-hidden="true">ϟ</span> Washington EV Atlas</a>
      <div className="section-tabs" role="tablist" aria-label="Dashboard views">
        {tabs.map(({ id, label }, index) => <button key={id} type="button" role="tab" id={`tab-${id}`}
          aria-selected={activeTab === id} aria-controls={`panel-${id}`} tabIndex={activeTab === id ? 0 : -1}
          ref={button => { if (button) tabButtons.current[id] = button; }}
          onClick={() => selectTab(id)} onKeyDown={event => handleTabKey(event, index)}>{label}</button>)}
      </div>
    </div></header>
    <main className="container" id="dashboard">
      <section className="intro">
        <div><h1>Washington’s electric vehicle charging gap</h1><p>See how electric vehicle ownership has grown and where public charging is keeping pace.</p></div>
        <div className="snapshots"><span>Vehicle registrations <strong>{dates.ev}</strong></span><span>Public charging records <strong>{dates.charging}</strong></span></div>
      </section>
      {activeTab === "overview" && <nav className="question-index" aria-label="Questions this dashboard answers">
        <h2>Explore the charts</h2>
        <ul>{questions.map(question => <li key={question.id}><a href={`#${question.id}`} title={question.label} aria-label={`${question.title}. ${question.hint}. ${question.label}`} onClick={event => {
          event.preventDefault();
          goToQuestion(question);
        }}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d={question.icon} /></svg>
          <span>{question.title}<small>{question.hint}</small></span>
        </a></li>)}</ul>
      </nav>}
      <section className="filters" aria-label="Dashboard filters" hidden={activeTab === "recommendations"}>
        <div className="filter-heading">
          <h2 className="desktop-filter-heading">Filters</h2>
          <button type="button" className="filter-toggle" aria-controls="filter-fields" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
            {filtersOpen ? "Hide filters" : "Show filters"}{activeFilterCount > 0 && ` (${activeFilterCount} active)`}
          </button>
          <button type="button" className="reset-filters" onClick={() => { setCounty(""); setFilters(defaults); setSearch(""); setHovered(""); }}>Reset filters</button>
        </div>
        <div className="filter-groups" id="filter-fields" data-expanded={filtersOpen}>
          <fieldset><legend>Geography</legend><Select label="County" value={county} onChange={setCounty} options={[["", "All counties"], ...counties.map((c): [string, string] => [c.id, c.name])]} /></fieldset>
          <fieldset><legend>Vehicle filters</legend><div className="filter-fields">
            <Select label="Brand" value={filters.make} onChange={update("make")} options={options("All brands", makeOptions)} />
            <Select label="Vehicle type" value={filters.type} onChange={update("type")} options={[["", "All types"], ...Object.entries(vehicleTypes)]} />
            <Select label="First model year" value={filters.from} onChange={update("from")} options={options("Any", years.filter(y => !filters.to || Number(y) <= Number(filters.to)))} />
            <Select label="Last model year" value={filters.to} onChange={update("to")} options={options("Any", years.filter(y => !filters.from || Number(y) >= Number(filters.from)))} />
          </div></fieldset>
          <fieldset className="infrastructure-filters"><legend>Charging filters</legend><div className="filter-fields">
            <Select label="Plug type" value={filters.level} onChange={update("level")} options={[["", "Standard + fast"], ["level2", "Standard (Level 2)"], ["fast", "Fast"]]} />
            <Select label="Charging network" value={filters.network} onChange={update("network")} options={options("All networks", networkOptions)} />
          </div></fieldset>
        </div>
      </section>
      <section className="metrics" aria-label="Selected metrics" aria-live="polite" hidden={activeTab === "recommendations"}>
        <div className="metric"><span>Registered electric vehicles</span><strong>{number.format(totals.evs)}</strong><small>{filterSummary.slice(0, 3).join(" · ")}</small></div>
        <div className="metric"><span>Public charging plugs</span><strong>{number.format(ports(totals))}</strong><small>{filterSummary.slice(3).join(" · ")}</small></div>
        <div className="metric emphasis"><span>Vehicles per public plug</span><strong>{ratio(totals) === null ? "—" : displayRatio(ratio(totals))}</strong><small>{ports(totals) ? `${decimal.format(benchmark)} statewide, before filters` : "No matching plugs"}</small></div>
        <div className="metric"><span>Share of plugs that are fast</span><strong>{ports(totals) ? `${decimal.format(100 * totals.fast / ports(totals))}%` : "—"}</strong><small>{number.format(totals.stations)} charging locations</small></div>
      </section>
      <div role="tabpanel" id="panel-overview" aria-labelledby="tab-overview" tabIndex={0} hidden={activeTab !== "overview"}>
      <div className="charts overview-charts">
        <section className="panel chart map-chart story-section" aria-labelledby={questions[0].id}>
          <h2 id={questions[0].id} tabIndex={-1}>Vehicles per public plug</h2>
          <p className="story-answer">{highest && lowest && hasVehicles ? <>
            <strong>{highest.name}</strong> ranks highest ({displayRatio(ratio(highest))}){highest.id !== lowest.id && <> and <strong>{lowest.name}</strong> lowest ({displayRatio(ratio(lowest))})</>}.
          </> : hasVehicles ? "No counties have public plugs that match these filters." : "No electric vehicles match these filters."}
          {countyWithoutPlugs.length === 1 ? <> {countyWithoutPlugs[0].name} has vehicles but no matching plugs.</> :
            countyWithoutPlugs.length > 1 && <> {countyWithoutPlugs.length} counties have registered vehicles and no matching public plugs.</>}</p>
          <p>Darker = more vehicles per plug. Select a county for counts.</p>
          <svg viewBox="0 0 350 215" aria-label="Interactive Washington county map">
            {rows.map(row => <path key={row.id} d={row.path} fill={color(ratio(row))} fillRule="evenodd"
              className={row.id === county || row.id === hovered ? "map-shape active" : "map-shape"} aria-label={countyDescription(row.name, row)}
              {...interaction(row.id)}><title>{countyDescription(row.name, row)}</title></path>)}
          </svg>
          <div className="legend map-legend">{["Under 15", "15 to under 30", "30 to under 45", "45 to under 60", "60+", "No plugs"].map((label, i) =>
            <span key={label}><i style={{ background: palette[i] || noPorts }} />{label}</span>)}</div>
          <div className="county-readout" aria-live="polite">
            {active ? <><strong>{active.name} County</strong><span>{number.format(active.evs)} vehicles and {number.format(ports(active))} public plugs</span></> :
              <span>A charging location can have several plugs.</span>}
          </div>
        </section>
        <section className="panel chart scatter-chart story-section" aria-labelledby={questions[1].id}>
          <h2 id={questions[1].id} tabIndex={-1}>Vehicles and public plugs by county</h2>
          <p className="story-answer">{relationship === null ? "The current counts vary too little to compare counties." :
            relationship >= .3 ? "Counties with more electric vehicles generally have more public plugs." :
              relationship <= -.3 ? "In this selection, counties with more electric vehicles generally have fewer matching plugs." :
                "The current selection shows little relationship between vehicle and plug counts."}</p>
          <p>One dot per county. Axis steps grow as counts rise.</p>
          <svg viewBox="0 0 442 252" aria-label="Interactive scatter plot of county electric vehicles and charging plugs">
            {[0, 100, 1000, 10000, 100000].map(tick => <g key={tick}>
              <line className="gridline" x1="64" x2="415" y1={chartY(tick)} y2={chartY(tick)} />
              <text x="58" y={chartY(tick) + 4} textAnchor="end">{number.format(tick)}</text>
            </g>)}
            {[0, 10, 100, 1000].map(tick => <text key={tick} x={chartX(tick)} y="230" textAnchor="middle">{number.format(tick)}</text>)}
            <text x="64" y="20">Registered vehicles</text><text x="240" y="247" textAnchor="middle">Public charging plugs</text>
            <polyline className="baseline" points={reference.map(x => `${chartX(x)},${chartY(x * benchmark)}`).join(" ")} />
            {rows.map(row => <circle key={row.id} cx={chartX(ports(row))} cy={chartY(row.evs)}
              r={row.id === county || row.id === hovered ? 8 : 5} fill={color(ratio(row))} className={row.id === county || row.id === hovered ? "dot active" : "dot"}
              aria-label={countyDescription(row.name, row)} {...interaction(row.id)}>
              <title>{countyDescription(row.name, row)}</title></circle>)}
          </svg>
          <p className="baseline-key"><i aria-hidden="true" />Statewide reference · {decimal.format(benchmark)} vehicles per plug</p>
          <p className="focus-line">{active ? countyDescription(active.name, active) : "Counties above the line have more vehicles per plug than the statewide reference."}</p>
          <details className="story-details"><summary>Explore details: how we compared counties</summary><p>The chart compares all counties at one point in time. The county filter highlights a county. Vehicle and charging filters update the counts.{relationship !== null && <> The rank correlation is {relationship.toFixed(2)} on a scale from −1 to 1.</>}</p></details>
        </section>
      </div>
      <div className="story-next"><button type="button" onClick={() => selectTab("counties")}>Explore county details</button>
        <button type="button" onClick={() => goToQuestion(questions[2])}>Next: How ownership has grown</button></div>
      </div>
      <div role="tabpanel" id="panel-history" aria-labelledby="tab-history" tabIndex={0} hidden={activeTab !== "history"}>
      <Ownership history={history} fleet={selectedFleet} county={county} type={filters.type} place={selected?.name || "Washington"} />
      <div className="story-next"><button type="button" onClick={() => goToQuestion(questions[4])}>Next: Driving range and charging</button></div>
      </div>
      <div role="tabpanel" id="panel-breakdowns" aria-labelledby="tab-breakdowns" tabIndex={0} hidden={activeTab !== "breakdowns"}>
      <Breakdowns fleet={selectedFleet} stations={stations} filters={filters} county={county} counties={counties} />
      <div className="story-next"><button type="button" onClick={() => selectTab("recommendations")}>Next: Where to build</button></div>
      </div>
      <div role="tabpanel" id="panel-counties" aria-labelledby="tab-counties" tabIndex={0} hidden={activeTab !== "counties"}>
      <section className="panel county-table">
        <div className="filter-heading"><h2>Explore county details</h2><label>Search counties<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
        <div className="table-scroll" role="region" aria-label="County details table" tabIndex={0}><table><thead><tr><th>County</th><th>Electric vehicles</th><th>Standard plugs</th><th>Fast plugs</th><th>Charging locations</th><th>Vehicles per plug</th><th>Range reported</th></tr></thead>
          <tbody>{table.map(row => <tr key={row.id}><th scope="row"><button aria-pressed={county === row.id} onClick={() => selectCounty(row.id)}>{row.name}</button></th>
            <td>{number.format(row.evs)}</td><td>{number.format(row.level2)}</td><td>{number.format(row.fast)}</td><td>{number.format(row.stations)}</td>
            <td>{displayRatio(ratio(row))}{row.missing > 0 && " · Incomplete counts"}</td>
            <td>{row.evs ? `${number.format(row.reported)} of ${number.format(row.evs)} (${decimal.format(100 * row.reported / row.evs)}%)` : "No matching vehicles"}</td></tr>)}</tbody>
        </table></div>{!table.length && <p>No counties match this view. Change the county filter or clear the search.</p>}
      </section>
      </div>
      <div role="tabpanel" id="panel-recommendations" aria-labelledby="tab-recommendations" tabIndex={0} hidden={activeTab !== "recommendations"}>
        <Recommendations shortlist={shortlist} counties={counties} />
      </div>
      <details className="story-details glossary"><summary>What these terms mean</summary>
        <dl>
          <div><dt>Fully electric vehicle (BEV)</dt><dd>Runs on electricity stored in a battery.</dd></div>
          <div><dt>Plug-in hybrid (PHEV)</dt><dd>Can run on electricity and also has a gasoline engine.</dd></div>
          <div><dt>Charging plug or port</dt><dd>One place for a vehicle to charge. A charging location can offer several plugs.</dd></div>
          <div><dt>Standard and fast charging</dt><dd>This dashboard counts public Level 2 plugs and direct-current fast charging plugs (DC fast).</dd></div>
          <div><dt>Charging network</dt><dd>The company or service that connects a group of charging locations.</dd></div>
        </dl>
      </details>
      <footer>Sources: <a href="https://data.wa.gov/d/f6w7-q2d2">Washington DOL</a>, <a href="https://afdc.energy.gov/data_download">AFDC</a>, and <a href="https://www.census.gov/programs-surveys/popest.html">U.S. Census Bureau</a>.</footer>
    </main>
  </>;
}
