import "server-only";

import { appendAuditEvent } from "@/lib/audit";
import { isPaidForShipping } from "@/lib/commerce";
import { db, transaction } from "@/lib/db";
import { getOrder, sendOrderEmail } from "@/lib/orders";
import { shadowfax } from "./shadowfax";
import {
  buildTimeline,
  currentStage,
  orderStatusForStage,
  TERMINAL_STAGES,
  type ShipmentStage,
  type ShippingProvider,
  type TrackingEvent,
} from "./stages";

// Add Delhivery etc. here; SHIPPING_PROVIDER picks the one new orders use.
// Existing shipments keep syncing through the provider that booked them.
const providers: Record<string, ShippingProvider> = { shadowfax };

const providerName = () =>
  (process.env.SHIPPING_PROVIDER || "shadowfax").trim().toLowerCase();

export function activeProvider() {
  const provider = providers[providerName()];
  return provider && !provider.missingConfig().length ? provider : null;
}

/** Why no provider is active, in words an admin can act on. */
function configProblem() {
  const provider = providers[providerName()];
  if (!provider)
    return `SHIPPING_PROVIDER is "${providerName()}", expected one of: ${Object.keys(providers).join(", ")}.`;
  return `${provider.label} is missing: ${provider.missingConfig().join(", ")}. Add them in Vercel and redeploy.`;
}

export function providerById(id: string) {
  return providers[id];
}

export const shippingProviders = () =>
  Object.values(providers).map(({ id, label }) => ({ id, label }));

type ShipmentRow = {
  id: string;
  order_id: string;
  provider: string;
  awb: string;
  stage: ShipmentStage;
  synced_at: Date | null;
  created_at: Date;
};

async function activeShipment(orderId: string) {
  const { rows } = await db().query<ShipmentRow>(
    "select * from public.shipments where order_id=$1 and stage<>'CANCELLED' order by created_at desc limit 1",
    [orderId],
  );
  return rows[0];
}

/** Books the courier pickup for a paid order. Returns the AWB. */
export async function bookShipment(orderId: string, actorId?: string) {
  const provider = activeProvider();
  if (!provider) throw new Error(configProblem());
  const order = await getOrder(orderId);
  if (!order || !["CONFIRMED", "PROCESSING"].includes(order.status))
    throw new Error("Only confirmed orders can be booked for pickup.");
  if (!isPaidForShipping(order.paymentStatus))
    throw new Error(
      "This order has no payment in hand (unpaid or fully refunded), so no courier can be booked.",
    );
  if (await activeShipment(orderId))
    throw new Error("This order already has a courier booking.");
  // The courier remembers client_order_ids, so a re-booking after a
  // cancellation needs a fresh one.
  const previous = Number(
    (
      await db().query(
        "select count(*) count from public.shipments where order_id=$1",
        [orderId],
      )
    ).rows[0].count,
  );
  const clientOrderId = previous ? `${order.id}-${previous + 1}` : order.id;
  const { awb } = await provider.book(order, clientOrderId);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  await transaction(async (client) => {
    await client.query(
      "insert into public.shipments(order_id,provider,awb,stage) values($1,$2,$3,'BOOKED')",
      [orderId, provider.id, awb],
    );
    // Existing emails and admin cards already read these columns.
    await client.query(
      "update public.orders set courier_name=$2,tracking_number=$3,tracking_url=$4,updated_at=now() where id=$1",
      [
        orderId,
        provider.label,
        awb,
        appUrl ? `${appUrl}/account/orders/${orderId}/track` : null,
      ],
    );
    await appendAuditEvent(client, actorId ?? null, "shipment.booked", {
      orderId,
      provider: provider.id,
      awb,
    });
  });
  return awb;
}

/**
 * Starts tracking a parcel that was shipped outside the integration: orders
 * from before it existed, or a booking made in the courier's own portal.
 * Nothing is booked; the AWB is checked against the courier and its history
 * pulled in. Works for any registered provider.
 */
