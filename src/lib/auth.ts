import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findAdminDevice, PROOF_COOKIE } from "@/lib/admin-access";
import { sessionIdFromToken, ticketIsValid } from "@/lib/admin-device";
import { createClient } from "@/lib/supabase/server";

export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", data.user.id)
    .maybeSingle();
  // getUser() has just had Supabase verify this same token.
  const { data: login } = await supabase.auth.getSession();

  return {
    user: data.user,
    profile,
    sessionId: sessionIdFromToken(login.session?.access_token),
  };
});

export async function requireUser() {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect("/login");
  return currentUser;
}

/**
 * Every admin gate goes through here. Three things must hold: the account is an
 * admin, this login passed the emailed code, and this browser proved within the
 * last few minutes that it still holds the key made at that moment.
 */
export const getAdminAccess = cache(async () => {
  const current = await getCurrentUser();
  if (current?.profile?.role !== "ADMIN" || !current.sessionId)
    return { status: "denied" as const };
  const admin = { ...current, sessionId: current.sessionId };
  const device = await findAdminDevice(admin.user.id, admin.sessionId);
  if (!device) return { status: "needs-code" as const, admin };
  const proof = (await cookies()).get(PROOF_COOKIE)?.value;
  return {
    status: ticketIsValid(proof, device.proofSecret, "proof", device.id)
      ? ("ok" as const)
      : ("needs-proof" as const),
    admin,
    device,
  };
});

export async function isAdmin() {
  return (await getAdminAccess()).status === "ok";
}

export async function requireAdminUser() {
  const access = await getAdminAccess();
  if (access.status !== "ok")
    throw new Error(
      "This device needs to be confirmed again. Reload the page and retry.",
    );
  return { ...access.admin, device: access.device };
}

export async function requireAdminPage(path = "/admin") {
  const access = await getAdminAccess();
  if (access.status === "ok") return { ...access.admin, device: access.device };
  redirect(
    `${access.status === "denied" ? "/login" : "/admin-verify"}?next=${encodeURIComponent(path)}`,
  );
}

/** Supabase client for admin reads and writes. The extra header is what the
 *  database's is_admin() asks for on top of the login. */
export async function createAdminClient() {
  const { device } = await requireAdminUser();
  return createClient({ "x-admin-device": device.apiKey });
}
