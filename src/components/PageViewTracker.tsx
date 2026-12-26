"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { beacon } from "@/lib/analytics";
import { CONSENT_EVENT, readConsent } from "@/lib/consent";

/**
 * Beacons one `page_view` to /api/track on every App Router navigation, feeding
 * the first-party geo map in /admin. Gated on DPDP analytics consent: without
 * it we record nothing about the visitor.
 */
export default function PageViewTracker() {
  const pathname = usePathname();
  useEffect(() => {
    // Skip admin/account — internal traffic, not customer telemetry.
    if (pathname.startsWith("/admin") || pathname.startsWith("/account"))
      return;
    // Someone who accepts on the page they landed on has viewed that page, so
    // listen for the choice as well as checking it.
    let sent = false;
    const send = () => {
      if (sent || readConsent()?.analytics !== true) return;
      sent = true;
      beacon("page_view");
    };
    send();
    window.addEventListener(CONSENT_EVENT, send);
    return () => window.removeEventListener(CONSENT_EVENT, send);
  }, [pathname]);
  return null;
}
