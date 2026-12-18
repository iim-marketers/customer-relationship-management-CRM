"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="CRM home"
      className={cn("flex text-[24px]", className)}
    >
      <Logo />
    </Link>
  );
}

function useScrollHeader(revealOffset = 64, jitter = 6) {
  const [state, setState] = useState({ atTop: true, hidden: false });
  const lastY = useRef(0);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY.current;
      if (Math.abs(delta) < jitter && y > 0) return;
      lastY.current = y;
      const atTop = y <= 4;
      const hidden = !atTop && delta > 0 && y > revealOffset;
      setState((s) =>
        s.atTop === atTop && s.hidden === hidden ? s : { atTop, hidden },
      );
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [revealOffset, jitter]);

  return state;
}

export function SiteHeader() {
  const { atTop, hidden } = useScrollHeader();

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b transition-[translate,opacity,background-color,border-color,box-shadow] duration-300 ease-out motion-reduce:transition-none",
        atTop
          ? "border-transparent bg-white dark:bg-background"
          : "border-border bg-white/85 shadow-[0_4px_20px_-12px_rgba(17,24,39,0.25)] backdrop-blur dark:bg-background/80",
        hidden && "pointer-events-none -translate-y-full opacity-0",
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3.5 sm:px-6">
        <Wordmark />
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/sign-in"
            className="rounded-md border border-[#0f766e]/35 bg-white px-4 py-2 text-sm font-medium whitespace-nowrap text-[#0f766e] shadow-sm transition hover:border-[#0f766e] hover:bg-[#f0fdfa] dark:border-primary/40 dark:bg-transparent dark:text-primary dark:hover:border-primary dark:hover:bg-primary/10"
          >
            Sign in
          </Link>
          <Link
            href="/sign-up"
            className="hidden rounded-md border border-[#115e59] bg-[#0f766e] px-4 py-2 md:block text-sm font-medium whitespace-nowrap text-white shadow-sm transition hover:bg-[#115e59]"
          >
            Get started
          </Link>
          <ThemeToggle className="ml-0 md:ml-2" />
        </div>
      </div>
    </header>
  );
}
