"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminUser } from "@/lib/auth";
import { revokeAdminDevice } from "@/lib/admin-access";
import { appendAuditEvent } from "@/lib/audit";
import { COUPON_COMBOS } from "@/lib/commerce";
import { db, transaction } from "@/lib/db";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { publicErrorMessage } from "@/lib/public-error";
import { moderateReview } from "@/lib/reviews";

export type AdminActionState = { error?: string; message?: string };
async function admin() {
  return requireAdminUser();
}

/** An empty number box means "no limit", and so does 0. */
const optionalRupees = z.coerce
  .number("Amounts must be numbers.")
  .nonnegative("Amounts cannot be below zero.")
  .max(1_000_000, "That amount is too large.")
  .transform((rupees) => Math.round(rupees * 100));

const couponSchema = z
  .object({
    id: z.string().uuid().optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9-]{3,24}$/,
        "The code must be 3 to 24 letters, numbers or dashes.",
      ),
    type: z.enum(["PERCENT", "FIXED"]),
    value: z.coerce
      .number()
      .int("The discount must be a whole number.")
      .min(1, "The discount must be at least 1.")
      .max(1_000_000, "That discount is too large."),
    minSubtotalRupees: optionalRupees,
    maxDiscountRupees: optionalRupees,
    usageLimit: z.union([
      z.literal(""),
      z.coerce
        .number()
        .int("Total uses must be a whole number.")
        .min(1, "Total uses must be at least 1, or empty for unlimited.")
        .max(1_000_000),
    ]),
    perCustomerLimit: z.coerce
      .number()
      .int("Uses per customer must be a whole number.")
      .min(1, "Uses per customer must be at least 1.")
      .max(1_000_000),
    combos: z.array(z.enum(COUPON_COMBOS.map((combo) => combo.key))),
  })
  .refine((item) => item.type !== "PERCENT" || item.value <= 100, {
    message: "Percentage discounts cannot exceed 100%.",
  });

/** Create a coupon, or change an existing one when the form sends its id. */
export async function saveCouponAction(
  _: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { user } = await admin();
    const parsed = couponSchema.safeParse({
      ...Object.fromEntries(formData),
      combos: formData.getAll("combos"),
    });
    if (!parsed.success)
      return { error: parsed.error.issues[0]?.message ?? "Invalid coupon." };
    const item = parsed.data;
    const values = [
      item.code,
      item.type,
      item.type === "FIXED" ? item.value * 100 : item.value,
      item.minSubtotalRupees,
      item.maxDiscountRupees || null,
      item.usageLimit || null,
      item.perCustomerLimit,
      item.combos,
      // Kept in step so an older version of the site never discounts a combo
      // that is not ticked here.
      COUPON_COMBOS.every((combo) => item.combos.includes(combo.key)),
    ];
    await transaction(async (client) => {
      if (item.id) {
        // Locked first, as checkout does, so no order can take the old code
        // between the check below and the update.
        const { rows } = await client.query(
          "select code from public.coupons where id=$1 for update",
          [item.id],
        );
        if (!rows[0]) throw new Error("This coupon no longer exists.");
        if (String(rows[0].code).toUpperCase() !== item.code) {
          const used = await client.query(
            "select 1 from public.orders where upper(coupon_code)=upper($1) limit 1",
            [rows[0].code],
          );
          if (used.rowCount)
            throw new Error(
              "An order has already used this code, so it cannot be renamed. Pause it and create a new coupon instead.",
            );
        }
        await client.query(
          'update public.coupons set code=$1,type=$2::public."CouponType",value=$3,min_subtotal_paise=$4,max_discount_paise=$5,usage_limit=$6,per_customer_limit=$7,combo_offers=$8::text[],applies_to_combos=$9,updated_at=now() where id=$10',
          [...values, item.id],
        );
      } else
        await client.query(
          'insert into public.coupons(code,type,value,min_subtotal_paise,max_discount_paise,usage_limit,per_customer_limit,combo_offers,applies_to_combos) values($1,$2::public."CouponType",$3,$4,$5,$6,$7,$8::text[],$9)',
          values,
        );
      await appendAuditEvent(
        client,
        user.id,
        item.id ? "coupon.updated" : "coupon.created",
        { code: item.code },
      );
    });
    revalidatePath("/admin");
    return { message: item.id ? "Coupon updated." : "Coupon created." };
  } catch (error) {
    if ((error as { code?: unknown })?.code === "23505")
      return { error: "Another coupon already uses this code." };
    console.error("[admin] saving a coupon failed:", error);
    return { error: publicErrorMessage(error, "Unable to save the coupon.") };
  }
}

export async function toggleCouponAction(formData: FormData) {
  const { user } = await admin();
  const id = z.string().uuid().parse(formData.get("id"));
  await transaction(async (client) => {
    await client.query(
      "update public.coupons set active=not active,updated_at=now() where id=$1",
      [id],
    );
    await appendAuditEvent(client, user.id, "coupon.toggled", {
      couponId: id,
    });
  });
  revalidatePath("/admin");
}

const stockChanges = z
  .array(
    z.object({
      variantId: z.string().uuid(),
      /** The count the admin was looking at. */
      from: z.number().int(),
      to: z
        .number()
        .int("Stock must be a whole number.")
        .min(0, "Stock cannot be below zero.")
        .max(100_000),
    }),
  )
  .min(1, "Change a count first.")
  .max(500);

