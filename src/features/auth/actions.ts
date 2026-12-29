"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  PROOF_COOKIE,
  revokeAdminSession,
  revokeOtherAdminSessions,
  sendAdminCode,
} from "@/lib/admin-access";
import { sessionIdFromToken } from "@/lib/admin-device";
import { db } from "@/lib/db";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import {
  assertLoginAllowed,
  connectionBlocked,
  recordLoginAttempt,
} from "@/lib/rate-limit";
import {
  recordLeadSignup,
  recordLeadSignupStarted,
  setLeadMarketingOptIn,
} from "@/lib/leads";
import {
  resendOtpSchema,
  resetSchema,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
  verifyOtpSchema,
} from "./schemas";
import { signUpErrorMessage } from "./errors";

export type AuthActionState = { error?: string; message?: string };

function appUrl() {
  const url = process.env.NEXT_PUBLIC_APP_URL;
  if (!url) throw new Error("NEXT_PUBLIC_APP_URL is not configured.");
  return url;
}

async function hasAdminRole(userId: string) {
  const { rowCount } = await db().query(
    "select 1 from public.profiles where id=$1 and role='ADMIN'",
    [userId],
  );
  return Boolean(rowCount);
}

async function verifyCaptcha(token?: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return process.env.NODE_ENV !== "production";
  if (!token) return false;
  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    },
  ).catch(() => null);
  if (!response) return false;
  if (!response.ok) return false;
  const result = (await response.json().catch(() => null)) as {
    success?: boolean;
  } | null;
  return Boolean(result?.success);
}

export async function signUpAction(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid registration details.",
    };
  if (!(await verifyCaptcha(parsed.data["cf-turnstile-response"])))
    return { error: "CAPTCHA verification failed." };

  const supabase = await createClient();
  // No emailRedirectTo: signup is confirmed with a 6-digit code (see
  // verifySignupOtpAction below), not a magic link. The Supabase "Confirm
  // signup" email template must use {{ .Token }} for this to show a code.
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
    },
  });
  if (error) {
    console.error(
      "[auth] signUp failed",
      error.code,
      error.status,
      error.message,
    );
    return { error: signUpErrorMessage(error) };
  }
  await recordLeadSignupStarted(parsed.data.email, parsed.data.fullName).catch(
    () => {},
  );
  if (parsed.data.marketingOptIn)
    await setLeadMarketingOptIn(parsed.data.email).catch(() => {});
  redirect(`/verify-email?email=${encodeURIComponent(parsed.data.email)}`);
}

export async function verifySignupOtpAction(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = verifyOtpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message ?? "Enter the 6-digit code.",
    };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: "email",
  });
  if (error || !data.user)
    return { error: "That code is incorrect or has expired." };
  await recordLeadSignup(
    parsed.data.email,
    (data.user.user_metadata?.full_name as string | undefined) ?? null,
    data.user.id,
  ).catch(() => {});
  redirect("/account");
}

export async function resendSignupOtpAction(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = resendOtpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
  });
  if (error) {
    console.error(
      "[auth] resend failed",
      error.code,
      error.status,
      error.message,
    );
    return { error: signUpErrorMessage(error) };
  }
  return { message: "A new code is on its way." };
}

export async function signInAction(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { error: "Enter a valid email address and password." };
  if (!(await verifyCaptcha(parsed.data["cf-turnstile-response"])))
    return { error: "CAPTCHA verification failed." };
  if (await connectionBlocked())
    return { error: "Too many failed sign-ins. Try again later." };
  if (!(await assertLoginAllowed(parsed.data.email)))
    return { error: "This account is temporarily locked. Try again later." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  await recordLoginAttempt(parsed.data.email, !error);
  if (error) return { error: "Invalid email or password." };
  const next = safeRedirectPath(formData.get("next"));
  if (await hasAdminRole(data.user.id)) {
    const sessionId = sessionIdFromToken(data.session.access_token);
    // If the email fails, the next page offers to send another code.
    if (sessionId)
      await sendAdminCode({
        userId: data.user.id,
        sessionId,
        email: parsed.data.email,
      }).catch((sendError) =>
        console.error("[auth] admin code failed:", sendError),
      );
    redirect(`/admin-verify?next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export async function requestPasswordResetAction(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = resetSchema.safeParse(Object.fromEntries(formData));
  if (
    !parsed.success ||
    !(await verifyCaptcha(parsed.data["cf-turnstile-response"]))
  )
    return { message: "If the account exists, a reset link has been sent." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appUrl()}/auth/callback?next=/reset-password`,
  });
  return { message: "If the account exists, a reset link has been sent." };
}

export async function updatePasswordAction(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = updatePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Invalid password." };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Your reset session has expired." };
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error) return { error: "Unable to update your password." };
  // Whoever else was signed in may be the reason for the change.
  await supabase.auth.signOut({ scope: "others" });
  if (await hasAdminRole(data.user.id)) {
    const { data: login } = await supabase.auth.getSession();
    await revokeOtherAdminSessions(
      data.user.id,
      sessionIdFromToken(login.session?.access_token),
    );
  }
  redirect("/account");
}

export async function signOutAction() {
  const supabase = await createClient();
  const cookieStore = await cookies();
  if (cookieStore.has(PROOF_COOKIE)) {
    const { data } = await supabase.auth.getUser();
    const { data: login } = await supabase.auth.getSession();
    const sessionId = sessionIdFromToken(login.session?.access_token);
    if (data.user && sessionId) await revokeAdminSession(sessionId);
    cookieStore.delete({
      name: PROOF_COOKIE,
      path: "/",
      secure: process.env.NODE_ENV === "production",
    });
  }
  // This device only: signing out on a laptop must not end the phone's login.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
