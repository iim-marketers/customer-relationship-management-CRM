"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { useNavTransition } from "@/components/crm/nav-transition";

type Pending = { pathname: string; query: string } | null;

let pending: Pending = null;
const listeners = new Set<() => void>();

function setPending(next: Pending) {
  pending = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFilterParams() {
  const router = useRouter();
  const pathname = usePathname();
  const actual = useSearchParams().toString();
  const [, start] = useNavTransition();
  const target = useSyncExternalStore(subscribe, () => pending, () => null);

  useEffect(() => {
    if (pending && (pending.pathname !== pathname || pending.query === actual)) setPending(null);
  }, [pathname, actual]);

  const params = new URLSearchParams(target?.pathname === pathname ? target.query : actual);

  const navigate = (next: URLSearchParams, inTransition?: () => void) => {
    const query = next.toString();
    setPending({ pathname, query });
    start(() => {
      inTransition?.();
      router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
    });
  };

  return { params, navigate, pathname, router };
}
