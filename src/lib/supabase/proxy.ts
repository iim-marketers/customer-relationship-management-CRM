import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { appPathFor } from "@/lib/enter-app";

const SIGNED_OUT_ONLY = new Set(["/", "/sign-in", "/sign-up", "/forgot-password"]);

function safeNext(next: string | null) {
  return next?.startsWith("/") && !next.startsWith("//") ? next : null;
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims().
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const { pathname, search } = request.nextUrl;

  const needsAuth = pathname.startsWith("/projects") || pathname.startsWith("/p/");

  const redirectTo = (url: URL) => {
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!signedIn && needsAuth) {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return redirectTo(url);
  }

  const isNavigation = request.method === "GET" || request.method === "HEAD";
  if (signedIn && isNavigation && SIGNED_OUT_ONLY.has(pathname)) {
    const next = pathname === "/sign-in" ? safeNext(request.nextUrl.searchParams.get("next")) : null;
    const target = await appPathFor(supabase, data!.claims.sub as string, next);
    return redirectTo(new URL(target, request.url));
  }

  return response;
}
