import type { Metadata } from "next";
import AdminPortal from "@/components/AdminPortal";
import { listAdminDevices } from "@/lib/admin-access";
import { requireAdminPage } from "@/lib/auth";
import { getAdminOverview } from "@/lib/admin-data";

// Linked from this page only, so shoppers are never offered the admin app. The
// file sits outside /admin because browsers fetch it without the login cookie.
export const metadata: Metadata = {
  title: "Admin",
  manifest: "/admin-app.webmanifest",
  appleWebApp: { capable: true, title: "Amidaddy" },
};

export default async function AdminPage() {
  const { user, device } = await requireAdminPage();
  const [overview, devices] = await Promise.all([
    getAdminOverview(),
    listAdminDevices(user.id, device.id),
  ]);
  return <AdminPortal overview={overview} devices={devices} />;
}
