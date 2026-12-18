import { useEffect, useState, type CSSProperties } from "react";
import { Empty } from "./charts";
import { Heading } from "./motion";
import { count } from "./story";
import palette from "./palette.json";
import styles from "./vehicle-mix.module.css";

type Month = { month: string; label: string; bev: number; phev: number };

function share({ bev, phev }: Month) {
  return bev + phev ? (100 * bev) / (bev + phev) : null;
}

function Composition({ row, percent }: { row: Month; percent: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const squares = Math.round(percent);
  // Round once so that both displayed percentages always add up to 100.
  const tenths = Math.round(percent * 10);
  const groups = [
    { label: "Fully electric (BEV)", value: row.bev, pct: tenths, color: "var(--bev)" },
    { label: "Plug-in hybrid (PHEV)", value: row.phev, pct: 1000 - tenths, color: "var(--phev)" },
  ];
  const active = hover === null ? null : groups[hover < squares ? 0 : 1];
  return (
    <div className={styles.composition}>
      <figure className={styles.waffle}>
        <svg viewBox="0 0 98 98" role="img"
          aria-label={squares + " of 100 squares represent fully electric EVs, " + (100 - squares) + " represent plug-in hybrids."}
          onPointerLeave={() => setHover(null)}>
          {Array.from({ length: 100 }, (_, i) => (
            <rect key={i} width="8" height="8" rx="1.3"
              x={(i % 10) * 10} y={90 - Math.floor(i / 10) * 10}
              fill={groups[i < squares ? 0 : 1].color}
              onPointerEnter={() => setHover(i)} />
          ))}
        </svg>
        {active && hover !== null && (
          <div className={styles.tooltip} style={{ top: (hover < 50 ? "12%" : "64%") }}>
            {active.label} · {(active.pct / 10).toFixed(1)}%<br />
            {count.format(active.value)} of {count.format(row.bev + row.phev)} EVs
          </div>
        )}
        <figcaption>1 square ≈ 1% of registered EVs</figcaption>
      </figure>
      <div className={styles.summary}>
        {groups.map((group) => (
          <div className={styles.metric} key={group.label}>
            <strong key={group.pct}>{(group.pct / 10).toFixed(1)}%</strong>
            <h3>{group.label}</h3>
            <span>{count.format(group.value)} of {count.format(row.bev + row.phev)} EVs</span>
          </div>
        ))}
        <div className={styles.legend} aria-hidden="true">
          {groups.map((group) => (
            <span key={group.label}><i style={{ background: group.color }} />{group.label}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Timeline({ series, index, select, pause }: {
  series: Month[];
  index: number;
  select: (index: number) => void;
  pause: () => void;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const last = series.length - 1;
  const position = (i: number) => (100 * i) / last + "%";
  const values = series.map(share);
  const path = values.map((value, i) => {
    if (value === null) return "";
    return (values[i - 1] == null ? "M" : "L") + i + " " + (100 - value);
  }).join(" ");
  const describe = (i: number) => series[i].label + " · " +
    (values[i] == null ? "No EVs" : values[i].toFixed(1) + "% fully electric");
  return (
    <div className={styles.timeline}>
      <svg viewBox={"0 0 " + last + " 100"} preserveAspectRatio="none" aria-hidden="true">
        <path d={path} fill="none" stroke="var(--bev)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className={styles.track}><div style={{ width: position(index) }} /></div>
      {series.map(({ month, label }, i) => {
        const year = Number(month.slice(0, 4));
        const january = month.slice(5, 7) === "01";
        const milestone = i === last || (january && !(year % 2) && last - i >= 12);
        if (!january && !milestone) return null;
        return (
          <div key={month} aria-hidden="true" style={{ left: position(i) }}
            className={styles.tick} data-even={year % 2 === 0} data-end={i === last}>
            {january && <span>{year}</span>}
            {milestone && <>
              <i />
              <b>{i === last ? label : year} · {values[i] == null ? "—" : values[i].toFixed(1) + "%"}</b>
            </>}
          </div>
        );
      })}
      <div className={styles.thumb} style={{ left: position(index) }} />
      <input type="range" min={0} max={last} step={1} value={index}
        aria-label="Vehicle mix month" aria-valuetext={describe(index)}
        onPointerDown={pause}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const fraction = (event.clientX - bounds.left - 9) / (bounds.width - 18);
          setPreview(Math.round(Math.max(0, Math.min(1, fraction)) * last));
        }}
        onPointerLeave={() => setPreview(null)}
        onPointerUp={() => setPreview(null)}
        onKeyDown={() => setPreview(null)}
        onChange={(event) => select(event.currentTarget.valueAsNumber)} />
      {preview !== null && (
        <div className={styles.hoverDate} style={{ left: "clamp(105px, " + position(preview) + ", 100% - 105px)" }}>
          {describe(preview)}
        </div>
      )}
    </div>
  );
}

export default function VehicleMix({ series, county }: { series: Month[]; county: string }) {
  const last = series.length - 1;
  const [selected, setSelected] = useState(last);
  const [playing, setPlaying] = useState(false);
  const index = Math.min(selected, last);
  const row = series[index];
  const percent = row ? share(row) : null;
  useEffect(() => setPlaying(false), [county]);
  useEffect(() => {
    if (!playing) return;
    if (index === last) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setSelected(index + 1), 300);
    return () => window.clearTimeout(timer);
  }, [index, last, playing]);
  function select(i: number) {
    setPlaying(false);
    setSelected(i);
  }
  function toggle() {
    if (!playing && index === last) setSelected(0);
    setPlaying(!playing);
  }
  const date = row && (
    <time dateTime={row.month} className={styles.date}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 2v6m10-6v6M3 10h18M7 14h4" />
      </svg>
      {row.label}
    </time>
  );
  return (
    <div className={styles.mix} style={{ "--bev": palette.ramp[4], "--phev": palette.ramp[1] } as CSSProperties}>
      <div className={styles.header}>
        <Heading>What share of EVs are fully electric?</Heading>
        {date}
      </div>
      <p className="subtitle">Share of registered EVs by vehicle type at month-end</p>
      {!row ? <Empty>No monthly observations for this selection.</Empty> :
        percent === null ? <div className={styles.noData}><Empty>No EVs registered in {row.label}. Select another month.</Empty></div> :
        <Composition row={row} percent={percent} />}
      {last > 0 && (
        <div className={styles.player}>
          <div className={styles.controls}>
            {date}
            <button aria-label="Previous month" disabled={!index} onClick={() => select(index - 1)}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3h2v14H3zM16 3v14L6 10z" /></svg>
            </button>
            <button className={styles.play} aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d={playing ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M5 2v16l13-8z"} /></svg>
            </button>
            <button aria-label="Next month" disabled={index === last} onClick={() => select(index + 1)}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15 3h2v14h-2zM4 3v14l10-7z" /></svg>
            </button>
          </div>
          <Timeline series={series} index={index} select={select} pause={() => setPlaying(false)} />
        </div>
      )}
    </div>
  );
}
