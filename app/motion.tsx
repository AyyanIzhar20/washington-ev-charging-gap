"use client";
import {
  Children,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Lenis from "lenis";

export function Roll({ children }: { children: string }) {
  return (
    <span className="roll">
      <span>{children}</span>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  const words = Children.toArray(children).join("").trim().split(/\s+/);
  return (
    <h2 data-reveal-heading="" aria-label={words.join(" ")}>
      {words.map((word, i) => (
        <span key={i} aria-hidden="true">
          <span className="word-mask">
            <span
              className="word"
              style={{ transitionDelay: Math.min(i, 9) * 24 + "ms" }}
            >
              {word}
            </span>
          </span>{" "}
        </span>
      ))}
    </h2>
  );
}

export function useDashboardMotion(view: string, menu: boolean) {
  const scroll = useRef<Lenis | null>(null);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    function setup() {
      scroll.current?.destroy();
      scroll.current = null;
      if (media.matches) return;
      scroll.current = new Lenis({
        autoRaf: true,
        lerp: 0.14,
        syncTouch: false,
        prevent: (node) =>
          Boolean(
            node.closest("dialog,.table-scroll,.tabs,.rail,select,textarea"),
          ),
        virtualScroll: ({ event }) => !event.ctrlKey && !event.metaKey,
      });
    }
    setup();
    media.addEventListener("change", setup);
    return () => {
      media.removeEventListener("change", setup);
      scroll.current?.destroy();
      scroll.current = null;
    };
  }, []);
  useEffect(() => {
    const instance = scroll.current;
    if (!instance) return;
    instance.reset();
    if (menu) instance.stop();
    else instance.start();
    const interrupt = () =>
      instance.reset();
    window.addEventListener("keydown", interrupt);
    window.addEventListener("pointerdown", interrupt);
    return () => {
      window.removeEventListener("keydown", interrupt);
      window.removeEventListener("pointerdown", interrupt);
    };
  }, [view, menu]);
  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.querySelector("#analysis");
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
      },
      { threshold: 0.06 },
    );
    function watch() {
      root!
        .querySelectorAll(
          "[data-reveal-heading],.subtitle,.note,.detail-strip, .readout",
        )
        .forEach((el) => {
          if (!el.classList.contains("reveal-ready")) {
            el.classList.add("reveal-ready");
            io.observe(el);
          }
        });
    }
    watch();
    const observer = new MutationObserver(watch);
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      observer.disconnect();
    };
  }, [view]);
}

export function TabIndicator({ active }: { active: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const list = ref.current?.parentElement;
    if (!list) return;
    const measure = () => {
      const el = list.querySelector<HTMLElement>('[aria-selected="true"]');
      if (el) setPosition({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    list.querySelectorAll("button").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [active]);
  return (
    <span
      aria-hidden="true"
      className="tab-indicator"
      ref={ref}
      style={{
        transform: "translateX(" + position.left + "px)",
        width: position.width,
      }}
    />
  );
}
