import Link from "next/link";
import { CheckCircle2, Clock3 } from "lucide-react";
import ClearCartOnSuccess from "@/components/ClearCartOnSuccess";
import PurchaseEvent from "@/components/PurchaseEvent";
import { getOrder } from "@/lib/orders";

export const dynamic = "force-dynamic";
export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order: id } = await searchParams;
  const order = id ? await getOrder(id).catch(() => undefined) : undefined;
  const received = Boolean(order && order.paymentStatus === "PAID");
  // Paid after the order had closed and the bottles were gone.
  const closed =
    received && ["EXPIRED", "CANCELLED"].includes(order?.status ?? "");
  const paid = received && !closed;
  return (
    <main data-surface="commerce" className="empty-state">
      <ClearCartOnSuccess paid={paid} />
      {paid && order && (
        <PurchaseEvent
          order={{
            id: order.id,
            subtotalPaise: order.subtotalPaise,
            shippingPaise: order.shippingPaise,
            taxPaise: order.taxPaise,
            discountPaise: order.discountPaise,
            couponCode: order.couponCode,
            items: order.lines.map((line) => ({
              item_id: line.productId,
              item_name: line.name,
              item_variant: line.size,
              price: Math.round(line.unitPricePaise) / 100,
              quantity: line.qty,
            })),
          }}
        />
      )}
      {paid ? <CheckCircle2 size={52} /> : <Clock3 size={52} />}
      <p className="eyebrow mt-6">
        {paid
          ? "Payment confirmed"
          : closed
            ? "Payment received"
            : "Confirming payment"}
      </p>
      <h1>
        {paid
          ? "Your signature is on its way."
          : closed
            ? "Your order had already closed."
            : "We are checking your payment."}
      </h1>
      <p className="text-subtle max-w-lg text-sm leading-7">
        {paid
          ? `Order ${order!.id} is confirmed. Sign in with the same verified email to track every step.`
          : closed
            ? `Your payment for order ${order!.id} arrived after it closed, so we could not confirm it. We will refund you. Questions? Write to support@amidaddy.in.`
            : "Razorpay confirmation can take a few moments. Your order will update automatically from the secure payment notification."}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/account/orders" className="lux-button">
          Track my order
        </Link>
        <Link href="/shop" className="btn-ghost">
          Continue exploring
        </Link>
      </div>
    </main>
  );
}
