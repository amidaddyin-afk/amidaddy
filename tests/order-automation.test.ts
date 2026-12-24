import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// These modules import server-only code (database, env), so their wiring is
// checked at the source level, as tests/storefront-cache.test.ts does.
const orders = readFileSync("src/lib/orders.ts", "utf8");
const shipping = readFileSync("src/lib/shipping/index.ts", "utf8");
const maintenance = readFileSync("src/app/api/maintenance/route.ts", "utf8");

const markOrderPaid = orders.slice(
  orders.indexOf("export async function markOrderPaid"),
  orders.indexOf("export async function listOrders"),
);

test("a failed confirmation email cannot stop the courier booking", () => {
  assert.match(
    markOrderPaid,
    /sendOrderEmail\(orderId, "order-confirmed"\)\.catch\(/,
  );
  assert.match(markOrderPaid, /autoBookShipment\(orderId\)\.catch\(/);
  assert.ok(
    markOrderPaid.indexOf("sendOrderEmail") <
      markOrderPaid.indexOf("autoBookShipment"),
  );
});

test("the daily cron books paid orders that missed their booking", () => {
  assert.match(maintenance, /bookPendingShipments\(\)/);
  assert.ok(
    maintenance.indexOf("bookPendingShipments()") <
      maintenance.indexOf("syncOpenShipments()"),
    "book first so new parcels are tracked in the same run",
  );
  const retry = shipping.slice(
    shipping.indexOf("export async function bookPendingShipments"),
    shipping.indexOf("export async function recentBookingFailures"),
  );
  // Never re-book a hand-shipped order or one with any booking history.
  assert.match(retry, /tracking_number is null/);
  assert.match(retry, /not exists \(select 1 from public\.shipments/);
  assert.match(retry, /payment_status = 'PAID'/);
});

test("a misconfigured courier is reported instead of silently skipped", () => {
  const auto = shipping.slice(
    shipping.indexOf("export async function autoBookShipment"),
    shipping.indexOf("const BOOKING_RETRY_DAYS"),
  );
  assert.match(auto, /shippingConfigProblem\(\)/);
  assert.match(auto, /recordBookingFailure\(/);
  assert.match(
    readFileSync("src/components/AdminPortal.tsx", "utf8"),
    /overview\.shippingProblem/,
  );
});

test("the booking button and the server both refuse unpaid or refunded orders", () => {
  const book = shipping.slice(
    shipping.indexOf("export async function bookShipment"),
    shipping.indexOf("export async function linkShipment"),
  );
  assert.match(book, /isPaidForShipping\(order\.paymentStatus\)/);
  const portal = readFileSync("src/components/AdminPortal.tsx", "utf8");
  const canBook = portal.slice(portal.indexOf("const canBook"));
  assert.match(
    canBook.slice(0, 300),
    /isPaidForShipping\(order\.paymentStatus\)/,
  );
});

test("a paid order is booked automatically, with no button press", () => {
  // markOrderPaid runs once, at the moment payment is confirmed.
  assert.match(markOrderPaid, /set status='CONFIRMED',payment_status='PAID'/);
  assert.match(markOrderPaid, /await autoBookShipment\(orderId\)/);
});
