import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { fetchWithTimeout } from "./fetch";

export async function createClient({ timeoutMs }: { timeoutMs?: number } = {}) {
  const cookieStore = await cookies();
  // supabase-js reads Date.now() to check token expiry, which can't run during a prerender.
  await io();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: timeoutMs ? { fetch: fetchWithTimeout(timeoutMs) } : undefined,
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Read-only in Server Components; the proxy refreshes the session instead.
          }
        },
      },
    },
  );
}