export async function linkShipment(
  orderId: string,
  providerId: string,
  awb: string,
  actorId: string,
) {
  const provider = providers[providerId];
  if (!provider) throw new Error("Unknown courier.");
  if (!/^[A-Za-z0-9-]{4,64}$/.test(awb))
    throw new Error("That does not look like an AWB number.");
  const order = await getOrder(orderId);
  if (
    !order ||
    !["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"].includes(order.status)
  )
    throw new Error("Only paid, uncancelled orders can be tracked.");
  if (await activeShipment(orderId))
    throw new Error("This order is already tracked.");
  // Ask the courier first, so a typo never leaves a dead tracking record.
  const events = await provider.track(awb).catch(() => []);
  if (!events.length)
    throw new Error(`${provider.label} has no tracking history for ${awb}.`);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const shipment = await transaction(async (client) => {
    const { rows } = await client
      .query<ShipmentRow>(
        "insert into public.shipments(order_id,provider,awb,stage,created_at) values($1,$2,$3,$4,$5) returning *",
        [
          orderId,
          provider.id,
          awb,
          currentStage(events, "BOOKED"),
          // The parcel was booked long before we linked it.
          events.map((event) => event.occurredAt).sort()[0],
        ],
      )
      .catch((error) => {
        if ((error as { code?: string }).code === "23505")
          throw new Error(`AWB ${awb} is already linked to another order.`);
        throw error;
      });
    await client.query(
      "update public.orders set courier_name=$2,tracking_number=$3,tracking_url=$4,updated_at=now() where id=$1",
      [
        orderId,
        provider.label,
        awb,
        appUrl ? `${appUrl}/account/orders/${orderId}/track` : null,
      ],
    );
    await appendAuditEvent(client, actorId, "shipment.linked", {
      orderId,
      provider: provider.id,
      awb,
    });
    return rows[0];
  });
  // Old parcels: catch the order status up quietly, no late emails.
  await syncShipment(shipment, false);
  return shipment.stage;
}

/**
 * Why automatic booking is switched off, or null when it is on or was never
 * asked for. Leaving SHIPPING_PROVIDER unset means "admins ship by hand";
 * setting it with credentials missing is a mistake worth shouting about.
 */
export function shippingConfigProblem() {
  if (!process.env.SHIPPING_PROVIDER?.trim() || activeProvider()) return null;
  return configProblem();
}

async function recordBookingFailure(orderId: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.error("[shipping] auto-booking failed:", orderId, message);
  await transaction((client) =>
    appendAuditEvent(client, null, "shipment.booking_failed", {
      orderId,
      error: message,
    }),
  ).catch(() => {});
}

/** Called after payment. A courier failure must never undo a payment, so it
 *  is logged to the activity feed, shown on the admin order card, and retried
 *  by the daily maintenance cron (bookPendingShipments). */
export async function autoBookShipment(orderId: string) {
  if (!activeProvider()) {
    const problem = shippingConfigProblem();
    if (problem) await recordBookingFailure(orderId, problem);
    return false;
  }
  try {
    await bookShipment(orderId);
    return true;
  } catch (error) {
    await recordBookingFailure(orderId, error);
    return false;
  }
}

/** How far back the cron looks for paid orders that never got a booking.
 *  Older ones were most likely shipped by hand without being marked. */
const BOOKING_RETRY_DAYS = 7;

/**
 * Books every recent paid order that has no courier booking yet: the courier
 * was down, rejected the payload, or the post-payment step never ran. An order
 * with any shipment (even a cancelled one) or a tracking number is left alone,
 * so a hand-shipped or deliberately cancelled booking is never redone.
 */
export async function bookPendingShipments() {
  if (!activeProvider()) return { booked: 0, failed: 0 };
  const { rows } = await db().query<{ id: string }>(
    `select o.id from public.orders o
      where o.status in ('CONFIRMED','PROCESSING')
        and o.payment_status = 'PAID'
        and o.tracking_number is null
        and o.created_at > now() - make_interval(days => $1)
        and not exists (select 1 from public.shipments s where s.order_id = o.id)
      order by o.created_at
      limit 50`,
    [BOOKING_RETRY_DAYS],
  );
  let booked = 0;
  for (const { id } of rows) if (await autoBookShipment(id)) booked++;
  return { booked, failed: rows.length - booked };
}

/** Latest booking failure per order, for orders still waiting on a booking. */
export async function recentBookingFailures(): Promise<Record<string, string>> {
  const { rows } = await db().query<{ order_id: string; error: string }>(
    `select distinct on (metadata->>'orderId') metadata->>'orderId' order_id, metadata->>'error' error
       from public.audit_logs
      where event = 'shipment.booking_failed'
        and created_at > now() - make_interval(days => $1)
      order by metadata->>'orderId', created_at desc`,
    [BOOKING_RETRY_DAYS + 1],
  );
  return Object.fromEntries(
    rows.map((row) => [String(row.order_id), String(row.error)]),
  );
}

