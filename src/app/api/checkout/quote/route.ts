import { NextRequest, NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/public-error";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { quoteCheckout, releaseExpiredStock } from "@/lib/orders";
import { takeRequestLimit } from "@/lib/request-rate-limit";

const quoteSchema = z.object({
  email: z.string().trim().email().max(254),
  couponCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,24}$/),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        qty: z.number().int().min(1).max(10),
      }),
    )
    .min(1)
    .max(30),
});

export async function POST(request: NextRequest) {
  try {
    if (!(await takeRequestLimit("checkout-quote", 30, 10 * 60)))
      return NextResponse.json(
        { error: "Too many coupon attempts. Please try again shortly." },
        { status: 429 },
      );
    const parsed = quoteSchema.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.path[0] === "email"
              ? "Enter a valid email address before applying the coupon."
              : "Enter a valid coupon code.",
        },
        { status: 400 },
      );
    const [current] = await Promise.all([
      getCurrentUser(),
      releaseExpiredStock({ force: true }),
    ]);
    const email =
      current?.user.email_confirmed_at && current.user.email
        ? current.user.email
        : parsed.data.email;
    const quote = await quoteCheckout({ ...parsed.data, email });
    return NextResponse.json(quote);
  } catch (error) {
    // Logged so a failed checkout can be diagnosed; only our own
    // customer-facing messages are sent back, never database errors.
    console.error("[checkout-quote] failed:", error);
    return NextResponse.json(
      { error: publicErrorMessage(error, "Unable to apply coupon.") },
      { status: 400 },
    );
  }
}
