"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminUser, requireUser } from "@/lib/auth";
import {
  cancelOrder,
  closeUnpaidOrder,
  getCustomerOrder,
  issueRefund,
  removeInvalidOrders,
  updateOrderFulfillment,
} from "@/lib/orders";
import {
  bookShipment,
  linkShipment,
  syncOpenShipments,
  syncOrderShipment,
} from "@/lib/shipping";

export type OrderActionState = { error?: string; message?: string };

export async function cancelCustomerOrderAction(
  _: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  const parsed = z
    .object({
      orderId: z.string().min(8).max(80),
      reason: z.string().trim().min(3).max(300),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Please provide a cancellation reason.",
    };
  const { user } = await requireUser();
  const owned = await getCustomerOrder(parsed.data.orderId, user.id);
  if (!owned) return { error: "Order not found." };
  try {
    await cancelOrder(parsed.data.orderId, parsed.data.reason, user.id);
    revalidatePath(`/account/orders/${parsed.data.orderId}`);
    revalidatePath("/account/orders");
    return { message: "Your order has been cancelled." };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Unable to cancel this order.",
    };
  }
}

export async function cancelAdminOrderAction(
  _: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  const { user } = await requireAdminUser();
  const parsed = z
    .object({
      orderId: z.string().min(8),
      reason: z.string().trim().min(3).max(300),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid cancellation.",
    };
  try {
    await cancelOrder(parsed.data.orderId, parsed.data.reason, user.id);
    revalidatePath("/admin");
    return { message: "Order cancelled and inventory restored." };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Unable to cancel the order.",
    };
  }
}

export async function closeUnpaidOrderAction(
  _: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  const { user } = await requireAdminUser();
  const parsed = z
    .object({
      orderId: z.string().min(8).max(80),
      as: z.enum(["cancelled", "invalid"]),
      reason: z.string().trim().min(3).max(200),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choose a reason." };
  try {
    await closeUnpaidOrder(
      parsed.data.orderId,
      parsed.data.as,
      parsed.data.reason,
      user.id,
    );
    revalidatePath("/admin");
    return {
      message:
        parsed.data.as === "invalid"
          ? "Order marked invalid."
          : "Order cancelled.",
    };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Unable to update the order.",
    };
  }
}

export async function removeInvalidOrdersAction(
  _: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  const { user } = await requireAdminUser();
  const parsed = z
    .array(z.string().min(8).max(80))
    .min(1)
    .max(250)
    .safeParse(formData.getAll("orderId"));
  if (!parsed.success) return { error: "Select at least one order." };
  try {
    const removed = await removeInvalidOrders(parsed.data, user.id);
    revalidatePath("/admin");
    return {
      message: `${removed} invalid ${removed === 1 ? "order" : "orders"} removed.`,
    };
  } catch {
    return { error: "Unable to remove these orders. Try again." };
  }
}

export async function updateFulfillmentAction(
  _: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  const { user } = await requireAdminUser();
  const parsed = z
    .object({
      orderId: z.string().min(8),
      status: z.enum(["PROCESSING", "SHIPPED", "DELIVERED"]),
      courierName: z.string().trim().max(100).optional(),
      trackingNumber: z.string().trim().max(120).optional(),
      trackingUrl: z
        .union([z.literal(""), z.string().url().startsWith("https://")])
        .optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid fulfillment details.",
    };
  try {
    await updateOrderFulfillment(
      parsed.data.orderId,
      parsed.data.status,
      parsed.data,
      user.id,
    );
    revalidatePath("/admin");
    return { message: "Order status updated." };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Unable to update the order.",
    };
  }
}

export async function refundOrderAction(
  _: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  const { user } = await requireAdminUser();
  const parsed = z
    .object({
      orderId: z.string().min(8),
      amountRupees: z.coerce.number().positive().max(10_000_000),
      refundedPaise: z.coerce.number().int().nonnegative(),
      reason: z.string().trim().min(3).max(300),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Invalid refund." };
  try {
    await issueRefund(
      parsed.data.orderId,
      Math.round(parsed.data.amountRupees * 100),
      parsed.data.reason,
      user.id,
      parsed.data.refundedPaise,
    );
    revalidatePath("/admin");
    return { message: "Refund submitted successfully." };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Unable to issue the refund.",
    };
  }
}

export async function bookShipmentAction(
  _: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  const { user } = await requireAdminUser();
  const orderId = z.string().min(8).max(80).safeParse(formData.get("orderId"));
  if (!orderId.success) return { error: "Invalid order." };
  try {
    const awb = await bookShipment(orderId.data, user.id);
    revalidatePath("/admin");
    return { message: `Pickup booked. AWB ${awb}.` };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Unable to book the pickup.",
    };
  }
}

export async function linkShipmentAction(
  _: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  const { user } = await requireAdminUser();
  const parsed = z
    .object({
      orderId: z.string().min(8).max(80),
      provider: z.string().min(1).max(40),
      awb: z.string().trim().min(4).max(64),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter the courier and AWB number." };
  try {
    const stage = await linkShipment(
      parsed.data.orderId,
      parsed.data.provider,
      parsed.data.awb,
      user.id,
    );
    revalidatePath("/admin");
    return { message: `Tracking started: ${stage.replaceAll("_", " ")}.` };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Unable to start tracking.",
    };
  }
}

/** The Orders page's sync button: every parcel still on its way, in one go. */
export async function syncShipmentsAction(): Promise<OrderActionState> {
  await requireAdminUser();
  try {
    const { synced, failed, completed } = await syncOpenShipments();
    revalidatePath("/admin");
    const done = completed
      ? ` ${completed} delivered and marked completed.`
      : "";
    if (failed)
      return {
        error: `The courier did not answer for ${failed} of ${synced + failed} parcels. Try again in a minute.${done}`,
      };
    if (!synced) return { message: "No parcels are on their way." };
    return {
      message: `${synced} ${synced === 1 ? "parcel" : "parcels"} up to date.${done}`,
    };
  } catch (error) {
    console.error("[shipping] admin sync failed:", error);
    return { error: "Unable to sync courier status." };
  }
}

export async function refreshTrackingAction(formData: FormData) {
  await requireAdminUser();
  const orderId = z.string().min(8).max(80).parse(formData.get("orderId"));
  await syncOrderShipment(orderId);
  revalidatePath(`/admin/orders/${orderId}/track`);
}
