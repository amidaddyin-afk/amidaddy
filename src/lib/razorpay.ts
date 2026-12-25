export type RazorpayPaymentEvent = {
  orderId?: string;
  paymentId?: string;
  amount?: number;
  currency?: string;
  status?: string;
};

/** How long to wait for Razorpay before giving up on a request. */
export const RAZORPAY_TIMEOUT_MS = 10_000;

/** How long an unpaid order holds its bottles. */
export const STOCK_HOLD_MINUTES = 20;

/** The payment sheet closes before the hold ends, leaving time for a payment
 *  made in the last seconds to be confirmed while the bottles are still held. */
export const PAYMENT_SHEET_SECONDS = 15 * 60;

/**
 * The same refund always gets the same key, so Razorpay pays it once however
 * often it is sent. The amount already refunded is part of the key: a second,
 * intended refund of the same amount is a different request.
 */
export function refundIdempotencyKey(
  orderId: string,
  refundedPaise: number,
  amountPaise: number,
) {
  return `refund-${orderId}-${refundedPaise}-${amountPaise}`.replace(
    /[^A-Za-z0-9_-]/g,
    "_",
  );
}

export function isTimeout(error: unknown) {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

export function isMatchingCapturedPayment(
  payment: RazorpayPaymentEvent,
  expectedOrderId: string,
  expectedAmountPaise: number,
) {
  return (
    payment.orderId === expectedOrderId &&
    payment.amount === expectedAmountPaise &&
    payment.currency === "INR" &&
    payment.status === "captured"
  );
}
