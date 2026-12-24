import type { VercelConfig } from "@vercel/config/v1";

// Runs order-expiry, rate-limit pruning, and the lead-nurture email
// campaigns (see src/lib/campaigns.ts) once a day. The route itself checks
// the Authorization: Bearer CRON_SECRET header, which Vercel Cron sends
// automatically — set CRON_SECRET in the project's environment variables
// before this can run successfully.
//
// Once daily, not every 15 minutes: this project is on Vercel's Hobby plan,
// which only allows daily cron schedules. Upgrading to Pro would unlock a
// tighter schedule if the 48h/3h nurture windows ever need to be closer to
// real time.
export const config: VercelConfig = {
  crons: [{ path: "/api/maintenance", schedule: "0 3 * * *" }],
  // Run functions next to the database. Both Supabase projects (live and
  // sandbox) are in AWS ap-northeast-1, Tokyo (found 24 Dec 2026 by matching
  // db.<ref>.supabase.co against AWS's published IP ranges). The default,
  // iad1 (Washington DC), put a US round trip on every query: about a dozen
  // of them before the Razorpay sheet opens. If the database ever moves
  // (say, to ap-south-1 Mumbai), move this with it (bom1).
  regions: ["hnd1"],
};
