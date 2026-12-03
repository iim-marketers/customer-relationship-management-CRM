"use client";

import { createContext, useContext, useEffect, useState } from "react";

const CrumbContext = createContext<{ label: string | null; setLabel: (v: string | null) => void }>({
  label: null,
  setLabel: () => {},
});

export function PageCrumbProvider({ children }: { children: React.ReactNode }) {
  const [label, setLabel] = useState<string | null>(null);
  return <CrumbContext value={{ label, setLabel }}>{children}</CrumbContext>;
}

export function usePageCrumb() {
  return useContext(CrumbContext).label;
}

export function PageCrumb({ label }: { label: string }) {
  const { setLabel } = useContext(CrumbContext);
  useEffect(() => {
    setLabel(label);
    return () => setLabel(null);
  }, [label, setLabel]);
  return null;
}
