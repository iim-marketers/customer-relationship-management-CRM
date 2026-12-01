export { cn } from "cn"

export function initials(name: string | null | undefined) {
  const parts = (name ?? "?").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function str(v: FormDataEntryValue | null | undefined) {
  const s = typeof v === "string" ? v.trim() : "";
  return s === "" ? null : s;
}

export function idOrNull(v: FormDataEntryValue | null | undefined) {
  const s = str(v);
  return s && s !== "none" && s !== "all" ? s : null;
}

export function percent(n: number, d: number) {
  return d ? `${((n / d) * 100).toFixed(1)}%` : "0%";
}

export function stageSlug(name: string) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function findStage<T extends { id: string; name: string }>(stages: T[], param: string | undefined) {
  if (!param) return undefined;
  return stages.find((s) => stageSlug(s.name) === param) ?? stages.find((s) => s.id === param);
}
