"use client";

import { clearConsent } from "@/lib/consent";

/**
 * Footer control that withdraws the analytics choice and brings the consent
 * banner back. The Privacy centre needs a sign-in; guests need this one.
 */
export default function CookieSettingsButton() {
  return (
    <button type="button" className="footer-button" onClick={clearConsent}>
      Cookie settings
    </button>
  );
}
