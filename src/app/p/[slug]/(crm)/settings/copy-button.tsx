"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CopyButton({ value, label = "Copy", compact }: { value: string; label?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant={compact ? "ghost" : "outline"}
      size={compact ? "icon-sm" : "sm"}
      aria-label={compact ? label : undefined}
      onClick={async () => {
        const text = value.startsWith("/") ? `${window.location.origin}${value}` : value;
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error("Couldn't copy — select and copy it manually");
        }
      }}
    >
      {copied ? <CheckIcon className={cn(compact && "text-emerald-500")} /> : <CopyIcon />}
      {!compact && (copied ? "Copied" : label)}
    </Button>
  );
}
