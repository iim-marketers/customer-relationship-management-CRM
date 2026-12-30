import "server-only";
import { canReceiveLeads, listPages } from "@/lib/meta";
import { readMetaSession } from "@/lib/meta-session";
import type { ProjectContext } from "@/lib/project";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MetaFlow } from "@/lib/types";

export async function loadMetaFlow(ctx: ProjectContext, status: string): Promise<MetaFlow> {
  if (status !== "select") return { status, pages: [] };
  const token = await readMetaSession({ userId: ctx.user.id, projectId: ctx.project.id });
  if (!token) return { status: "expired", pages: [] };

  try {
    const pages = await listPages(token);
    if (!pages.length) return { status: "no_pages", pages: [] };
    const { data, error } = await createAdminClient()
      .from("meta_pages")
      .select("page_id, integration:lead_integrations!inner(project_id)")
      .in("page_id", pages.map((p) => p.id))
      .overrideTypes<{ page_id: string; integration: { project_id: string } }[], { merge: false }>();
    if (error) throw error;
    return {
      status,
      pages: pages.map((page) => {
        const owner = data.find((d) => d.page_id === page.id)?.integration.project_id;
        const taken = owner && owner !== ctx.project.id;
        return { id: page.id, name: page.name, status: taken ? "taken" : !canReceiveLeads(page) ? "no_access" : owner ? "connected" : "available" };
      }),
    };
  } catch (e) {
    console.error("loadMetaFlow:", (e as { message?: string })?.message ?? e);
    return { status: "failed", pages: [] };
  }
}
