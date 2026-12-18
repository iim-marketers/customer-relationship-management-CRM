"use client";

import { useLayoutEffect, useState } from "react";
import { Tabs } from "@/components/ui/tabs";

export function ResettingTabs({
  initialValue,
  ...props
}: Omit<React.ComponentProps<typeof Tabs>, "value" | "defaultValue" | "onValueChange"> & { initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  const [lastInitial, setLastInitial] = useState<string | null>(initialValue);

  if (initialValue !== lastInitial) {
    setLastInitial(initialValue);
    setValue(initialValue);
  }

  useLayoutEffect(() => () => setLastInitial(null), []);

  return <Tabs value={value} onValueChange={setValue} {...props} />;
}
