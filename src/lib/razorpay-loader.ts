"use client";

export type RazorpayCheckout = new (options: Record<string, unknown>) => {
  open: () => void;
};

const SRC = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<RazorpayCheckout> | null = null;

/**
 * Loads Razorpay's checkout script once per page and resolves with its
 * constructor. The checkout page calls this as soon as it has a cart, so the
 * ~100 KB script is usually ready before the shopper presses Pay; before,
 * it only started downloading after the order had been created, which added
 * a full script fetch to the wait for the payment sheet.
 *
 * A failed load is forgotten, so the next call retries instead of returning
 * the same rejection forever.
 */
export function loadRazorpayCheckout(): Promise<RazorpayCheckout> {
  const existing = (window as { Razorpay?: RazorpayCheckout }).Razorpay;
  if (existing) return Promise.resolve(existing);
  if (loading) return loading;
  loading = new Promise<RazorpayCheckout>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SRC;
    script.async = true;
    script.onload = () => {
      const Razorpay = (window as { Razorpay?: RazorpayCheckout }).Razorpay;
      if (Razorpay) resolve(Razorpay);
      else reject(new Error("Razorpay did not initialise."));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Razorpay could not be loaded."));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}
