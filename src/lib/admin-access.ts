import "server-only";

import { randomBytes, randomUUID, type JsonWebKey } from "node:crypto";
import { cookies, headers } from "next/headers";
import {
  deviceLabel,
  hashLoginCode,
  issueTicket,
  newLoginCode,
  sameText,
} from "@/lib/admin-device";
import { appendAuditEvent } from "@/lib/audit";
import { clientIp } from "@/lib/client-ip";
import { db, transaction } from "@/lib/db";
import { brandedEmailHtml, sendMail } from "@/lib/mailer";
import { secureCookieOptions } from "@/lib/security";

const CODE_MINUTES = 10;
const GUESSES_PER_CODE = 5;
const CODES_PER_HOUR = 5;
/** Wrong codes in 24 hours, across every login, before no code is accepted. */
const GUESSES_PER_DAY = 15;
/** A device nobody has used for this long must enter a code again. */
const IDLE_DAYS = 60;

// Browsers accept a __Host- cookie only over HTTPS and only for this exact site.
export const PROOF_COOKIE =
  process.env.NODE_ENV === "production"
    ? "__Host-amidaddy-admin"
    : "amidaddy-admin";

export type AdminDevice = {
  id: string;
  publicKey: JsonWebKey;
  proofSecret: string;
  apiKey: string;
};

export async function findAdminDevice(
  userId: string,
  sessionId: string,
): Promise<AdminDevice | null> {
  const { rows } = await db().query(
    `select id,public_key,proof_secret,api_key from public.admin_devices
     where user_id=$1 and session_id=$2 and revoked_at is null
       and last_seen_at > now() - make_interval(days => $3)`,
    [userId, sessionId, IDLE_DAYS],
  );
  const row = rows[0];
  return row
    ? {
        id: row.id,
        publicKey: row.public_key,
        proofSecret: row.proof_secret,
        apiKey: row.api_key,
      }
    : null;
}

export async function setProofCookie(
  device: Pick<AdminDevice, "id" | "proofSecret">,
) {
  // The cookie outlives the proof in it, so sign-out still knows this is an
  // admin device. The server only trusts the expiry sealed inside.
  (await cookies()).set(
    PROOF_COOKIE,
    issueTicket(device.proofSecret, "proof", device.id),
    secureCookieOptions({ maxAge: 400 * 24 * 60 * 60 }),
  );
}

async function wrongGuessesToday(
  client: { query: ReturnType<typeof db>["query"] },
  userId: string,
) {
  const { rows } = await client.query(
    "select coalesce(sum(wrong_attempts),0)::int total from public.admin_login_codes where user_id=$1 and created_at > now() - interval '24 hours'",
    [userId],
  );
  return Number(rows[0].total);
}

const lockUser = "select pg_advisory_xact_lock(hashtext($1))";
const BLOCKED =
  "Too many wrong codes. New admin sign-ins are blocked for up to 24 hours.";

/** Emails a code that works only for this login. Returns an error, or null. */
export async function sendAdminCode(login: {
  userId: string;
  sessionId: string;
  email: string;
}): Promise<string | null> {
  const id = randomUUID();
  const code = newLoginCode();
  const refused = await transaction(async (client) => {
    // One at a time per admin, so parallel requests cannot slip past a limit.
    await client.query(lockUser, [login.userId]);
    if ((await wrongGuessesToday(client, login.userId)) >= GUESSES_PER_DAY)
      return BLOCKED;
    const { rows } = await client.query(
      "select count(*)::int total from public.admin_login_codes where user_id=$1 and created_at > now() - interval '1 hour'",
      [login.userId],
    );
    if (Number(rows[0].total) >= CODES_PER_HOUR)
      return "Too many codes requested. Try again in an hour.";
    await client.query(
      "insert into public.admin_login_codes(id,user_id,session_id,code_hash,expires_at) values($1,$2,$3,$4,now()+make_interval(mins => $5))",
      [
        id,
        login.userId,
        login.sessionId,
        hashLoginCode(id, code),
        CODE_MINUTES,
      ],
    );
    return null;
  });
  if (refused) return refused;

  const { ok } = await sendMail({
    to: login.email,
    subject: "Your Amidaddy admin sign-in code",
    html: brandedEmailHtml(
      `<h1>Your sign-in code</h1><p style="font-size:32px;letter-spacing:.3em"><strong>${code}</strong></p><p>It works for ${CODE_MINUTES} minutes, only in the browser where you signed in. Never share it.</p><p>If you did not just sign in, someone knows your password. Change it now.</p>`,
    ),
    idempotencyKey: `admin-code-${id}`,
    template: "admin-login-code",
  });
  if (ok) return null;
  await db().query("delete from public.admin_login_codes where id=$1", [id]);
  return "The code email could not be sent. Try again in a minute.";
}

const ACTIVE_CODE =
  "select id,code_hash from public.admin_login_codes where user_id=$1 and session_id=$2 and used_at is null and expires_at > now() and wrong_attempts < $3 order by created_at desc limit 1";

export async function hasActiveAdminCode(userId: string, sessionId: string) {
  const { rowCount } = await db().query(ACTIVE_CODE, [
    userId,
    sessionId,
    GUESSES_PER_CODE,
  ]);
  return Boolean(rowCount);
}

