"use client";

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
