import assert from "node:assert/strict";
import test from "node:test";
import {
  canCloseUnpaid,
  INVALID_ORDER_PREFIX,
  REMOVED_ORDER_PREFIX,
  isInvalidOrder,
  comboDiscountPaise,
  comboBundlePaise,
  COUPON_COMBOS,
  couponBasePaise,
  couponCombos,
  COMBO_TIERS,
  couponDiscountPaise,
  nextComboTier,
  isCustomerCancellationAllowed,
  isFulfillmentTransitionAllowed,
  refundablePaise,
  shippingPaise,
  wasPaid,
} from "../src/lib/commerce.ts";
import { includedGstPaise } from "../src/lib/money.ts";
import { isMatchingCapturedPayment } from "../src/lib/razorpay.ts";

test("shipping is charged below the pre-coupon subtotal threshold", () => {
  assert.equal(shippingPaise(59_899), 9_900);
  assert.equal(shippingPaise(59_900), 0);
});

test("a coupon discount cannot cost an order its free shipping", () => {
  // Pre-coupon subtotal clears the threshold; a coupon that drops the paid
  // merchandise total below it must not bring shipping back.
  const subtotalPaise = 60_000;
  assert.equal(shippingPaise(subtotalPaise), 0);
});

test("coupon calculations enforce maximum discount and subtotal", () => {
  assert.equal(couponDiscountPaise(100_000, "PERCENT", 20), 20_000);
  assert.equal(couponDiscountPaise(100_000, "PERCENT", 20, 15_000), 15_000);
  assert.equal(couponDiscountPaise(25_000, "FIXED", 40_000), 25_000);
});

test("GST is extracted from an inclusive price", () => {
  assert.equal(includedGstPaise(118_000, 18), 18_000);
});

test("customer cancellation closes when processing begins", () => {
  assert.equal(isCustomerCancellationAllowed("PAYMENT_PENDING"), true);
  assert.equal(isCustomerCancellationAllowed("CONFIRMED"), true);
  assert.equal(isCustomerCancellationAllowed("PROCESSING"), false);
});

test("fulfillment only moves forward through the supported timeline", () => {
  assert.equal(isFulfillmentTransitionAllowed("CONFIRMED", "PROCESSING"), true);
  assert.equal(isFulfillmentTransitionAllowed("PROCESSING", "SHIPPED"), true);
  assert.equal(isFulfillmentTransitionAllowed("SHIPPED", "DELIVERED"), true);
  assert.equal(isFulfillmentTransitionAllowed("CONFIRMED", "SHIPPED"), false);
});

test("a paid order can be completed from any step, an unpaid or closed one never", () => {
  for (const from of ["CONFIRMED", "PROCESSING", "SHIPPED"])
    assert.equal(isFulfillmentTransitionAllowed(from, "DELIVERED"), true, from);
  for (const from of ["PAYMENT_PENDING", "EXPIRED", "CANCELLED", "DELIVERED"])
    assert.equal(
      isFulfillmentTransitionAllowed(from, "DELIVERED"),
      false,
      from,
    );
});

