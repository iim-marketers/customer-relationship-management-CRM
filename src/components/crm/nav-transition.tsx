"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useTransition } from "react";

type NavTransition = ReturnType<typeof useTransition>;

const NavTransitionContext = createContext<NavTransition | null>(null);

export function NavTransitionProvider({ children }: { children: React.ReactNode }) {
  const transition = useTransition();
  return <NavTransitionContext.Provider value={transition}>{children}</NavTransitionContext.Provider>;
}

export function useNavTransition(): NavTransition {
  const local = useTransition();
  return useContext(NavTransitionContext) ?? local;
}

export function isPlainClick(e: React.MouseEvent) {
  return !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

export function NavLink({ onClick, ...props }: React.ComponentProps<typeof Link> & { href: string }) {
  const router = useRouter();
  const [, start] = useNavTransition();
  return (
    <Link
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (!isPlainClick(e)) return;
        e.preventDefault();
        start(() => router.push(props.href, { scroll: props.scroll ?? true }));
      }}
    />
  );
}
