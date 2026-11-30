import type { SupabaseClient } from "@supabase/supabase-js";

export const RECORDINGS_BUCKET = "call-recordings";

type WithRecording = { id: string; recording_url: string | null; recording_path?: string | null };

export async function recordingLinks(supabase: SupabaseClient, calls: WithRecording[]) {
  const links = new Map<string, string>();
  const paths = calls.filter((c) => c.recording_path).map((c) => c.recording_path!);
  const signed = paths.length ? (await supabase.storage.from(RECORDINGS_BUCKET).createSignedUrls(paths, 3600)).data ?? [] : [];
  const byPath = new Map(signed.filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
  for (const c of calls) {
    const url = (c.recording_path && byPath.get(c.recording_path)) || (c.recording_url && /^https?:\/\//i.test(c.recording_url) ? c.recording_url : null);
    if (url) links.set(c.id, url);
  }
  return links;
}
