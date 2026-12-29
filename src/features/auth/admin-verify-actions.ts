"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { sendAdminCode, verifyAdminCode } from "@/lib/admin-access";
import { getAdminAccess } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/safe-redirect";
import type { AuthActionState } from "./actions";

const coordinate = z.string().regex(/^[\w-]{43}$/);
const publicKeySchema = z.object({
  kty: z.literal("EC"),
  crv: z.literal("P-256"),
  x: coordinate,
  y: coordinate,
});

async function pendingAdmin() {
  const access = await getAdminAccess();
  if (access.status === "denied") redirect("/login?next=/admin");
  const { user, profile, sessionId } = access.admin;
  return {
    userId: user.id,
    sessionId,
    email: user.email ?? String(profile?.email),
  };
}

export async function sendAdminCodeAction(): Promise<AuthActionState> {
  const error = await sendAdminCode(await pendingAdmin());
  return error ? { error } : { message: "A new code is on its way." };
}

export async function verifyAdminCodeAction(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const login = await pendingAdmin();
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code." };
  let publicKey;
  try {
    publicKey = publicKeySchema.parse(
      JSON.parse(String(formData.get("publicKey"))),
    );
  } catch {
    return { error: "This browser could not be registered. Reload and retry." };
  }
  const error = await verifyAdminCode({ ...login, code, publicKey });
  if (error) return { error };
  redirect(safeRedirectPath(formData.get("next"), "/admin"));
}
