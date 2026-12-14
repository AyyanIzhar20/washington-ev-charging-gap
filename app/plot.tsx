"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  Data,
  Layout,
  PlotlyHTMLElement,
  PlotMouseEvent,
} from "plotly.js";
import Skeleton from "./chart-skeleton";

type Trace = {
  x?: (string | number | null)[];
  y?: (string | number | null)[];
  hovertext?: string[];
  text?: string[];
  textposition?: "auto";
  marker?: {
    size: number[];
    color: string[];
    line: { color: string; width: number };
  };
};
// Figure dictionaries are validated by plotly.graph_objects during generation.
export type Figure = { data: Data[]; layout: Partial<Layout> };
export type Catalog = {
  figures: Record<string, Figure>;
  routes: Record<string, { data: Data[]; bounds: number[] }>;
  colors: string[];
  noPorts: string;
};
type Runtime = typeof import("plotly.js-basic-dist-min");
let bundle: Promise<{ lib: Runtime; catalog: Catalog }> | undefined;
function load() {
  return (bundle ??= Promise.all([
    import("plotly.js-basic-dist-min"),
    import("../.atlas-build/figures.json"),
  ])
    .then(([module, figures]) => ({
      lib: module.default ?? module,
      catalog: figures.default as unknown as Catalog,
    }))
    .catch((error) => {
      bundle = undefined;
      throw error;
    }));
}
export type PlotHandle = {
  node: PlotlyHTMLElement;
  lib: Runtime;
  catalog: Catalog;
};
export type Entry = { detail: string; key?: string };
type Props = {
  name: string;
  label: string;
  patches?: Partial<Trace>[];
  entries?: Entry[];
  height?: number;
  customize?: (base: Figure, catalog: Catalog) => void;
  onSelect?: (key: string) => void;
  onReady?: (handle: PlotHandle) => void;
  map?: boolean;
};
export function Plot({
  name,
  label,
  patches,
  entries = [],
  height = 300,
  customize,
  onSelect,
  onReady,
  map = false,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [resources, setResources] =
    useState<Awaited<ReturnType<typeof load>>>();
  const [failure, setFailure] = useState(false),
    [attempt, retry] = useState(0),
    [ready, setReady] = useState(false);
  const [inspect, setInspect] = useState<number | null>(null);
  const callbacks = useRef({ entries, onSelect, onReady });
  useLayoutEffect(() => {
    callbacks.current = { entries, onSelect, onReady };
  });
  useEffect(() => {
    let active = true;
    setFailure(false);
    load()
      .then((r) => {
        if (active) setResources(r);
      })
      .catch(() => {
        if (active) setFailure(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (!resources || !host.current) return;
    const node = host.current,
      { lib } = resources;
    let frame = 0;
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (node.classList.contains("js-plotly-plot")) lib.Plots.resize(node);
      });
    });
    resize.observe(node);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      lib.purge(node);
    };
  }, [resources]);
  useEffect(() => {
    if (!resources || !host.current) return;
    let alive = true;
    const { catalog, lib } = resources;
    const base = structuredClone(catalog.figures[name]);
    patches?.forEach((patch, i) => {
      Object.assign(base.data[i], patch);
      if (patch.hovertext)
        Object.assign(base.data[i], {
          hovertext: patch.hovertext.map((t) => t.replaceAll(" · ", "<br>")),
        });
    });
    customize?.(base, catalog);
    const node = host.current;
    function click(e: PlotMouseEvent) {
      const point = e.points[0];
      if (!point || !Number.isInteger(point.pointNumber)) return;
      const index = name === "speed" ? point.curveNumber : point.pointNumber;
      const entry = callbacks.current.entries[index];
      if (!entry) return;
      setInspect(index);
      if (entry.key) callbacks.current.onSelect?.(entry.key);
    }
    let marked: Element[] = [];
    function clear() {
      marked.forEach((el) => el.classList.remove("inspected-mark"));
      marked = [];
    }
    function highlight(event: PlotMouseEvent) {
      clear();
      const p = event.points[0];
      if (!p) return;
      const selector =
        name === "networks" || name === "speed" || name === "ranking"
          ? ".barlayer .trace"
          : ".scatterlayer .trace";
      const traces = node.querySelectorAll(selector);
      const active =
        name === "networks" ? Array.from(traces) : [traces[p.curveNumber]];
      for (const trace of active) {
        const mark = trace?.querySelectorAll(".point")[p.pointNumber];
        if (mark) {
          mark.classList.add("inspected-mark");
          marked.push(mark);
        }
      }
    }
    let graph: PlotlyHTMLElement | undefined;
    lib
      .react(node, base.data, base.layout, {
        displayModeBar: false,
        responsive: false,
        staticPlot: map,
        scrollZoom: false,
        doubleClick: false,
        displaylogo: false,
      })
      .then((g) => {
        if (!alive) return;
        graph = g;
        if (!map) {
          g.on("plotly_click", click);
          g.on("plotly_hover", highlight);
          g.on("plotly_unhover", clear);
        }
        setReady(true);
        setFailure(false);
        callbacks.current.onReady?.({ node: g, lib, catalog });
      })
      .catch(() => {
        if (alive) setFailure(true);
      });
    return () => {
      alive = false;
      graph?.removeAllListeners?.("plotly_click");
      graph?.removeAllListeners?.("plotly_hover");
      graph?.removeAllListeners?.("plotly_unhover");
    };
  }, [resources, name, patches, customize, map, attempt]);
  const current = inspect === null ? undefined : entries[inspect];
  return (
    <div
      className={"plot-shell" + (map ? " map-plot" : "")}
      style={map ? undefined : { minHeight: height }}
    >
      <div
        ref={host}
        className="plot-host"
        role="group"
        aria-label={label}
        style={{ height: map ? "100%" : height }}
        tabIndex={map ? -1 : 0}
        aria-description="Use left and right arrows to inspect values. Press Enter to select."
        onBlur={() => setInspect(null)}
        onFocus={() => {
          if (!map && entries.length) setInspect(0);
        }}
        onKeyDown={(e) => {
          if (!entries.length || map) return;
          if (e.key === "Escape") {
            setInspect(null);
            return;
          }
          if (e.key === "Enter" && current?.key) {
            onSelect?.(current.key);
            return;
          }
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            setInspect(
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? entries.length - 1
                  : Math.max(
                      0,
                      Math.min(
                        entries.length - 1,
                        (inspect ?? 0) + (e.key === "ArrowRight" ? 1 : -1),
                      ),
                    ),
            );
          }
        }}
      />
      {failure ? (
        <div className="plot-status">
          Chart could not load.{" "}
          <button onClick={() => retry((n) => n + 1)}>Retry</button>
        </div>
      ) : (
        !ready && (
          <div className="plot-status">
            <Skeleton />
          </div>
        )
      )}
      {!map && current && (
        <output className="plot-detail" aria-live="polite">
          {current.detail}
        </output>
      )}
    </div>
  );
}
