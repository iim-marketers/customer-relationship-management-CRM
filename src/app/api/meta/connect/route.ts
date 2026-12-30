import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { loginUrl, metaConfig } from "@/lib/meta";
import { callbackUrl, cookieOptions, META_STATE_COOKIE, publicOrigin } from "@/lib/meta-session";
import { getProjectContext } from "@/lib/project";

export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("slug") ?? "";
  const ctx = await getProjectContext(slug);
  const settings = `${publicOrigin(request)}${ctx.base}/settings?tab=api`;
  if (!ctx.isAdmin) return NextResponse.redirect(settings);
  if (!metaConfig()) return NextResponse.redirect(`${settings}&meta=not_configured`);

  const nonce = randomBytes(24).toString("hex");
  (await cookies()).set(META_STATE_COOKIE, `${nonce}.${ctx.project.slug}`, cookieOptions);
  return NextResponse.redirect(loginUrl(callbackUrl(request), nonce));
}
