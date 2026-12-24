import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { secureCookieOptions } from "@/lib/security";

/**
 * Supabase client for the auth-link route handlers. The session cookies it
 * sets are written onto `response`, which is the redirect the handler
 * returns, so the visitor arrives at the destination already signed in.
 * Returns null when the public Supabase env vars are missing.
 */
export function createRouteClient(
  request: NextRequest,
  response: NextResponse,
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) =>
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, secureCookieOptions(options)),
        ),
    },
  });
}
