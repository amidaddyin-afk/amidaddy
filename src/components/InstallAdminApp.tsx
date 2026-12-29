"use client";

import { useState, useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";
import { toast } from "@/components/AdminFeedback";

/** Chrome, Edge and Samsung Internet only; not in TypeScript's DOM types. */
type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

// The browser offers this once, possibly before React is ready, so it is caught
// as soon as this file loads rather than in an effect.
let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    toast("App installed. Look for Amidaddy among your apps.");
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const mode = window.matchMedia("(display-mode: standalone)");
  mode.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    mode.removeEventListener("change", listener);
  };
}

const runningAsApp = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  // Safari on iPhone.
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

function installSteps() {
  const { userAgent, maxTouchPoints } = navigator;
  // An iPad calls itself a Mac, but a Mac has no touch screen.
  if (
    /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  )
    return [
      "Open this page in Safari.",
      "Tap the Share button (a square with an arrow).",
      "Choose “Add to Home Screen”, then tap Add.",
    ];
  if (/Android/.test(userAgent))
    return [
      "Open this page in Chrome.",
      "Tap the ⋮ menu at the top right.",
      "Choose “Add to Home screen” or “Install app”.",
    ];
  return [
    "Open this page in Chrome or Edge.",
    "Click the install icon at the right of the address bar.",
  ];
}

/** Puts the admin portal on the phone as an app. Android can be asked directly;
 *  Apple only allows it from the Share menu, so iPhones get the steps. */
export default function InstallAdminApp() {
  // null on the server, where there is no telling.
  const installed = useSyncExternalStore(subscribe, runningAsApp, () => null);
  const [steps, setSteps] = useState<string[] | null>(null);
  if (installed !== false) return null;

  const install = async () => {
    if (!installPrompt) {
      setSteps((shown) => (shown ? null : installSteps()));
      return;
    }
    // Each offer can be used once; the browser sends another if declined.
    const offer = installPrompt;
    installPrompt = null;
    await offer.prompt();
  };

  return (
    <div className="admin-install">
      <Smartphone size={18} aria-hidden="true" />
      <p>
        <strong>Use this as an app</strong>
        <span>Opens from your home screen, without the browser bar.</span>
      </p>
      <button
        type="button"
        className="btn-ghost"
        onClick={install}
        aria-expanded={steps ? true : undefined}
      >
        Install app
      </button>
      {steps && (
        <ol role="status">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
