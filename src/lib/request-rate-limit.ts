import "server-only";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { clientIp, ipNetwork } from "@/lib/client-ip";
import { db } from "@/lib/db";

async function visitorWindow(scope: string, windowSeconds: number) {
  const ip = clientIp(await headers());
  const identityHash = createHash("sha256")
    .update(`${scope}:${ip ? ipNetwork(ip) : "unknown"}`)
    .digest("hex");
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  return { identityHash, windowStart: new Date(now - (now % windowMs)) };
}

export async function takeRequestLimit(
  scope: string,
  limit: number,
  windowSeconds: number,
) {
  const { identityHash, windowStart } = await visitorWindow(
    scope,
    windowSeconds,
  );
  const { rows } = await db().query(
    "insert into public.request_rate_limits(scope,identity_hash,window_start,attempts) values($1,$2,$3,1) on conflict(scope,identity_hash,window_start) do update set attempts=public.request_rate_limits.attempts+1 returning attempts",
    [scope, identityHash, windowStart],
  );
  return Number(rows[0]?.attempts ?? limit + 1) <= limit;
}

/** Has this visitor used up a limit already? Does not count as an attempt. */
export async function requestLimitReached(
  scope: string,
  limit: number,
  windowSeconds: number,
) {
  const { identityHash, windowStart } = await visitorWindow(
    scope,
    windowSeconds,
  );
  const { rows } = await db().query(
    "select attempts from public.request_rate_limits where scope=$1 and identity_hash=$2 and window_start=$3",
    [scope, identityHash, windowStart],
  );
  return Number(rows[0]?.attempts ?? 0) >= limit;
}

export async function pruneRequestLimits() {
  const result = await db().query(
    "delete from public.request_rate_limits where window_start < now() - interval '1 day'",
  );
  return result.rowCount ?? 0;
}
