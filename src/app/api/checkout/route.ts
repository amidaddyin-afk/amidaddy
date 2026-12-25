import { NextRequest, NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/public-error";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { normalizeIndianMobile } from "@/lib/commerce";
import { takeRequestLimit } from "@/lib/request-rate-limit";
import {
  cancelOrder,
  createPendingOrder,
  recordPaymentOrder,
  releaseExpiredStock,
} from "@/lib/orders";
import { isTimeout, RAZORPAY_TIMEOUT_MS } from "@/lib/razorpay";
import { revalidateStorefront } from "@/lib/revalidate-storefront";

const checkoutSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    // Stored as the bare 10 digits the courier booking needs.
    phone: z
      .string()
      .trim()
      .max(20)
      .transform((value, ctx) => {
        const mobile = normalizeIndianMobile(value);
        if (!mobile)
          ctx.addIssue({
            code: "custom",
            message:
              "Enter a 10-digit Indian mobile number so the courier can reach you.",
          });
        return mobile ?? value;
      }),
    address: z.string().trim().min(8).max(300),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    postalCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
  }),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1).max(80),
        qty: z.number().int().min(1).max(10),
      }),
    )
    .min(1)
    .max(30),
  couponCode: z.string().trim().max(40).optional(),
});

export async function POST(request: NextRequest) {
  try {
    // Independent round trips, run side by side: the rate-limit write and the
    // session lookup each cost a trip to the database region. The session is
    // only used once the limit allows the request.
    const [allowed, current, released] = await Promise.all([
      takeRequestLimit("checkout", 10, 10 * 60),
      getCurrentUser().catch(() => null),
      // Bottles held by unpaid checkouts go back on sale before this order
      // checks what is available.
      releaseExpiredStock({ force: true }),
    ]);
    if (released) revalidateStorefront();
    if (!allowed)
      return NextResponse.json(
        { error: "Too many checkout attempts. Please try again shortly." },
        { status: 429 },
      );
    const parsed = checkoutSchema.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Please check your delivery details.",
        },
        { status: 400 },
      );
    const verified = Boolean(
      current?.user.email_confirmed_at && current.user.email,
    );
    const customer = verified
      ? { ...parsed.data.customer, email: current!.user.email! }
      : parsed.data.customer;
    const applicationOrderId = `AM-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
    const pending = await createPendingOrder({
      id: applicationOrderId,
      customerId: verified ? current!.user.id : null,
      customer,
      items: parsed.data.items,
      couponCode: parsed.data.couponCode,
    });
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      await cancelOrder(
        applicationOrderId,
        "Payment provider is not configured.",
      );
      return NextResponse.json(
        { error: "Payments are temporarily unavailable." },
        { status: 503 },
      );
    }
    const razorpayRequest = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: pending.amountPaise,
        currency: "INR",
        receipt: applicationOrderId,
        notes: { amidaddy_order_id: applicationOrderId },
      }),
      signal: AbortSignal.timeout(RAZORPAY_TIMEOUT_MS),
    })
      .then(async (response) => ({
        ok: response.ok,
        order: (await response.json()) as {
          id?: string;
          error?: { description?: string };
        },
      }))
      .catch((error: unknown) => ({ error }));
    if ("error" in razorpayRequest) {
      // No answer: give the bottles back now rather than when the hold ends.
      console.error("[checkout] Razorpay unreachable:", razorpayRequest.error);
      await cancelOrder(applicationOrderId, "Payment provider did not answer.");
      return NextResponse.json(
        {
          error:
            "The payment service is not responding. You have not been charged. Please try again.",
        },
        { status: isTimeout(razorpayRequest.error) ? 504 : 502 },
      );
    }
    const razorpayOrder = razorpayRequest.order;
    if (!razorpayRequest.ok || !razorpayOrder.id) {
      await cancelOrder(applicationOrderId, "Payment order creation failed.");
      return NextResponse.json(
        {
          error:
            razorpayOrder.error?.description ??
            "Unable to create payment order.",
        },
        { status: 502 },
      );
    }
    await recordPaymentOrder(applicationOrderId, razorpayOrder.id);
    return NextResponse.json({
      applicationOrderId,
      razorpayOrderId: razorpayOrder.id,
      keyId,
      amount: pending.amountPaise,
      currency: "INR",
      customer: {
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
      },
      totals: pending,
    });
  } catch (error) {
    // Logged so a failed checkout can be diagnosed; only our own
    // customer-facing messages are sent back, never database errors.
    console.error("[checkout] failed:", error);
    return NextResponse.json(
      { error: publicErrorMessage(error, "Unable to begin checkout.") },
      { status: 400 },
    );
  }
}
