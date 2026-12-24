/**
 * Shared rules for the links Supabase puts in auth emails (confirm signup,
 * password reset, magic link, change email, invite).
 *
 * Two link shapes reach this app:
 *  - `/auth/callback?code=…` (PKCE). Only works in the browser that asked for
 *    the email, because the code verifier lives in that browser's cookies.
 *  - `/auth/confirm?token_hash=…&type=…`. Works in any browser or device, so
 *    it is what the Supabase email templates should use (see EMAIL_SETUP.md).
 *
 * Kept free of imports so the unit tests can load it directly.
 */

export const EMAIL_LINK_TYPES = [
  "signup",
  "email",
  "recovery",
  "invite",
  "magiclink",
  "email_change",
] as const;

export type EmailLinkType = (typeof EMAIL_LINK_TYPES)[number];

export function parseEmailLinkType(value: unknown): EmailLinkType | null {
  return typeof value === "string" &&
    (EMAIL_LINK_TYPES as readonly string[]).includes(value)
    ? (value as EmailLinkType)
    : null;
}

/** Error codes the login page knows how to explain. */
export type AuthLinkError = "expired" | "link" | "callback";

export const AUTH_LINK_ERROR_MESSAGES: Record<AuthLinkError, string> = {
  expired:
    "That email link has expired or was already used. Sign in, or request a new link below.",
  link: "That email link could not be verified. Sign in, or request a new link below.",
  callback:
    "We couldn't finish signing you in from that link. If you opened it in a different browser or app than the one you used to request it, sign in here or request a new link.",
};

export function authLinkErrorMessage(value: unknown) {
  return typeof value === "string" &&
    Object.hasOwn(AUTH_LINK_ERROR_MESSAGES, value)
    ? AUTH_LINK_ERROR_MESSAGES[value as AuthLinkError]
    : null;
}

/**
 * Supabase reports a failed link by redirecting with
 * `?error=access_denied&error_code=otp_expired&error_description=…`.
 */
export function authLinkErrorFromParams(
  params: URLSearchParams,
): AuthLinkError | null {
  const code = params.get("error_code");
  if (code === "otp_expired" || code === "flow_state_expired") return "expired";
  if (code || params.get("error")) return "link";
  return null;
}

/**
 * When an email template points at `{{ .ConfirmationURL }}` without a
 * redirect, or the redirect URL is not on Supabase's allow-list, Supabase
 * sends the visitor to the bare Site URL with the code attached. The homepage
 * ignores those parameters, so the visitor lands signed out with no
 * explanation. This maps such arrivals onto the route that can finish them.
 */
export function strayAuthLinkTarget(
  pathname: string,
  params: URLSearchParams,
): string | null {
  if (pathname !== "/") return null;
  if (params.has("token_hash")) return `/auth/confirm?${params.toString()}`;
  if (params.has("code") || params.has("error_code"))
    return `/auth/callback?${params.toString()}`;
  return null;
}
