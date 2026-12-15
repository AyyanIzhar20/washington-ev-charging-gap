"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { select } from "d3-selection";
import {
  zoom,
  zoomIdentity,
  type ZoomBehavior,
  type ZoomTransform,
} from "d3-zoom";
import "d3-transition";
import { Plot, type Catalog, type Figure, type PlotHandle } from "./plot";

export type MapCounty = {
  id: string;
  name: string;
  value?: number | null;
  detail: string;
};
export function AtlasMap({
  counties,
  selected,
  choose,
  route,
}: {
  counties: MapCounty[];
  selected: string;
  choose?: (id: string) => void;
  route?: string;
}) {
  const frame = useRef<HTMLDivElement>(null),
    scene = useRef<HTMLDivElement>(null);
  const behavior = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const home = useRef<ZoomTransform>(zoomIdentity);
  const [catalog, setCatalog] = useState<Catalog>();
  const [hover, setHover] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);
  const [index, setIndex] = useState(0);
  const ready = useCallback((h: PlotHandle) => setCatalog(h.catalog), []);
  const rows = useMemo(
    () => new Map(counties.map((r) => [r.id, r])),
    [counties],
  );
  const customize = useCallback(
    (fig: Figure, assets: Catalog) => {
      for (const shape of fig.layout.shapes ?? []) {
        const id = String(shape.name),
          value = rows.get(id)?.value;
        shape.fillcolor = route
          ? selected === id
            ? assets.colors[1]
            : assets.colors[0]
          : value == null
            ? assets.noPorts
            : assets.colors[Math.min(4, Math.floor(value / 15))];
      }
      if (route) fig.data = [structuredClone(assets.routes[route].data[0])];
    },
    [rows, selected, route],
  );
  const shapes = catalog?.figures.countyMap.layout.shapes ?? [];
  const routeData = route ? catalog?.routes[route] : undefined;
  const entries = useMemo(
    () =>
      routeData
        ? [
            {
              id: "route",
              detail: (routeData.data[0] as { hovertext: string }).hovertext,
            },
            ...(routeData.data[1] as { hovertext: string[] }).hovertext.map(
              (text, i) => ({ id: String(i), detail: text }),
            ),
          ]
        : counties,
    [counties, routeData],
  );
  function move(transform: ZoomTransform, animate = true) {
    if (!frame.current || !behavior.current) return;
    const el = select(frame.current);
    el.interrupt();
    if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      el.transition().duration(300).call(behavior.current.transform, transform);
    else el.call(behavior.current.transform, transform);
  }
  function scaleBy(k: number) {
    if (!frame.current || !behavior.current) return;
    const el = select(frame.current);
    el.interrupt();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      el.call(behavior.current.scaleBy, k);
    else el.transition().duration(220).call(behavior.current.scaleBy, k);
  }
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const host = select(el);
    const controller = zoom<HTMLDivElement, unknown>()
      .scaleExtent([1, 18])
      .clickDistance(4)
      .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : !e.button))
      .on("start", () => setHover(null))
      .on("zoom", (e) => {
        const layer = scene.current;
        if (layer) {
          layer.style.transform =
            "translate(" +
            e.transform.x +
            "px," +
            e.transform.y +
            "px) scale(" +
            e.transform.k +
            ")";
          layer.style.setProperty("--inverse-scale", String(1 / e.transform.k));
        }
      });
    behavior.current = controller;
    const resize = () => {
      controller.translateExtent([
        [0, 0],
        [el.clientWidth, el.clientHeight],
      ]);
    };
    resize();
    host.call(controller).on("dblclick.zoom", null);
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => {
      host.interrupt().on(".zoom", null);
      observer.disconnect();
      behavior.current = null;
    };
  }, []);
  useEffect(() => {
    const el = frame.current;
    if (!el || !catalog) return;
    let previousWidth = 0;
    const fit = (animate: boolean) => {
      const w = el.clientWidth,
        h = el.clientHeight;
      let target = zoomIdentity;
      if (routeData) {
        const [left, top, right, bottom] = routeData.bounds;
        const k = Math.min(
          14,
          345 / (right - left + 24),
          225 / (bottom - top + 20),
        );
        const tx = Math.min(
          0,
          Math.max(
            w * (1 - k),
            w / 2 - (k * w * ((left + right) / 2 + 8)) / 345,
          ),
        );
        const ty = Math.min(
          0,
          Math.max(
            h * (1 - k),
            h / 2 - (k * h * ((top + bottom) / 2 + 10)) / 225,
          ),
        );
        target = zoomIdentity.translate(tx, ty).scale(k);
      }
      home.current = target;
      move(target, animate);
      previousWidth = w;
    };
    fit(true);
    const observer = new ResizeObserver(() => {
      if (previousWidth !== el.clientWidth) fit(false);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [routeData, catalog]);
  const hoverAt = (text: string, e: React.PointerEvent | React.MouseEvent) => {
    if (e.buttons === 1 && e.type === "pointermove") return;
    const bounds = frame.current!.getBoundingClientRect();
    setHover({
      text,
      x: Math.max(
        4,
        Math.min(bounds.width - 210, e.clientX - bounds.left + 10),
      ),
      y: Math.max(4, Math.min(bounds.height - 76, e.clientY - bounds.top + 9)),
    });
  };
  const road = routeData?.data[0] as
    { x: number[]; y: number[]; hovertext: string } | undefined;
  const ends = routeData?.data[1] as
    | { x: number[]; y: number[]; text: string[]; hovertext: string[] }
    | undefined;
  return (
    <div className="atlas-map">
      <div
        className="map-viewport"
        ref={frame}
        tabIndex={0}
        role="group"
        aria-label={
          route ? "Highway fast charging gap" : "Washington county map"
        }
        aria-description="Use arrow keys to inspect locations, Enter to select, plus and minus to zoom, and Home to reset."
        onBlur={() => setHover(null)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "+" || e.key === "=") {
            e.preventDefault();
            scaleBy(1.5);
            return;
          }
          if (e.key === "-") {
            e.preventDefault();
            scaleBy(1 / 1.5);
            return;
          }
          if (e.key === "Home") {
            e.preventDefault();
            move(home.current);
            return;
          }
          if (e.key === "Escape") {
            setHover(null);
            return;
          }
          if (!entries.length) return;
          if (e.key === "Enter" && choose) {
            choose(entries[index % entries.length].id);
            return;
          }
          if (
            ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
          ) {
            e.preventDefault();
            const n =
              (index +
                (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) +
                entries.length) %
              entries.length;
            setIndex(n);
            setHover({ text: entries[n].detail, x: 8, y: 8 });
          }
        }}
      >
        <div className="map-scene" ref={scene}>
          <Plot
            name="countyMap"
            label="County boundaries"
            customize={customize}
            onReady={ready}
            map
          />
          <svg
            className="map-targets"
            viewBox="-8 -10 345 225"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {shapes.map((s) => {
              const id = String(s.name),
                r = rows.get(id);
              return (
                <path
                  key={id}
                  d={String(s.path)}
                  fillRule="evenodd"
                  data-county={id}
                  className={
                    id === selected || hover?.text === r?.detail
                      ? "selected"
                      : undefined
                  }
                  pointerEvents={route ? "none" : "all"}
                  onPointerMove={(e) => r && hoverAt(r.detail, e)}
                  onClick={(e) => {
                    if (r) {
                      choose?.(id);
                      hoverAt(r.detail, e);
                    }
                  }}
                />
              );
            })}
            {!route && (
              <g className="county-labels">
                {[
                  { name: "Mason", x: 67, y: 104 },
                  { name: "Adams", x: 261, y: 125 },
                  { name: "Garfield", x: 298, y: 162 },
                ].map((p) => (
                  <g key={p.name} transform={`translate(${p.x} ${p.y})`}>
                    <text className="map-place" textAnchor="middle">
                      {p.name}
                    </text>
                  </g>
                ))}
              </g>
            )}
            {road && (
              <polyline
                fill="none"
                stroke="transparent"
                strokeWidth="16"
                vectorEffect="non-scaling-stroke"
                points={road.x.map((x, i) => x + "," + road.y[i]).join(" ")}
                onPointerMove={(e) => hoverAt(road.hovertext, e)}
                onClick={(e) => hoverAt(road.hovertext, e)}
              />
            )}
            {ends?.x.map((x, i) => (
              <g key={i} transform={`translate(${x} ${ends.y[i]})`}>
                <g
                  className="map-stop"
                  onPointerMove={(e) => hoverAt(ends.hovertext[i], e)}
                  onClick={(e) => hoverAt(ends.hovertext[i], e)}
                >
                  <circle r="4" />
                  <text x="0" y={i ? 13 : -8} textAnchor="middle">
                    {ends.text[i]}
                  </text>
                </g>
              </g>
            ))}
          </svg>
        </div>
        {hover && (
          <output className="map-tip" style={{ left: hover.x, top: hover.y }}>
            {hover.text}
          </output>
        )}
      </div>
      <div className="map-tools" aria-label="Map controls">
        <button aria-label="Zoom in" onClick={() => scaleBy(1.5)}>
          +
        </button>
        <button aria-label="Zoom out" onClick={() => scaleBy(1 / 1.5)}>
          −
        </button>
        <button onClick={() => move(home.current)}>Reset view</button>
      </div>
    </div>
  );
}
