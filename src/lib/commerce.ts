export const DEFAULT_SHIPPING_FEE_PAISE = 9_900;
export const DEFAULT_FREE_SHIPPING_PAISE = 59_900;

export function shippingPaise(
  // Eligibility is checked against the cart's value before any coupon
  // discount, so applying a coupon can never push an order that qualified
  // for free shipping back into a delivery charge.
  subtotalPaise: number,
  feePaise = DEFAULT_SHIPPING_FEE_PAISE,
  freeAbovePaise = DEFAULT_FREE_SHIPPING_PAISE,
) {
  return subtotalPaise >= freeAbovePaise ? 0 : feePaise;
}

export function couponDiscountPaise(
  subtotalPaise: number,
  type: "PERCENT" | "FIXED",
  value: number,
  maxDiscountPaise?: number | null,
) {
  const raw =
    type === "PERCENT"
      ? Math.round((subtotalPaise * value) / 100)
      : Math.round(value);
  return Math.max(
    0,
    Math.min(raw, maxDiscountPaise ?? Number.MAX_SAFE_INTEGER, subtotalPaise),
  );
}

export function isCustomerCancellationAllowed(status: string) {
  return status === "PAYMENT_PENDING" || status === "CONFIRMED";
}

export function refundablePaise(totalPaise: number, refundedPaise: number) {
  return Math.max(0, totalPaise - refundedPaise);
}

const fulfillmentTransitions: Record<string, string> = {
  CONFIRMED: "PROCESSING",
  PROCESSING: "SHIPPED",
  SHIPPED: "DELIVERED",
};

/** A paid order can be completed from any step: hand deliveries and pickups
 *  never go through a courier. Otherwise it moves one step at a time. */
export function isFulfillmentTransitionAllowed(from: string, to: string) {
  if (to === "DELIVERED") return from in fulfillmentTransitions;
  return fulfillmentTransitions[from] === to;
}

/** Whether money ever arrived. Ask this rather than reading it off the order
 *  status: orders added by hand can be "processing" with nothing paid. */
export function wasPaid(paymentStatus: string) {
  return !["UNPAID", "FAILED"].includes(paymentStatus);
}

/** Orders nobody has paid for can be cancelled or marked invalid at any step.
 *  A paid order is cancelled separately, because that refunds it. */
export function canCloseUnpaid(status: string, paymentStatus: string) {
  return status !== "CANCELLED" && !wasPaid(paymentStatus);
}

/** An invalid order is stored as a cancelled one whose reason starts with this,
 *  so customers, stock and late payments treat it like any cancelled order. */
export const INVALID_ORDER_PREFIX = "Invalid order: ";

/** An invalid order an admin has cleared from the portal. The row stays in the
 *  database; only this start of its reason changes. */
export const REMOVED_ORDER_PREFIX = "Removed invalid order: ";

export function isInvalidOrder(order: {
  status: string;
  paymentStatus: string;
  cancellationReason: string | null;
}) {
  return (
    order.status === "CANCELLED" &&
    // Paid after it was closed: it needs a refund, so do not file it away.
    !wasPaid(order.paymentStatus) &&
    Boolean(order.cancellationReason?.startsWith(INVALID_ORDER_PREFIX))
  );
}

/**
 * Build-your-own combo pricing.
 *
 * 100ml bottles sell in fixed-price bundles: 1 for Rs 1,196, 2 for Rs 1,699,
 * 3 for Rs 2,299, 4 for Rs 2,876. From four up, every bottle costs what it does
 * in the set of four (Rs 719), so a bigger order always keeps the full 40%.
 * Only SINGLE 100ml bottles count: 20ml
 * decants and the pre-made combo pack neither earn nor dilute a bundle. The
 * 4 x 100ml pack is stored with size "100ml", so the size alone is not enough;
 * without the packSize check two packs would price as "2 for Rs 1,699".
 *
 * A coupon only touches the combos ticked for it; see couponBasePaise.
 *
 * Kept here rather than in the cart context because the server reprices every
 * order from the database and must reach the same number; a discount computed
 * only on the client would be trivially forged.
 */
export const COMBO_SIZE = "100ml";
/** Sent by the offer popup's button, for a shopper already on the shop page. */
export const COMBO_FILL_EVENT = "combo:fill";
/** The single-bottle price the bundle prices (and their "% off") are set against. */
export const COMBO_LIST_PAISE = 119_600;

/** Nearest whole percent: the 4-bottle tier is 39.88%, advertised as 40%. */
const percentOff = (fullPaise: number, paidPaise: number) =>
  fullPaise > 0 ? Math.round(((fullPaise - paidPaise) * 100) / fullPaise) : 0;

/** Highest tier first. */
export const COMBO_TIERS = [
  { minQty: 4, totalPaise: 287_600 },
  { minQty: 3, totalPaise: 229_900 },
  { minQty: 2, totalPaise: 169_900 },
].map((tier) => ({
  ...tier,
  percent: percentOff(COMBO_LIST_PAISE * tier.minQty, tier.totalPaise),
}));

