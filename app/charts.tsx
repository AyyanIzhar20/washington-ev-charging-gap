"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { count, decimal } from "./story";

export function ChartSurface({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<{
    label: string;
    x: number;
    y: number;
  } | null>(null);
  const bubble = useRef<HTMLDivElement>(null);
  function show(target: EventTarget | null, x?: number, y?: number) {
    const mark =
      target instanceof Element
        ? target.closest<HTMLElement>("[data-tip]")
        : null;
    if (!mark?.dataset.tip) {
      setTip(null);
      return;
    }
    const bounds = mark.getBoundingClientRect();
    setTip({
      label: mark.dataset.tip,
      x: x ?? bounds.left + bounds.width / 2,
      y: y ?? bounds.top,
    });
  }
  useLayoutEffect(() => {
    if (!tip || !bubble.current) return;
    const el = bubble.current;
    el.style.left =
      Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, tip.x + 12)) + "px";
    el.style.top =
      Math.max(
        8,
        Math.min(
          innerHeight - el.offsetHeight - 8,
          tip.y + el.offsetHeight + 20 < innerHeight
            ? tip.y + 14
            : tip.y - el.offsetHeight - 10,
        ),
      ) + "px";
  }, [tip]);
  useEffect(() => {
    const hide = () => setTip(null);
    const outside = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest("[data-tip]")))
        hide();
    };
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      document.removeEventListener("pointerdown", outside);
    };
  }, []);
  return (
    <div
      className="chart-surface"
      onPointerMove={(e) => {
        if (e.pointerType !== "touch") show(e.target, e.clientX, e.clientY);
      }}
      onPointerLeave={() => setTip(null)}
      onClick={(e) =>
        show(e.target, e.clientX || undefined, e.clientY || undefined)
      }
      onFocus={(e) => show(e.target)}
      onBlur={() => setTip(null)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setTip(null);
      }}
    >
      {children}
      {tip && (
        <div ref={bubble} className="tooltip" role="tooltip">
          {tip.label}
        </div>
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty" role="status">
      {children}
    </div>
  );
}
export function usePlotWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const resize = () => setWidth(Math.max(200, Math.round(el.clientWidth)));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export type Sample = {
  time: number;
  label: string;
  value: number | null;
  detail: string;
};
export function LineChart({
  samples,
  unit,
  percent = false,
  dots = false,
}: {
  samples: Sample[];
  unit: string;
  percent?: boolean;
  dots?: boolean;
}) {
  const { ref, width } = usePlotWidth();
  const [active, setActive] = useState<number | null>(null);
  const left = 55,
    right = width - 18,
    top = 30,
    bottom = 234;
  const minTime = samples[0]?.time ?? 0,
    maxTime = samples.at(-1)?.time ?? 0;
  const max = percent ? 100 : Math.max(1, ...samples.map((p) => p.value ?? 0));
  const step = 10 ** Math.floor(Math.log10(max));
  const ceiling = percent ? 100 : Math.ceil(max / step) * step;
  const x = (time: number) =>
    maxTime === minTime
      ? (right + left) / 2
      : left + ((time - minTime) * (right - left)) / (maxTime - minTime);
  const y = (value: number) => bottom - (value / ceiling) * (bottom - top);
  const path = samples
    .map((p, i) =>
      p.value === null
        ? ""
        : (samples[i - 1]?.value == null ? "M" : "L") +
          x(p.time) +
          " " +
          y(p.value),
    )
    .join(" ");
  const tickCount = Math.min(samples.length, width < 480 ? 3 : 6);
  const ticks = Array.from(
    { length: tickCount },
    (_, i) =>
      samples[
        Math.round((i * (samples.length - 1)) / Math.max(1, tickCount - 1))
      ],
  );
  return (
    <div ref={ref} className="plot">
      <svg viewBox={`0 0 ${width} 270`} aria-label={unit} role="group">
        <text x={left} y="13">
          {unit}
        </text>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line
              className="grid"
              x1={left}
              x2={right}
              y1={y(ceiling * f)}
              y2={y(ceiling * f)}
            />
            <text x={left - 8} y={y(ceiling * f) + 4} textAnchor="end">
              {decimal.format(ceiling * f)}
              {percent && "%"}
            </text>
          </g>
        ))}
        {ticks.map((p, i) => (
          <text
            key={p.time}
            x={x(p.time)}
            y="257"
            textAnchor={
              i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"
            }
          >
            {p.label}
          </text>
        ))}
        <path className="trend" d={path} />
        {samples.map((p, i) => {
          const start = i ? (x(samples[i - 1].time) + x(p.time)) / 2 : left - 5;
          const end =
            i + 1 < samples.length
              ? (x(samples[i + 1].time) + x(p.time)) / 2
              : right + 5;
          return (
            <g
              key={p.time}
              data-tip={p.detail}
              aria-label={p.detail}
              tabIndex={0}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
            >
              {p.value !== null &&
                (dots || i === active || samples.length === 1) && (
                  <circle
                    cx={x(p.time)}
                    cy={y(p.value)}
                    r={i === active ? 5 : 3}
                    fill="var(--blue)"
                  />
                )}
              <rect
                x={start}
                y={top}
                width={Math.max(1, end - start)}
                height={bottom - top + 3}
                fill="transparent"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Ranking({
  rows,
}: {
  rows: { name: string; value: number; detail: string }[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="rank-list">
      {rows.map((row) => (
        <div
          className="rank-row"
          key={row.name}
          tabIndex={0}
          data-tip={row.detail}
          aria-label={row.detail}
        >
          <span>{row.name}</span>
          <div className="track">
            <i style={{ width: (100 * row.value) / max + "%" }} />
          </div>
          <b>{count.format(row.value)}</b>
        </div>
      ))}
    </div>
  );
}
