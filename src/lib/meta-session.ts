import "server-only";
import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { decryptSecret, encryptSecret } from "@/lib/meta";

export const META_STATE_COOKIE = "meta_oauth_state";
const SESSION_COOKIE = "meta_oauth_session";
const MAX_AGE = 15 * 60;

export const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE } as const;

export function publicOrigin(request: NextRequest) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0] ?? request.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}`;
}

export const callbackUrl = (request: NextRequest) => `${publicOrigin(request)}/api/meta/callback`;

type Owner = { userId: string; projectId: string };

export async function saveMetaSession(owner: Owner, token: string) {
  const value = encryptSecret(JSON.stringify({ ...owner, token, expires: Date.now() + MAX_AGE * 1000 }));
  (await cookies()).set(SESSION_COOKIE, value, cookieOptions);
}

export async function readMetaSession(owner: Owner) {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!value) return null;
  try {
    const session = JSON.parse(decryptSecret(value)) as Owner & { token: string; expires: number };
    const valid = session.userId === owner.userId && session.projectId === owner.projectId && session.expires > Date.now();
    return valid ? session.token : null;
  } catch {
    return null;
  }
}

export async function clearMetaSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
