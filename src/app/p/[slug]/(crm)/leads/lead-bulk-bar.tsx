"use client";

import { ChevronDownIcon, UserRoundPlusIcon, UserRoundXIcon, XIcon } from "lucide-react";
import { assignLeads } from "@/app/p/[slug]/(crm)/actions";
import { useAction } from "@/components/crm/use-action";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ClientLookups } from "@/lib/project";
import { MemberAvatar } from "./lead-ui";

export function LeadBulkBar({
  slug,
  members,
  selectedIds,
  onClear,
}: {
  slug: string;
  members: ClientLookups["members"];
  selectedIds: string[];
  onClear: () => void;
}) {
  const { pending, run } = useAction();
  const n = selectedIds.length;
  if (n === 0) return null;

  const assign = (memberId: string | null) => run(() => assignLeads(slug, selectedIds, memberId), onClear);

  return (
    <div
      role="toolbar"
      aria-label="Bulk actions"
      className="sticky bottom-4 z-20 mx-auto mt-3 flex w-fit items-center gap-1 rounded-xl border bg-popover p-1.5 pl-3 text-popover-foreground shadow-lg"
    >
      <span className="pr-2 text-sm font-medium tabular-nums" aria-live="polite">
        {n} selected
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" disabled={pending}>
            <UserRoundPlusIcon /> Assign to
            <ChevronDownIcon className="opacity-70" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" side="top" className="max-h-80 w-60 overflow-y-auto">
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Assign {n} {n === 1 ? "lead" : "leads"} to
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {members.map((m) => (
            <DropdownMenuItem key={m.id} onSelect={() => assign(m.id)}>
              <MemberAvatar member={m} className="size-5 text-[9px] ring-0" />
              <span className="truncate">{m.name}</span>
              <span className="ml-auto text-[11px] text-muted-foreground capitalize">{m.role}</span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => assign(null)}>
            <UserRoundXIcon /> Unassign
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="ghost" size="icon-sm" aria-label="Clear selection" disabled={pending} onClick={onClear}>
        <XIcon />
      </Button>
    </div>
  );
}
