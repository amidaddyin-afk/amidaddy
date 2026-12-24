import { NextRequest, NextResponse } from "next/server";
import { expirePendingOrders } from "@/lib/orders";
import { pruneRequestLimits } from "@/lib/request-rate-limit";
import { pruneAnalyticsEvents } from "@/lib/analytics-server";
import { runLeadNurtureCampaigns } from "@/lib/campaigns";
import { bookPendingShipments, syncOpenShipments } from "@/lib/shipping";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Before the sync below, so a parcel booked now gets tracked in the same run.
  const pendingBookings = await bookPendingShipments().catch((error) => {
    console.error("[maintenance] pending shipment booking failed:", error);
    return { booked: 0, failed: 0 };
  });
  const [expired, prunedRateLimits, prunedAnalytics, leadNurture, shipments] =
    await Promise.all([
      expirePendingOrders(),
      pruneRequestLimits(),
      pruneAnalyticsEvents().catch((error) => {
        console.error("[maintenance] analytics prune failed:", error);
        return 0;
      }),
      runLeadNurtureCampaigns().catch((error) => {
        console.error("[maintenance] lead nurture campaigns failed:", error);
        return { signupNudges: 0, checkoutNudges: 0 };
      }),
      syncOpenShipments().catch((error) => {
        console.error("[maintenance] shipment sync failed:", error);
        return 0;
      }),
    ]);
  return NextResponse.json({
    expired,
    prunedRateLimits,
    prunedAnalytics,
    leadNurture,
    shipments,
    pendingBookings,
  });
}