test("only unpaid orders can be cancelled or marked invalid without a refund", () => {
  assert.equal(canCloseUnpaid("PAYMENT_PENDING", "UNPAID"), true);
  assert.equal(canCloseUnpaid("EXPIRED", "FAILED"), true);
  // Added by hand: it moved on without any payment.
  for (const status of ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"])
    assert.equal(canCloseUnpaid(status, "UNPAID"), true, status);
  assert.equal(canCloseUnpaid("CANCELLED", "UNPAID"), false);
  // Paid after it expired: the customer is owed a refund.
  assert.equal(canCloseUnpaid("EXPIRED", "PAID"), false);
  for (const status of ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"])
    assert.equal(canCloseUnpaid(status, "PAID"), false, status);
});

test("an order counts as paid by its payment, including once refunded", () => {
  for (const status of ["UNPAID", "FAILED"])
    assert.equal(wasPaid(status), false, status);
  for (const status of [
    "PAID",
    "REFUND_PENDING",
    "PARTIALLY_REFUNDED",
    "REFUNDED",
  ])
    assert.equal(wasPaid(status), true, status);
});

test("an invalid order that gets paid later stops showing as invalid", () => {
  const order = {
    status: "CANCELLED",
    paymentStatus: "FAILED",
    cancellationReason: `${INVALID_ORDER_PREFIX}Test order`,
  };
  assert.equal(isInvalidOrder(order), true);
  assert.equal(isInvalidOrder({ ...order, paymentStatus: "PAID" }), false);
  assert.equal(
    isInvalidOrder({ ...order, cancellationReason: "Changed my mind" }),
    false,
  );
  // Cleared from the portal: must not match, or it would be offered again.
  assert.equal(
    isInvalidOrder({
      ...order,
      cancellationReason: `${REMOVED_ORDER_PREFIX}Test order`,
    }),
    false,
  );
});

test("remaining refundable amount cannot be negative", () => {
  assert.equal(refundablePaise(119_900, 20_000), 99_900);
  assert.equal(refundablePaise(119_900, 140_000), 0);
});

test("payment confirmation requires the exact order, amount, currency and captured state", () => {
  const payment = {
    orderId: "order_test",
    paymentId: "pay_test",
    amount: 119_900,
    currency: "INR",
    status: "captured",
  };
  assert.equal(isMatchingCapturedPayment(payment, "order_test", 119_900), true);
  assert.equal(
    isMatchingCapturedPayment({ ...payment, amount: 1 }, "order_test", 119_900),
    false,
  );
  assert.equal(
    isMatchingCapturedPayment(
      { ...payment, currency: "USD" },
      "order_test",
      119_900,
    ),
    false,
  );
  assert.equal(
    isMatchingCapturedPayment(
      { ...payment, status: "authorized" },
      "order_test",
      119_900,
    ),
    false,
  );
  assert.equal(
    isMatchingCapturedPayment(payment, "order_other", 119_900),
    false,
  );
});

const bottle = (qty: number, size = "100ml", unitPricePaise = 119_600) => ({
  size,
  packSize: 1,
  qty,
  unitPricePaise,
});

test("a pre-made 4 x 100ml pack never counts as a bundle bottle", () => {
  // Stored with size "100ml"; without the packSize check two packs
  // (Rs 8,598) would price as "2 for Rs 1,599".
  const pack = { size: "100ml", packSize: 4, qty: 2, unitPricePaise: 429_900 };
  assert.equal(comboDiscountPaise([pack]).discountPaise, 0);
  // Nor does a pack plus one single unlock the 2-bottle price.
  assert.equal(comboDiscountPaise([pack, bottle(1)]).discountPaise, 0);
});

test("bundles are 1196 / 1699 / 2299 / 2876, and Rs 719 a bottle beyond that", () => {
  assert.equal(comboBundlePaise(1), 119_600);
  assert.equal(comboBundlePaise(2), 169_900);
  assert.equal(comboBundlePaise(3), 229_900);
  assert.equal(comboBundlePaise(4), 287_600);
  assert.equal(comboBundlePaise(5), 5 * 71_900);
  assert.equal(comboBundlePaise(6), 6 * 71_900);
  assert.equal(comboBundlePaise(8), 2 * 287_600);
  // Four or more is always 40% off, as the offer says.
  for (let qty = 4; qty <= 40; qty += 1) {
    const { percent, discountPaise } = comboDiscountPaise([bottle(qty)]);
    assert.equal(percent, 40, `${qty} bottles`);
    assert.equal(qty * 119_600 - discountPaise, qty * 71_900);
  }
  // Nearest whole percent: 28.97, 35.93, 39.88 -> 29, 36, 40.
  assert.deepEqual(
    COMBO_TIERS.map((tier) => tier.percent),
    [40, 36, 29],
  );
});

test("no mix of products takes the offer past 40% or onto a 20ml", () => {
  const LIST = 119_600;
  // Price of 100ml singles alone, by quantity.
  const paid = (qty: number) =>
    qty * LIST - comboDiscountPaise([bottle(qty)]).discountPaise;
  const set20 = { size: "20ml", packSize: 4, qty: 1, unitPricePaise: 69_500 };
  const set100 = {
    size: "100ml",
    packSize: 4,
    qty: 1,
    unitPricePaise: 287_600,
  };
  for (let big = 0; big <= 20; big += 1)
    for (let small = 0; small <= 12; small += 1)
      for (const extras of [[], [set20], [set100], [set20, set100]]) {
        // Spread over several scents, as a real bag would be.
        const lines = [
          bottle(Math.ceil(big / 2)),
          bottle(Math.floor(big / 2)),
          bottle(small, "20ml", 19_700),
          ...extras,
        ].filter((line) => line.qty > 0);
        const { discountPaise } = comboDiscountPaise(lines);
        const label = `${big} x 100ml + ${small} x 20ml + ${extras.length} sets`;
        // The saving depends on the 100ml singles only: everything else in the
        // bag is charged in full.
        assert.equal(discountPaise, big * LIST - paid(big), label);
        assert.ok(discountPaise * 100 <= big * LIST * 40, label);
      }

  // Four 100ml and one 20ml: Rs 2,876 plus the full Rs 197.
  const lines = [bottle(4), bottle(1, "20ml", 19_700)];
  const total = 4 * LIST + 19_700 - comboDiscountPaise(lines).discountPaise;
  assert.equal(total, 287_600 + 19_700);
  // 20ml bottles alone never earn it, however many.
  for (let qty = 1; qty <= 40; qty += 1)
    assert.equal(
      comboDiscountPaise([bottle(qty, "20ml", 19_700)]).discountPaise,
      0,
    );
});

test("only 100ml bottles count toward the combo tier", () => {
  // Two 20ml decants are not a combo, and earn nothing.
  const decants = comboDiscountPaise([bottle(2, "20ml", 19_700)]);
  assert.equal(decants.percent, 0);
  assert.equal(decants.discountPaise, 0);

  // A 20ml alongside two 100ml neither blocks the tier nor is discounted:
  // the saving is 10% of the 100ml lines only.
  const mixed = comboDiscountPaise([bottle(2), bottle(1, "20ml", 19_700)]);
  assert.equal(mixed.discountPaise, 2 * 119_600 - 169_900);
});

test("the same bottle twice earns the tier, like two different ones", () => {
  const twoOfOne = comboDiscountPaise([bottle(2)]);
  const oneEach = comboDiscountPaise([bottle(1), bottle(1)]);
  assert.equal(twoOfOne.percent, 29);
  assert.deepEqual(twoOfOne, oneEach);
});

test("four bottles cost exactly Rs 2,876", () => {
  const set = comboDiscountPaise([bottle(4)]);
  assert.equal(4 * 119_600 - set.discountPaise, 287_600);
  assert.equal(set.percent, 40);
  // One bottle is full price.
  assert.equal(comboDiscountPaise([bottle(1)]).discountPaise, 0);
});

test("a coupon discounts only the combos ticked for it", () => {
  const decant = bottle(1, "20ml", 19_700);
  const pack100 = {
    size: "100ml",
    packSize: 4,
    qty: 1,
    unitPricePaise: 287_600,
  };
  const set20 = { size: "20ml", packSize: 4, qty: 1, unitPricePaise: 69_500 };
  // Bottles sold on their own are never a combo.
  assert.equal(couponBasePaise([bottle(1)], []), 119_600);
  assert.equal(couponBasePaise([bottle(4, "20ml", 19_700)], []), 78_800);
  // Each 100ml tier is its own tick, and counts at the bundle price.
  assert.equal(couponBasePaise([bottle(2), decant], []), 19_700);
  assert.equal(couponBasePaise([bottle(2), decant], ["100ml-2"]), 189_600);
  assert.equal(couponBasePaise([bottle(3)], ["100ml-2"]), 0);
  assert.equal(couponBasePaise([bottle(3)], ["100ml-3"]), 229_900);
  assert.equal(couponBasePaise([bottle(4)], ["100ml-4"]), 287_600);
  assert.equal(couponBasePaise([bottle(5)], ["100ml-4"]), 359_500);
  // Ready-made sets.
  assert.equal(couponBasePaise([pack100], ["100ml-4"]), 287_600);
  assert.equal(couponBasePaise([pack100], ["set-other"]), 0);
  assert.equal(couponBasePaise([set20], ["set-other"]), 69_500);
  assert.equal(couponBasePaise([set20], []), 0);
  // One combo ticked, another in the same bag left alone.
  assert.equal(couponBasePaise([bottle(2), set20], ["set-other"]), 69_500);
  assert.equal(couponBasePaise([bottle(2), pack100], ["100ml-4"]), 287_600);
});

test("coupons saved before combo ticks existed behave as they did", () => {
  const all = COUPON_COMBOS.map((combo) => combo.key);
  assert.deepEqual(couponCombos({ applies_to_combos: false }), ["set-other"]);
  assert.deepEqual(
    couponCombos({ combo_offers: null, applies_to_combos: true }),
    all,
  );
  // Once saved, the ticks win, including "none".
  assert.deepEqual(
    couponCombos({ combo_offers: [], applies_to_combos: true }),
    [],
  );
});

test("the next-tier prompt names how many more bottles are needed", () => {
  assert.equal(nextComboTier(0)?.addQty, 2);
  assert.equal(nextComboTier(1)?.totalPaise, 169_900);
  assert.equal(nextComboTier(2)?.totalPaise, 229_900);
  assert.equal(nextComboTier(3)?.addQty, 1);
  assert.equal(nextComboTier(3)?.totalPaise, 287_600);
  // Nothing left to unlock at the top tier.
  assert.equal(nextComboTier(4), null);
});
