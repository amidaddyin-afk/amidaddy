"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { flushHeldEvents } from "@/lib/analytics";
import { CONSENT_EVENT, readConsent } from "@/lib/consent";

type GtagWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

/**
 * GA4 loader, gated on DPDP analytics consent. Renders nothing unless
 * NEXT_PUBLIC_GA_MEASUREMENT_ID is set AND the visitor has accepted analytics,
 * so no measurement cookie is written before consent. gtag.js stays in the page
 * once loaded, so withdrawing consent also sets Google's own opt-out flag.
 */
export default function Analytics() {
  const id = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const sync = () => setAllowed(readConsent()?.analytics === true);
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);

  // gtag.js reads whatever is already in dataLayer when it loads, so the queue is
  // set up here first and events can be sent without waiting for the download.
  useEffect(() => {
    if (!id) return;
    (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] =
      !allowed;
    if (!allowed) return;
    const target = window as GtagWindow;
    if (!target.gtag) {
      const layer = (target.dataLayer ??= []);
      target.gtag = function gtag() {
        // gtag.js only understands the `arguments` object, not an array.
        // eslint-disable-next-line prefer-rest-params
        layer.push(arguments);
      };
      target.gtag("js", new Date());
      target.gtag("config", id, { currency: "INR", anonymize_ip: true });
    }
    flushHeldEvents();
  }, [id, allowed]);

  if (!id || !allowed) return null;
  return (
    <Script
      src={`https://www.googletagmanager.com/gtag/js?id=${id}`}
      strategy="afterInteractive"
    />
  );
}