/** Checks the code and, if right, ties this login to the browser's key.
 *  Returns an error, or null once the device is trusted. */
export async function verifyAdminCode(login: {
  userId: string;
  sessionId: string;
  email: string;
  code: string;
  publicKey: JsonWebKey;
}): Promise<string | null> {
  const requestHeaders = await headers();
  const ip = clientIp(requestHeaders);
  const label = deviceLabel(requestHeaders.get("user-agent") ?? "");
  const proofSecret = randomBytes(32).toString("base64url");

  const result = await transaction(async (client) => {
    await client.query(lockUser, [login.userId]);
    if ((await wrongGuessesToday(client, login.userId)) >= GUESSES_PER_DAY)
      return { error: BLOCKED };
    const { rows } = await client.query(ACTIVE_CODE, [
      login.userId,
      login.sessionId,
      GUESSES_PER_CODE,
    ]);
    const active = rows[0];
    if (!active)
      return { error: "That code no longer works. Ask for a new one." };
    if (!sameText(active.code_hash, hashLoginCode(active.id, login.code))) {
      await client.query(
        "update public.admin_login_codes set wrong_attempts=wrong_attempts+1 where id=$1",
        [active.id],
      );
      await appendAuditEvent(client, login.userId, "admin.code_wrong", {
        label,
        ip,
      });
      return { error: "That code is not right." };
    }
    await client.query(
      "update public.admin_login_codes set used_at=now() where id=$1",
      [active.id],
    );
    const device = await client.query(
      `insert into public.admin_devices(user_id,session_id,public_key,proof_secret,api_key,label,last_ip)
       values($1,$2,$3,$4,$5,$6,$7::inet)
       on conflict(session_id) do update set public_key=excluded.public_key,proof_secret=excluded.proof_secret,
         api_key=excluded.api_key,label=excluded.label,last_ip=excluded.last_ip,last_seen_at=now(),revoked_at=null
       where public.admin_devices.user_id=excluded.user_id
       returning id`,
      [
        login.userId,
        login.sessionId,
        JSON.stringify(login.publicKey),
        proofSecret,
        randomBytes(32).toString("base64url"),
        label,
        ip,
      ],
    );
    await appendAuditEvent(client, login.userId, "admin.device_added", {
      label,
      ip,
    });
    return { deviceId: String(device.rows[0].id) };
  });
  if (result.error !== undefined) return result.error;

  await setProofCookie({ id: result.deviceId, proofSecret });
  await sendMail({
    to: login.email,
    subject: "New admin sign-in to Amidaddy",
    html: brandedEmailHtml(
      `<h1>New admin sign-in</h1><p>${label}${ip ? `, address ${ip}` : ""}, ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}.</p><p>If this was not you, change your password now. That signs out every other device.</p>`,
    ),
    idempotencyKey: `admin-device-${randomUUID()}`,
    template: "admin-new-device",
  }).catch(() => {});
  return null;
}

export async function touchAdminDevice(id: string) {
  await db().query(
    "update public.admin_devices set last_seen_at=now(),last_ip=$2::inet where id=$1",
    [id, clientIp(await headers())],
  );
}

export async function listAdminDevices(userId: string, currentId: string) {
  const { rows } = await db().query(
    `select id,label,host(last_ip) ip,last_seen_at from public.admin_devices
     where user_id=$1 and revoked_at is null and last_seen_at > now() - make_interval(days => $2)
     order by last_seen_at desc`,
    [userId, IDLE_DAYS],
  );
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.label),
    ip: row.ip ? String(row.ip) : null,
    lastSeen: new Date(row.last_seen_at).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }),
    current: row.id === currentId,
  }));
}
export type AdminDeviceRow = Awaited<
  ReturnType<typeof listAdminDevices>
>[number];

export async function revokeAdminDevice(userId: string, id: string) {
  return transaction(async (client) => {
    const { rows } = await client.query(
      "update public.admin_devices set revoked_at=now() where id=$1 and user_id=$2 and revoked_at is null returning label",
      [id, userId],
    );
    if (rows[0])
      await appendAuditEvent(client, userId, "admin.device_removed", {
        label: rows[0].label,
      });
    return Boolean(rows[0]);
  });
}

export async function revokeAdminSession(sessionId: string) {
  await db().query(
    "update public.admin_devices set revoked_at=now() where session_id=$1 and revoked_at is null",
    [sessionId],
  );
}

export async function revokeOtherAdminSessions(
  userId: string,
  keepSessionId: string | null,
) {
  await db().query(
    "update public.admin_devices set revoked_at=now() where user_id=$1 and session_id is distinct from $2::uuid and revoked_at is null",
    [userId, keepSessionId],
  );
}

export async function pruneAdminAccess() {
  await db().query(
    "delete from public.admin_login_codes where created_at < now() - interval '2 days'",
  );
  await db().query(
    "delete from public.admin_devices where last_seen_at < now() - make_interval(days => $1) or revoked_at < now() - interval '30 days'",
    [IDLE_DAYS],
  );
}