/** Pulls the courier's full history and moves the order along with it. */
async function syncShipment(shipment: ShipmentRow, notify = true) {
  const provider = providers[shipment.provider];
  if (!provider) return;
  const events = await provider.track(shipment.awb);
  const stage = currentStage(events, shipment.stage);
  await transaction(async (client) => {
    for (const event of events)
      await client.query(
        "insert into public.shipment_events(shipment_id,occurred_at,code,label,remarks,location,stage) values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing",
        [
          shipment.id,
          event.occurredAt,
          event.code,
          event.label,
          event.remarks,
          event.location,
          event.stage,
        ],
      );
    await client.query(
      "update public.shipments set stage=$2,synced_at=now(),updated_at=now() where id=$1",
      [shipment.id, stage],
    );
  });

  const next = orderStatusForStage(stage);
  if (!next) return;
  const pickedAt = events
    .filter((event) => event.stage && event.stage !== "BOOKED")
    .map((event) => event.occurredAt)
    .sort()[0];
  const deliveredAt = events.find(
    (event) => event.stage === "DELIVERED",
  )?.occurredAt;
  const { rowCount } = await db().query(
    `update public.orders set status=$2::public."OrderStatus",
       shipped_at=coalesce(shipped_at,$3::timestamptz,now()),
       delivered_at=case when $2::text='DELIVERED' then coalesce(delivered_at,$4::timestamptz,now()) else delivered_at end,
       updated_at=now()
     where id=$1 and status = any($5::public."OrderStatus"[])`,
    [
      shipment.order_id,
      next,
      pickedAt ?? null,
      deliveredAt ?? null,
      next === "DELIVERED"
        ? ["CONFIRMED", "PROCESSING", "SHIPPED"]
        : ["CONFIRMED", "PROCESSING"],
    ],
  );
  if (rowCount && notify)
    await sendOrderEmail(
      shipment.order_id,
      next === "DELIVERED" ? "order-delivered" : "order-shipped",
    );
}

export async function syncShipmentByAwb(providerId: string, awb: string) {
  const { rows } = await db().query<ShipmentRow>(
    "select * from public.shipments where provider=$1 and awb=$2",
    [providerId, awb],
  );
  if (rows[0]) await syncShipment(rows[0]);
  return Boolean(rows[0]);
}

export async function syncOrderShipment(orderId: string) {
  const shipment = await activeShipment(orderId);
  if (shipment) await syncShipment(shipment);
}

/** Courier callbacks are not retried, so the daily cron catches any we missed. */
export async function syncOpenShipments() {
  const { rows } = await db().query<ShipmentRow>(
    "select * from public.shipments where stage <> all($1::text[]) order by synced_at asc nulls first limit 200",
    [TERMINAL_STAGES],
  );
  let synced = 0;
  for (const shipment of rows)
    await syncShipment(shipment).then(
      () => synced++,
      (error) => console.error("[shipping] sync failed:", shipment.awb, error),
    );
  return synced;
}

/** Cancels a booking that has not been picked up yet. Throws once the parcel
 *  is with the courier, so a cancelled order never ships silently. */
export async function cancelActiveShipment(orderId: string, reason: string) {
  const shipment = await activeShipment(orderId);
  if (!shipment) return;
  if (shipment.stage !== "BOOKED")
    throw new Error(
      "This order is already with the courier and can no longer be cancelled online.",
    );
  await providers[shipment.provider]?.cancel(shipment.awb, reason);
  await db().query(
    "update public.shipments set stage='CANCELLED',updated_at=now() where id=$1",
    [shipment.id],
  );
}

const STALE_MS = 5 * 60 * 1000;

/** The tracking page view: refreshes from the courier if the copy is old. */
export async function getOrderTracking(orderId: string, placedAt: string) {
  let shipment = await activeShipment(orderId);
  if (
    shipment &&
    !TERMINAL_STAGES.includes(shipment.stage) &&
    Date.now() - (shipment.synced_at?.getTime() ?? 0) > STALE_MS
  ) {
    await syncShipment(shipment).catch((error) =>
      console.error("[shipping] on-view sync failed:", shipment?.awb, error),
    );
    shipment = await activeShipment(orderId);
  }
  const events: TrackingEvent[] = shipment
    ? (
        await db().query(
          "select occurred_at,code,label,remarks,location,stage from public.shipment_events where shipment_id=$1 order by occurred_at",
          [shipment.id],
        )
      ).rows.map((row) => ({
        occurredAt: new Date(row.occurred_at).toISOString(),
        code: String(row.code),
        label: String(row.label),
        remarks: row.remarks ? String(row.remarks) : null,
        location: row.location ? String(row.location) : null,
        stage: (row.stage as ShipmentStage | null) ?? null,
      }))
    : [];
  return {
    shipment: shipment
      ? {
          awb: shipment.awb,
          courier: providers[shipment.provider]?.label ?? shipment.provider,
          syncedAt: shipment.synced_at?.toISOString() ?? null,
        }
      : null,
    timeline: buildTimeline({
      placedAt,
      bookedAt: shipment?.created_at.toISOString() ?? null,
      stage: shipment?.stage ?? null,
      events,
    }),
  };
}
