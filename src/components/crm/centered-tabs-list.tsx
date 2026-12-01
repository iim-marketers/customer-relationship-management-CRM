"use client";

import { useEffect, useRef } from "react";
import { TabsList } from "@/components/ui/tabs";

const ACTIVE_TAB = '[role="tab"][data-state="active"]';

function centerActive(list: HTMLElement, behavior: ScrollBehavior) {
  const tab = list.querySelector<HTMLElement>(ACTIVE_TAB);
  if (!tab) return;
  const l = list.getBoundingClientRect();
  const t = tab.getBoundingClientRect();
  list.scrollBy({ left: t.left + t.width / 2 - (l.left + l.width / 2), behavior });
}

export function CenteredTabsList(props: React.ComponentProps<typeof TabsList>) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    centerActive(list, "instant");
    const smooth: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    const observer = new MutationObserver(() => centerActive(list, smooth));
    observer.observe(list, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
    return () => observer.disconnect();
  }, []);

  return <TabsList ref={ref} {...props} />;
}
