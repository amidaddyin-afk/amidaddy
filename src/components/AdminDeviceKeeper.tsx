"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { renewDevice } from "@/features/auth/device-key";

const EVERY = 4 * 60 * 1000;

/** Keeps an open admin page signed in by renewing the device's proof before it
 *  runs out, and at once when a sleeping laptop or phone comes back. */
export default function AdminDeviceKeeper() {
  const router = useRouter();
  useEffect(() => {
    let last = 0;
    const renew = async () => {
      if (Date.now() - last < 30_000) return;
      last = Date.now();
      const result = await renewDevice();
      if (result === "offline") last = 0;
      if (result === "unknown")
        router.replace("/admin-verify?next=/admin&again=1");
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void renew();
    };
    void renew();
    const timer = setInterval(renew, EVERY);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", renew);
    window.addEventListener("online", renew);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", renew);
      window.removeEventListener("online", renew);
    };
  }, [router]);
  return null;
}
