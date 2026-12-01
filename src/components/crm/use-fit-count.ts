"use client";

import { useLayoutEffect, useRef, useState } from "react";

const PAGE_BOTTOM_GAP = 40;
const INITIAL_COUNT = 8;
const MIN_COUNT = 2;

export function useFitCount<T extends HTMLElement>(bound: "viewport" | "parent" = "viewport") {
  const ref = useRef<T>(null);
  const [count, setCount] = useState(INITIAL_COUNT);

  useLayoutEffect(() => {
    const first = ref.current;
    if (!first) return;
    const measure = () => {
      const a = first.getBoundingClientRect();
      const next = first.nextElementSibling;
      const pitch = next ? next.getBoundingClientRect().top - a.top : a.height;
      if (pitch <= 0) return;
      let bottom = window.innerHeight - PAGE_BOTTOM_GAP;
      if (bound === "parent" && first.parentElement) {
        const parent = first.parentElement;
        const style = getComputedStyle(parent);
        bottom = parent.getBoundingClientRect().bottom - parseFloat(style.paddingBottom) - parseFloat(style.borderBottomWidth);
      }
      const gap = pitch - a.height;
      setCount(Math.max(MIN_COUNT, Math.floor((bottom - a.top + gap) / pitch)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [bound]);

  return [ref, count] as const;
}
