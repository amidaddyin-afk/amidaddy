import {
  createHash,
  createHmac,
  createPublicKey,
  randomInt,
  timingSafeEqual,
  verify,
  type JsonWebKey,
} from "node:crypto";

/** How long one proof of the device key lasts. A copied cookie dies with it.
 *  Keep in step with is_admin_device() in the migrations. */
export const PROOF_MINUTES = 15;
const NONCE_SECONDS = 60;

export const newLoginCode = () => String(randomInt(1_000_000)).padStart(6, "0");
export const hashLoginCode = (id: string, code: string) =>
  createHash("sha256").update(`${id}:${code}`).digest("hex");

export function sameText(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

type Purpose = "proof" | "nonce";
const seal = (
  secret: string,
  purpose: Purpose,
  deviceId: string,
  expires: number,
) =>
  createHmac("sha256", secret)
    .update(`${purpose}.${deviceId}.${expires}`)
    .digest("base64url");

/** "expiry.signature": a proof cookie, or a one-minute question for the device. */
export function issueTicket(
  secret: string,
  purpose: Purpose,
  deviceId: string,
  now = Date.now(),
) {
  const expires =
    now + (purpose === "proof" ? PROOF_MINUTES * 60 : NONCE_SECONDS) * 1000;
  return `${expires}.${seal(secret, purpose, deviceId, expires)}`;
}

export function ticketIsValid(
  ticket: string | undefined,
  secret: string,
  purpose: Purpose,
  deviceId: string,
  now = Date.now(),
) {
  const [expiresText, signature] = ticket?.split(".") ?? [];
  const expires = Number(expiresText);
  if (!signature || !Number.isSafeInteger(expires) || expires <= now)
    return false;
  return sameText(signature, seal(secret, purpose, deviceId, expires));
}

/** Did the holder of this device's private key sign the text? */
export function deviceSigned(
  publicKey: JsonWebKey,
  text: string,
  signature: string,
) {
  try {
    return verify(
      "sha256",
      Buffer.from(text),
      {
        key: createPublicKey({ key: publicKey, format: "jwk" }),
        dsaEncoding: "ieee-p1363",
      },
      Buffer.from(signature, "base64url"),
    );
  } catch {
    return false;
  }
}

/** The Supabase login a token belongs to. Only for tokens Supabase has already
 *  verified: this reads the token without checking its signature. */
export function sessionIdFromToken(token: string | undefined) {
  try {
    const claims = JSON.parse(
      Buffer.from(token?.split(".")[1] ?? "", "base64url").toString(),
    ) as { session_id?: unknown };
    return typeof claims.session_id === "string" &&
      /^[0-9a-f-]{36}$/i.test(claims.session_id)
      ? claims.session_id
      : null;
  } catch {
    return null;
  }
}

/** "Chrome on Windows", for the device list and the sign-in alert. */
export function deviceLabel(userAgent: string) {
  const browser =
    (
      [
        [/Edg/, "Edge"],
        [/SamsungBrowser/, "Samsung Internet"],
        [/OPR/, "Opera"],
        [/Firefox|FxiOS/, "Firefox"],
        [/Chrome|CriOS/, "Chrome"],
        [/Safari/, "Safari"],
      ] as const
    ).find(([pattern]) => pattern.test(userAgent))?.[1] ?? "Browser";
  const system =
    (
      [
        [/iPhone/, "iPhone"],
        [/iPad/, "iPad"],
        [/Android/, "Android"],
        [/Windows/, "Windows"],
        [/Mac OS X|Macintosh/, "Mac"],
        [/Linux/, "Linux"],
      ] as const
    ).find(([pattern]) => pattern.test(userAgent))?.[1] ?? "unknown device";
  return `${browser} on ${system}`;
}
