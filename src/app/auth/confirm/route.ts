import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { authLinkErrorFromParams, parseEmailLinkType } from "@/lib/auth-links";
import { recordLeadSignup } from "@/lib/leads";
import { emailLinkDestination } from "@/lib/safe-redirect";
import { createRouteClient } from "@/lib/supabase/route";

/**
 * Landing route for Supabase auth email links of the form
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=<type>
 *
 * Unlike /auth/callback (PKCE `?code=`), a token hash needs nothing stored in
 * the browser, so the link works when opened in Gmail's in-app browser, on
 * another device, or after cookies were cleared.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const loginWith = (error: string) =>
    NextResponse.redirect(new URL(`/login?error=${error}`, request.url));

  const supabaseError = authLinkErrorFromParams(params);
  if (supabaseError) return loginWith(supabaseError);

  const tokenHash = params.get("token_hash");
  const type = parseEmailLinkType(params.get("type"));
  if (!tokenHash || !type) return loginWith("link");

  const response = NextResponse.redirect(
    new URL(emailLinkDestination(type, params.get("next")), request.url),
  );
  const supabase = createRouteClient(request, response);
  if (!supabase) return loginWith("link");

  const { data, error } = await supabase.auth.verifyOtp({
    type: type as EmailOtpType,
    token_hash: tokenHash,
  });
  if (error || !data.user) {
    console.error("[auth] confirm link failed", type, error?.code);
    return loginWith(error?.code === "otp_expired" ? "expired" : "link");
  }

  if ((type === "signup" || type === "email") && data.user.email)
    await recordLeadSignup(
      data.user.email,
      (data.user.user_metadata?.full_name as string | undefined) ?? null,
      data.user.id,
    ).catch(() => {});
  return response;
}
