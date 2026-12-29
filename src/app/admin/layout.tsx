import type { ReactNode } from "react";
import AdminDeviceKeeper from "@/components/AdminDeviceKeeper";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AdminDeviceKeeper />
      {children}
    </>
  );
}
