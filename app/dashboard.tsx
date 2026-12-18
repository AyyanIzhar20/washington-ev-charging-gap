"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";

import Gap from "./gap";
import Ownership from "./ownership";
import { RangeView, Charging, modelYears } from "./breakdowns";
import Recommendations, { type Shortlist } from "./recommendations";
import { Roll, TabIndicator, useDashboardMotion } from "./motion";
import {
  defaults,
  filteredFleet,
  summarize,
  type County,
  type Filters,
  type Fleet,
  type History,
  type Station,
} from "./metrics";
import { projectName, vehicleTypes } from "./story";

const topics = [
  {
    name: "Charging gap",
    tabs: ["County map", "EVs vs. plugs", "County table"],
  },
  {
    name: "Ownership",
    tabs: ["Registrations", "Vehicle mix", "Brands & models"],
  },
  {
    name: "Public charging",
    tabs: ["Charging speed", "Networks"],
  },
  {
    name: "Electric range",
    tabs: ["By brand", "By model year"],
  },
  {
    name: "Build next",
    tabs: ["Corridor map", "Evidence"],
  },
];
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const filterNames: Record<keyof Filters, string> = {
  make: "Brand",
  type: "Vehicle type",
  from: "First model year",
  to: "Last model year",
  level: "Plug type",
  network: "Network",
};
const gapFilters: (keyof Filters)[] = [
  "make",
  "type",
  "from",
  "to",
  "level",
  "network",
];
const viewFilters: Record<string, (keyof Filters)[]> = {
  "County map": gapFilters,
  "EVs vs. plugs": gapFilters,
  "County table": gapFilters,
  Registrations: ["type"],
  "Brands & models": ["make", "type", "from", "to"],
  Networks: ["level", "network"],
  "Charging speed": ["network"],
  "By brand": ["from", "to"],
  "By model year": ["make", "from", "to"],
};
const dateLabel = (s: string) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(s));
function Icon({ path }: { path: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
export default function Dashboard({
  counties,
  fleet,
  stations,
  history,
  benchmark,
  dates,
  shortlist,
}: {
  counties: County[];
  fleet: Fleet[];
  stations: Station[];
  history: History[];
  benchmark: number;
  dates: { ev: string; charging: string };
  shortlist: Shortlist;
}) {
  const [topicIndex, setTopic] = useState(0),
    [tabIndex, setTab] = useState(0);
  const topic = topics[topicIndex],
    view = topic.tabs[tabIndex];
  const [county, setCounty] = useState(""),
    [filters, setFilters] = useState(defaults);
  const [rangeType, setRangeType] = useState("BEV"),
    [filterOpen, setFilterOpen] = useState(false),
    [menu, setMenu] = useState(false);
  const [pending, startTransition] = useTransition();
  const [group, setGroup] = useState("Brand");
  const [restored, setRestored] = useState(false);
  useLayoutEffect(() => {
    function restoreView() {
      const [section, tab, option] = window.location.hash.slice(1).split("/");
      const index = Math.max(0, topics.findIndex((item) => slug(item.name) === section));
      const tabs = topics[index].tabs;
      setTopic(index);
      setTab(Math.max(0, tabs.findIndex((name) => slug(name) === tab)));
      setRangeType(option === "phev" ? "PHEV" : "BEV");
      setGroup(option === "model" ? "Model" : "Brand");
      setRestored(true);
    }
    restoreView();
    window.addEventListener("hashchange", restoreView);
    return () => window.removeEventListener("hashchange", restoreView);
  }, []);
  useEffect(() => {
    if (!restored) return;
    const url = new URL(window.location.href);
    const option = topic.name === "Electric range" ? rangeType :
      view === "Brands & models" ? group : "";
    url.hash = [topic.name, view, option].filter(Boolean).map(slug).join("/");
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [restored, topic, view, rangeType, group]);
  const [direction, setDirection] = useState(1);
  useDashboardMotion(view, menu);
  function changeTab(next: number) {
    setDirection(next >= tabIndex ? 1 : -1);
    startTransition(() => setTab(next));
  }
  const toggle = useRef<HTMLButtonElement>(null),
    side = useRef<HTMLElement>(null),
    sources = useRef<HTMLDialogElement>(null);
  const sectionTitle = useRef<HTMLHeadingElement>(null);
  function closeMenu() {
    setMenu(false);
    requestAnimationFrame(() => toggle.current?.focus());
  }
  useEffect(() => {
    if (!menu) return;
    side.current
      ?.querySelector<HTMLButtonElement>('[aria-current="page"]')
      ?.focus();
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sources.current?.open) closeMenu();
    };
    const resize = () => {
      if (innerWidth >= 768) setMenu(false);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("resize", resize);
    };
  }, [menu]);
  function navigate(index: number) {
    setMenu(false);
    setFilterOpen(false);
    startTransition(() => {
      setTopic(index);
      setTab(0);
    });
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() =>
      sectionTitle.current?.focus({ preventScroll: true }),
    );
  }
  const fields = viewFilters[view] ?? [];
  const choices = useMemo(() => {
    const years = [...new Set(fleet.map((r) => r.year))]
      .filter(Boolean)
      .sort((a, b) => a - b)
      .map(String);
    return {
      make: [...new Set(fleet.map((r) => r.make))].filter(Boolean).sort(),
      type: Object.keys(vehicleTypes),
      from: years,
      to: years,
      level: ["level2", "fast"],
      network: [...new Set(stations.map((r) => r.network))].sort(),
    };
  }, [fleet, stations]);
  function display(key: keyof Filters, v: string) {
    return key === "type"
      ? vehicleTypes[v]
      : key === "level"
        ? v === "fast"
          ? "Fast"
          : "Standard (Level 2)"
        : v;
  }
  const update = (k: keyof Filters, v: string) =>
    setFilters((previous) => ({ ...previous, [k]: v }));
  const rows = useMemo(
    () => summarize(counties, fleet, stations, filters),
    [counties, fleet, stations, filters],
  );
  const currentFleet = useMemo(
    () =>
      filteredFleet(
        fleet,
        topicIndex === 3
          ? {
              ...filters,
              type: rangeType,
              make: view === "By brand" ? "" : filters.make,
            }
          : filters,
        county,
      ),
    [fleet, topicIndex, filters, county, rangeType, view],
  );
  const active = fields.filter((k) => filters[k]);
  const sourcesButton = (
    <button className="source-btn" onClick={() => sources.current?.showModal()}>
      <Icon path="M4 4h12a3 3 0 013 3v14H7a3 3 0 01-3-3V4z M4 17h15 M8 8h7m-7 4h5" />
      Data sources
    </button>
  );
  return (
    <div className="atlas">
      <header className="mobile-head" inert={menu}>
        <button
          ref={toggle}
          aria-label="Open navigation"
          aria-controls="rail"
          aria-expanded={menu}
          onClick={() => setMenu(true)}
        >
          <Icon path="M3 6h18M3 12h18M3 18h18" />
        </button>
        {projectName}
      </header>
      {menu && (
        <button
          className="scrim"
          aria-label="Dismiss navigation"
          onClick={closeMenu}
        />
      )}
      <aside id="rail" ref={side} className={"rail" + (menu ? " open" : "")}>
        <div className="brand">
          <span>{projectName}</span>
          <button
            className="drawer-close"
            aria-label="Close navigation"
            onClick={closeMenu}
          >
            ×
          </button>
        </div>
        <nav aria-label="Atlas topics">
          {topics.map((item, i) => (
            <button
              key={item.name}
              aria-current={i === topicIndex ? "page" : undefined}
              onClick={() => navigate(i)}
            >
              <Roll>{item.name}</Roll>
            </button>
          ))}
        </nav>
        <div className="rail-foot">{sourcesButton}</div>
      </aside>
      <main inert={menu}>
        <div className="workspace">
          <div className="workspace-head">
            <h1 ref={sectionTitle} tabIndex={-1}>
              {topic.name}
            </h1>
            <div className="toolbar">
              {topicIndex !== 4 && (
                <select
                  aria-label="County"
                  value={county}
                  onChange={(e) => setCounty(e.target.value)}
                >
                  <option value="">All Washington counties</option>
                  {counties.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} County
                    </option>
                  ))}
                </select>
              )}
              {fields.length > 0 && (
                <button
                  className="filter-btn"
                  aria-expanded={filterOpen}
                  onClick={() => setFilterOpen(!filterOpen)}
                >
                  <Icon path="M3 7h7m4 0h7M3 17h11m4 0h3 M10 4v6m4 4v6" />
                  Filters{active.length > 0 && " (" + active.length + ")"}
                </button>
              )}
            </div>
          </div>
          <div className="tabs" role="tablist" aria-label={topic.name}>
            {topic.tabs.map((name, i) => (
              <button
                key={name}
                id={"tab-" + i}
                role="tab"
                aria-controls="analysis"
                aria-selected={i === tabIndex}
                tabIndex={i === tabIndex ? 0 : -1}
                onClick={() => changeTab(i)}
                onKeyDown={(e) => {
                  const keys: Record<string, number> = {
                    ArrowRight: (i + 1) % topic.tabs.length,
                    ArrowLeft: (i + topic.tabs.length - 1) % topic.tabs.length,
                    Home: 0,
                    End: topic.tabs.length - 1,
                  };
                  if (e.key in keys) {
                    e.preventDefault();
                    const next = keys[e.key];
                    changeTab(next);
                    document.getElementById("tab-" + next)?.focus();
                  }
                }}
              >
                <Roll>{name}</Roll>
              </button>
            ))}
            <TabIndicator active={view} />
          </div>
          {filterOpen && fields.length > 0 && (
            <div className="filter-panel">
              {fields.map((k) => (
                <label key={k}>
                  {filterNames[k]}
                  <select
                    value={filters[k]}
                    onChange={(e) => update(k, e.target.value)}
                  >
                    <option value="">All</option>
                    {choices[k]
                      .filter((v) => view !== "By model year" || (k !== "from" && k !== "to") ||
                        v === filters[k] || (+v >= modelYears[0] && +v <= modelYears[1]))
                      .filter((v) =>
                        k === "from"
                          ? !filters.to || +v <= +filters.to
                          : k === "to"
                            ? !filters.from || +v >= +filters.from
                            : true,
                      )
                      .map((v) => (
                        <option value={v} key={v}>
                          {display(k, v)}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            </div>
          )}
          {(active.length > 0 || (county && topicIndex !== 4)) && (
            <div className="chips">
              {county && topicIndex !== 4 && (
                <button onClick={() => setCounty("")}>
                  {counties.find((c) => c.id === county)?.name} County ×
                </button>
              )}
              {active.map((k) => (
                <button key={k} onClick={() => update(k, "")}>
                  {filterNames[k]} · {display(k, filters[k])} ×
                </button>
              ))}
            </div>
          )}
          <section
            id="analysis"
            role="tabpanel"
            aria-labelledby={"tab-" + tabIndex}
            className="panel"
            aria-busy={pending}
          >
            <div
              className={
                direction > 0
                  ? "chart-surface slide-forward"
                  : "chart-surface slide-back"
              }
              key={view}
            >
              {topicIndex === 0 && (
                <Gap
                  view={view}
                  rows={rows}
                  county={county}
                  select={setCounty}
                  benchmark={benchmark}
                />
              )}
              {topicIndex === 1 && (
                <Ownership
                  view={view}
                  fleet={currentFleet}
                  history={history}
                  group={group}
                  setGroup={setGroup}
                  county={county}
                  type={filters.type}
                />
              )}
              {topicIndex === 2 && (
                <Charging
                  view={view}
                  stations={stations}
                  county={county}
                  filters={filters}
                  counties={counties}
                />
              )}
              {topicIndex === 3 && (
                <>
                  <div className="segment range-switch">
                    {Object.entries(vehicleTypes).map(([k, v]) => (
                      <button
                        key={k}
                        aria-pressed={rangeType === k}
                        onClick={() => setRangeType(k)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <RangeView key={rangeType} view={view} fleet={currentFleet} />
                </>
              )}
              {topicIndex === 4 && (
                <Recommendations
                  view={view}
                  counties={counties}
                  shortlist={shortlist}
                />
              )}
            </div>
          </section>
          <footer>
            {topicIndex === 0 ||
            topicIndex === 3 ||
            view === "Brands & models" ? (
              <span>Registration snapshot · {dateLabel(dates.ev)}</span>
            ) : null}
            {topicIndex === 0 || topicIndex === 2 || topicIndex === 4 ? (
              <span>Charging inventory · {dateLabel(dates.charging)}</span>
            ) : null}
          </footer>
        </div>
      </main>
      <dialog
        ref={sources}
        onClick={(e) => {
          if (e.target === sources.current) sources.current.close();
        }}
      >
        <h2>Data sources</h2>
        <p>
          Washington Department of Licensing registrations and monthly county
          history. Current registrations are dated {dateLabel(dates.ev)}.
        </p>
        <p>
          Public Level 2 and DC fast ports come from the Alternative Fuels Data
          Center inventory of {dateLabel(dates.charging)}. One plug serves one
          vehicle at a time.
        </p>
        <p>
          County boundaries come from the U.S. Census Bureau. Highway gaps
          follow federal alternative fuel corridors.
        </p>
        <button className="filter-btn" onClick={() => sources.current?.close()}>
          Close
        </button>
      </dialog>
    </div>
  );
}
