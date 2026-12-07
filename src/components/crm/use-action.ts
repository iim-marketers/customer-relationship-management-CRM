"use client";

import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";
import { useNavTransition } from "@/components/crm/nav-transition";
import { NETWORK_ERROR } from "@/lib/errors";
import type { ActionResult } from "@/lib/types";

export function useAction() {
  const [pending, start] = useNavTransition();
  const run = <T,>(fn: () => Promise<ActionResult<T>>, onOk?: (r: Extract<ActionResult<T>, { ok: true }>) => void) =>
    new Promise<ActionResult<T>>((resolve) => {
      start(async () => {
        let result: ActionResult<T>;
        try {
          result = await fn();
        } catch (e) {
          unstable_rethrow(e);
          console.error(e);
          result = { ok: false, error: NETWORK_ERROR };
        }
        if (result.ok) {
          if (result.message) toast.success(result.message);
          onOk?.(result);
        } else {
          toast.error(result.error);
        }
        resolve(result);
      });
    });
  return { pending, run };
}

export function onSubmitForm(fn: (fd: FormData) => unknown) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    fn(new FormData(e.currentTarget));
  };
}
