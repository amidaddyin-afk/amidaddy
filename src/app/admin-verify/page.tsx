import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminVerifyForm } from "@/features/auth/admin-verify-form";
import { hasActiveAdminCode } from "@/lib/admin-access";
import { getAdminAccess } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/safe-redirect";

export const metadata: Metadata = {
  title: "Confirm it’s you",
  robots: { index: false },
};

export default async function AdminVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; again?: string }>;
}) {
  const query = await searchParams;
  const next = safeRedirectPath(query.next, "/admin");
  // The browser has lost its key, so only a new code helps, even while its last
  // proof is still running.
  const again = query.again === "1";
  const access = await getAdminAccess();
  if (access.status === "denied")
    redirect(`/login?next=${encodeURIComponent(next)}`);
  if (access.status === "ok" && !again) redirect(next);
  const { user, sessionId } = access.admin;
  return (
    <AdminVerifyForm
      email={user.email ?? ""}
      next={next}
      knownDevice={access.status === "needs-proof" && !again}
      codeSent={await hasActiveAdminCode(user.id, sessionId)}
    />
  );
}
