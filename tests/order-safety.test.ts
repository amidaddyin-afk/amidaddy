import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  isTimeout,
  PAYMENT_SHEET_SECONDS,
  refundIdempotencyKey,
  STOCK_HOLD_MINUTES,
} from "../src/lib/razorpay.ts";

test("the same refund always has the same key, a further refund a new one", () => {
  const first = refundIdempotencyKey("AM-ABC-1234", 0, 5000);
  assert.equal(first, refundIdempotencyKey("AM-ABC-1234", 0, 5000));
  assert.notEqual(first, refundIdempotencyKey("AM-ABC-1234", 5000, 5000));
  assert.notEqual(first, refundIdempotencyKey("AM-ABC-1234", 0, 6000));
  assert.notEqual(first, refundIdempotencyKey("AM-ABC-9999", 0, 5000));
  // Razorpay's rule for keys.
  assert.match(first, /^[A-Za-z0-9_-]{10,}$/);
});

test("the payment sheet closes before the bottles are released", () => {
  assert.ok(PAYMENT_SHEET_SECONDS < STOCK_HOLD_MINUTES * 60);
});

test("a timeout is told apart from other failures", () => {
  assert.equal(isTimeout(new DOMException("late", "TimeoutError")), true);
  assert.equal(isTimeout(new Error("late")), false);
  assert.equal(isTimeout("late"), false);
});

test("every server call to an outside service has a time limit", () => {
  for (const file of [
    "src/lib/orders.ts",
    "src/lib/mailer.ts",
    "src/lib/shipping/shadowfax.ts",
    "src/features/auth/actions.ts",
    "src/app/api/checkout/route.ts",
    "src/app/api/checkout/verify/route.ts",
  ]) {
    const source = readFileSync(file, "utf8");
    const calls = source.match(/\bfetch\(/g)?.length ?? 0;
    const limits = source.match(/AbortSignal\.timeout\(/g)?.length ?? 0;
    assert.ok(calls > 0 && limits >= calls, `${file}: ${calls} / ${limits}`);
  }
});
