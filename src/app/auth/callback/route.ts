import { NextResponse, type NextRequest } from "next/server";
import { authLinkErrorFromParams } from "@/lib/auth-links";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { createRouteClient } from "@/lib/supabase/route";

/**
 * PKCE landing route (`?code=`), used by the password-reset email when its
 * template still points at {{ .ConfirmationURL }}. It only succeeds in the
 * browser that requested the email; /auth/confirm handles token-hash links
 * that work anywhere.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const loginWith = (error: string) =>
    NextResponse.redirect(new URL(`/login?error=${error}`, request.url));

  const supabaseError = authLinkErrorFromParams(params);
  if (supabaseError) return loginWith(supabaseError);

  // A token-hash link that was pointed here by mistake still works.
  if (params.has("token_hash"))
    return NextResponse.redirect(
      new URL(`/auth/confirm?${params.toString()}`, request.url),
    );

  const code = params.get("code");
  if (!code) return loginWith("callback");

  const response = NextResponse.redirect(
    new URL(safeRedirectPath(params.get("next")), request.url),
  );
  const supabase = createRouteClient(request, response);
  if (!supabase) return loginWith("callback");

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    // Most often: the link was opened in a different browser or app than the
    // one that requested it, so the PKCE code verifier cookie is missing.
    console.error("[auth] code exchange failed", error.code, error.message);
    return loginWith("callback");
  }
  return response;
}