/** Price for `qty` bottles: the top tier's per-bottle price from four up,
 *  otherwise the cheapest mix of bundles. */
export function comboBundlePaise(qty: number, singlePaise = COMBO_LIST_PAISE) {
  const top = COMBO_TIERS[0];
  if (qty >= top.minQty) return Math.round((top.totalPaise * qty) / top.minQty);
  const best = [0];
  for (let n = 1; n <= qty; n += 1) {
    best[n] = best[n - 1] + singlePaise;
    for (const tier of COMBO_TIERS)
      if (n >= tier.minQty)
        best[n] = Math.min(best[n], best[n - tier.minQty] + tier.totalPaise);
  }
  return best[qty] ?? 0;
}

/** The next bundle up, for prompting ("add 1 more: 3 for Rs 2,299"). Null at the top. */
export function nextComboTier(qty: number) {
  const better = [...COMBO_TIERS].reverse().find((tier) => tier.minQty > qty);
  return better ? { ...better, addQty: better.minQty - qty } : null;
}

/**
 * Discount in paise for a set of cart lines. Counts total 100ml QUANTITY, so
 * two of the same bottle earn the bundle just as two different ones do.
 */
type ComboLine = {
  size: string;
  packSize: number;
  qty: number;
  unitPricePaise: number;
};

const isBundleBottle = (line: ComboLine) =>
  line.size === COMBO_SIZE && line.packSize === 1;

export function comboDiscountPaise(
  // packSize is required on purpose: every caller must say whether a line is a
  // single bottle, so a new call site cannot silently let a multi-pack in.
  lines: ComboLine[],
) {
  const eligible = lines.filter(isBundleBottle);
  const qty = eligible.reduce((sum, line) => sum + line.qty, 0);
  const eligibleSubtotal = eligible.reduce(
    (sum, line) => sum + line.unitPricePaise * line.qty,
    0,
  );
  if (qty < 2) return { percent: 0, discountPaise: 0, qty };
  // ponytail: singles inside a bundle are costed at the average 100ml price;
  // exact while every 100ml sells at one price, per-line if that ever changes.
  const bundled = comboBundlePaise(qty, Math.round(eligibleSubtotal / qty));
  const discountPaise = Math.max(0, eligibleSubtotal - bundled);
  return {
    percent: percentOff(eligibleSubtotal, eligibleSubtotal - discountPaise),
    discountPaise,
    qty,
  };
}

/** Every combo a coupon can be allowed on; each is a tick box in the admin
 *  portal. The keys are stored in coupons.combo_offers, so never rename one. */
export const COUPON_COMBOS = [
  { key: "100ml-2", label: "Any 2 bottles of 100ml", short: "2 × 100ml" },
  { key: "100ml-3", label: "Any 3 bottles of 100ml", short: "3 × 100ml" },
  {
    key: "100ml-4",
    label: "4 or more bottles of 100ml, and the ready-made 4 × 100ml set",
    short: "4+ × 100ml",
  },
  {
    key: "set-other",
    label: "Ready-made 4 × 20ml set, and any other set that is not 100ml",
    short: "4 × 20ml set",
  },
] as const;
export type CouponCombo = (typeof COUPON_COMBOS)[number]["key"];

/** The combos a stored coupon works on. Coupons saved before combo_offers
 *  existed keep what they did then: always the 20ml set, and the 100ml combos
 *  only if flagged applies_to_combos. */
export function couponCombos(row: {
  combo_offers?: unknown;
  applies_to_combos?: unknown;
}): CouponCombo[] {
  const saved = row.combo_offers;
  return COUPON_COMBOS.map((combo) => combo.key).filter((key) =>
    Array.isArray(saved)
      ? saved.includes(key)
      : key === "set-other" || row.applies_to_combos === true,
  );
}

const combo100 = (bottles: number): CouponCombo =>
  bottles >= 4 ? "100ml-4" : bottles === 3 ? "100ml-3" : "100ml-2";

/** Which combo a line belongs to; null for a bottle sold on its own. */
function lineCombo(line: ComboLine, bundleQty: number): CouponCombo | null {
  if (line.packSize > 1)
    return line.size === COMBO_SIZE ? combo100(line.packSize) : "set-other";
  return isBundleBottle(line) && bundleQty >= 2 ? combo100(bundleQty) : null;
}

/**
 * What a coupon may discount: every bottle sold on its own, plus the combos it
 * is allowed on. A 100ml bundle counts at its bundle price, not the list price.
 * A 0 result means the coupon has nothing it may apply to.
 */
export function couponBasePaise(
  lines: ComboLine[],
  allowed: readonly CouponCombo[],
) {
  const bundle = comboDiscountPaise(lines);
  const open = lines.filter((line) => {
    const combo = lineCombo(line, bundle.qty);
    return combo === null || allowed.includes(combo);
  });
  const total = open.reduce(
    (sum, line) => sum + line.unitPricePaise * line.qty,
    0,
  );
  return open.some(isBundleBottle) ? total - bundle.discountPaise : total;
}
