import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/lead-capture";
import { exchangeCode, metaConfig, missingPermissions } from "@/lib/meta";
import { callbackUrl, META_STATE_COOKIE, publicOrigin, saveMetaSession } from "@/lib/meta-session";
import { getProjectContext } from "@/lib/project";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const store = await cookies();
  const [nonce, slug] = (store.get(META_STATE_COOKIE)?.value ?? "").split(".");
  store.delete(META_STATE_COOKIE);
  if (!nonce || !slug) return NextResponse.redirect(`${publicOrigin(request)}/projects`);

  const ctx = await getProjectContext(slug);
  const back = (status: string) => NextResponse.redirect(`${publicOrigin(request)}${ctx.base}/settings?tab=api&meta=${status}`);
  if (!ctx.isAdmin || !safeEqual(query.get("state") ?? "", nonce)) return back("failed");
  if (!metaConfig()) return back("not_configured");
  if (query.get("error")) return back("cancelled");
  const code = query.get("code");
  if (!code) return back("failed");

  try {
    const token = await exchangeCode(code, callbackUrl(request));
    if ((await missingPermissions(token)).length) return back("permissions");
    await saveMetaSession({ userId: ctx.user.id, projectId: ctx.project.id }, token);
  } catch (e) {
    console.error("meta callback:", e instanceof Error ? e.message : e);
    return back("failed");
  }
  return back("select");
}
