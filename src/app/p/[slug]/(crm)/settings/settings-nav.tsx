"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function SettingsNav({ active, className, children }: { active: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = ref.current;
    const item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !item || nav.scrollWidth <= nav.clientWidth) return;
    const left = item.offsetLeft - (nav.clientWidth - item.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [active]);

  return (
    <nav ref={ref} aria-label="Settings sections" className={cn(className)}>
      {children}
    </nav>
  );
}
