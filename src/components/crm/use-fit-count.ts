"use client";

import { useLayoutEffect, useRef, useState } from "react";

const PAGE_BOTTOM_GAP = 40;
const INITIAL_COUNT = 8;
const MIN_COUNT = 2;

export function useFitCount<T extends HTMLElement>(bound: "viewport" | "parent" = "viewport") {
  const ref = useRef<T>(null);
  const [fit, setFit] = useState<{ count: number; height?: number }>({ count: INITIAL_COUNT });

  useLayoutEffect(() => {
    const first = ref.current;
    if (!first) return;
    let natural: { height: number; pitch: number } | null = null;
    const measure = () => {
      const a = first.getBoundingClientRect();
      if (!natural) {
        const next = first.nextElementSibling;
        const pitch = next ? next.getBoundingClientRect().top - a.top : a.height;
        if (pitch <= 0) return;
        natural = { height: a.height, pitch };
      }
      const { height, pitch } = natural;
      let bottom = window.innerHeight - PAGE_BOTTOM_GAP;
      if (bound === "parent" && first.parentElement) {
        const parent = first.parentElement;
        const style = getComputedStyle(parent);
        bottom = parent.getBoundingClientRect().bottom - parseFloat(style.paddingBottom) - parseFloat(style.borderBottomWidth);
      }
      const space = bottom - a.top + (pitch - height);
      const count = Math.max(MIN_COUNT, Math.floor(space / pitch));
      const extra = Math.max(0, space - count * pitch) / count;
      setFit({ count, height: height + extra });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [bound]);

  return [ref, fit.count, fit.height] as const;
}