/** Set new stock counts for one or more sizes, all of them or none. */
export async function updateStockAction(
  _: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { user } = await admin();
    const reason = z
      .string()
      .trim()
      .min(3)
      .max(200)
      .safeParse(formData.get("reason"));
    if (!reason.success) return { error: "Choose a reason." };
    const parsed = stockChanges.safeParse(
      JSON.parse(String(formData.get("changes") ?? "[]")),
    );
    if (!parsed.success)
      return { error: parsed.error.issues[0]?.message ?? "Invalid stock." };
    // Same lock order as checkout, so the two cannot deadlock.
    const changes = parsed.data.sort((a, b) =>
      a.variantId < b.variantId ? -1 : 1,
    );
    await transaction(async (client) => {
      for (const { variantId, from, to } of changes) {
        const { rows } = await client.query(
          "select pv.product_id,pv.name,pv.stock,pv.reserved,p.name product_name from public.product_variants pv join public.products p on p.id=pv.product_id where pv.id=$1 for update of pv",
          [variantId],
        );
        const row = rows[0];
        if (!row) throw new Error("One of these sizes no longer exists.");
        const label = `${row.product_name} ${row.name}`;
        // A sale since the page loaded would be silently undone otherwise.
        if (Number(row.stock) !== from)
          throw new Error(
            `${label} changed from ${from} to ${row.stock} while you were editing. Nothing was saved. Check the count and save again.`,
          );
        if (to < Number(row.reserved))
          throw new Error(
            `${label} has ${row.reserved} held for shoppers at checkout, so it cannot go below that.`,
          );
        await client.query(
          "update public.product_variants set stock=$2,updated_at=now() where id=$1",
          [variantId, to],
        );
        await client.query(
          "insert into public.inventory_movements(product_id,type,quantity,reason,actor_id) values($1,'ADJUSTMENT',$2,$3,$4)",
          [row.product_id, to - from, reason.data, user.id],
        );
        await appendAuditEvent(client, user.id, "inventory.adjusted", {
          variantId,
          quantity: to - from,
          reason: reason.data,
        });
      }
    });
    revalidatePath("/admin");
    // Availability is rendered on the cached storefront pages.
    revalidateStorefront();
    return {
      message: `Stock saved for ${changes.length} ${changes.length === 1 ? "size" : "sizes"}.`,
    };
  } catch (error) {
    // Bring the page up to date, so saving again compares with today's count.
    revalidatePath("/admin");
    return {
      error: error instanceof Error ? error.message : "Unable to save stock.",
    };
  }
}

export async function updateStoreSettingsAction(
  _: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { user } = await admin();
    const parsed = z
      .object({
        supportEmail: z.string().email(),
        supportPhone: z.string().trim().max(30).optional(),
        shippingFeeRupees: z.coerce.number().nonnegative(),
        freeShippingAboveRupees: z.coerce.number().nonnegative(),
        cancellationMessage: z.string().trim().min(10).max(300),
      })
      .safeParse(Object.fromEntries(formData));
    if (!parsed.success)
      return { error: parsed.error.issues[0]?.message ?? "Invalid settings." };
    const item = parsed.data;
    await transaction(async (client) => {
      await client.query(
        "update public.store_settings set support_email=$1,support_phone=$2,shipping_fee_paise=$3,free_shipping_above_paise=$4,cancellation_message=$5,updated_at=now() where id=1",
        [
          item.supportEmail,
          item.supportPhone || null,
          Math.round(item.shippingFeeRupees * 100),
          Math.round(item.freeShippingAboveRupees * 100),
          item.cancellationMessage,
        ],
      );
      await client.query(
        "insert into public.audit_logs(actor_id,event,metadata) values($1,'settings.updated','{}')",
        [user.id],
      );
    });
    revalidatePath("/admin");
    // The shipping fee and free-delivery threshold appear in the homepage
    // benefits strip and FAQ.
    revalidateStorefront();
    return { message: "Store settings updated." };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Unable to update settings.",
    };
  }
}

export async function updateUserRoleAction(formData: FormData) {
  const { user } = await admin();
  const parsed = z
    .object({
      profileId: z.string().uuid(),
      role: z.enum(["CUSTOMER", "ADMIN"]),
    })
    .parse(Object.fromEntries(formData));
  if (parsed.profileId === user.id && parsed.role === "CUSTOMER") {
    const count = Number(
      (
        await db().query(
          "select count(*) count from public.profiles where role='ADMIN'",
        )
      ).rows[0].count,
    );
    if (count <= 1)
      throw new Error("The final administrator cannot be removed.");
  }
  await transaction(async (client) => {
    await client.query(
      'update public.profiles set role=$2::public."UserRole",updated_at=now() where id=$1',
      [parsed.profileId, parsed.role],
    );
    await appendAuditEvent(client, user.id, "profile.role_changed", {
      profileId: parsed.profileId,
      role: parsed.role,
    });
  });
  revalidatePath("/admin");
}

export async function removeAdminDeviceAction(
  _: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const { user, device } = await admin();
    const id = z.string().uuid().parse(formData.get("deviceId"));
    if (id === device.id)
      return { error: "Use Sign out in your account for this device." };
    await revokeAdminDevice(user.id, id);
    revalidatePath("/admin");
    return { message: "That device is signed out." };
  } catch (error) {
    return {
      error: publicErrorMessage(error, "Unable to sign that device out."),
    };
  }
}

/** Review moderation. Hide takes spam off the storefront (and un-highlights
 * it); feature pins a published review to the top of its product's panel. */
export async function moderateReviewAction(formData: FormData) {
  const { user } = await admin();
  const { id, op } = z
    .object({
      id: z.string().uuid(),
      op: z.enum(["hide", "publish", "feature", "unfeature"]),
    })
    .parse(Object.fromEntries(formData));
  await transaction(async (client) => {
    await moderateReview(client, id, op);
    await appendAuditEvent(client, user.id, `review.${op}`, { reviewId: id });
  });
  revalidatePath("/admin");
  revalidateStorefront();
}
