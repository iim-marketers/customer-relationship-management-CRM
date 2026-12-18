import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { authError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next") ?? "/projects";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/projects";

  const supabase = await createClient();
  let errorMessage = "This link is incomplete. Open the full link from your email.";

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    errorMessage = error ? authError(error) : "";
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    errorMessage = error ? authError(error) : "";
  }

  if (errorMessage) {
    return NextResponse.redirect(`${origin}/sign-in?error=${encodeURIComponent(errorMessage)}`);
  }
  return NextResponse.redirect(`${origin}${next}`);
}
