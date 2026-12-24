import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  authLinkErrorFromParams,
  authLinkErrorMessage,
  parseEmailLinkType,
  strayAuthLinkTarget,
} from "../src/lib/auth-links.ts";
import { emailLinkDestination } from "../src/lib/safe-redirect.ts";

const params = (query: string) => new URLSearchParams(query);

test("only Supabase's email link types are accepted", () => {
  for (const type of [
    "signup",
    "email",
    "recovery",
    "invite",
    "magiclink",
    "email_change",
  ])
    assert.equal(parseEmailLinkType(type), type);
  for (const bad of ["", "sms", "RECOVERY", null, undefined, 1])
    assert.equal(parseEmailLinkType(bad), null);
});

test("a reset link always lands on the new-password form", () => {
  assert.equal(emailLinkDestination("recovery", null), "/reset-password");
  assert.equal(emailLinkDestination("recovery", "/account"), "/reset-password");
});

test("other links honour a same-site next and refuse open redirects", () => {
  assert.equal(emailLinkDestination("signup", null), "/account");
  assert.equal(
    emailLinkDestination("magiclink", "/account/orders/AM-1"),
    "/account/orders/AM-1",
  );
  assert.equal(emailLinkDestination("email", "//evil.com"), "/account");
  assert.equal(emailLinkDestination("email", "https://evil.com"), "/account");
});

test("Supabase error redirects are classified", () => {
  assert.equal(
    authLinkErrorFromParams(
      params("error=access_denied&error_code=otp_expired&error_description=x"),
    ),
    "expired",
  );
  assert.equal(
    authLinkErrorFromParams(params("error_code=flow_state_expired")),
    "expired",
  );
  assert.equal(authLinkErrorFromParams(params("error=server_error")), "link");
  assert.equal(authLinkErrorFromParams(params("code=abc")), null);
});

test("the login page explains each failure and ignores unknown codes", () => {
  for (const code of ["expired", "link", "callback"])
    assert.ok(authLinkErrorMessage(code));
  assert.equal(authLinkErrorMessage("nope"), null);
  assert.equal(authLinkErrorMessage(null), null);
  assert.equal(authLinkErrorMessage("toString"), null);
});

test("auth links that fell back to the homepage are routed to a handler", () => {
  assert.equal(
    strayAuthLinkTarget("/", params("code=abc")),
    "/auth/callback?code=abc",
  );
  assert.equal(
    strayAuthLinkTarget("/", params("token_hash=h&type=signup")),
    "/auth/confirm?token_hash=h&type=signup",
  );
  assert.equal(
    strayAuthLinkTarget(
      "/",
      params("error=access_denied&error_code=otp_expired"),
    ),
    "/auth/callback?error=access_denied&error_code=otp_expired",
  );
  // Ordinary traffic is left alone.
  assert.equal(strayAuthLinkTarget("/", params("utm_source=x")), null);
  assert.equal(strayAuthLinkTarget("/shop", params("code=abc")), null);
});

test("both auth link routes exist and the proxy wires up stray links", () => {
  const confirm = readFileSync("src/app/auth/confirm/route.ts", "utf8");
  assert.match(confirm, /verifyOtp\(/);
  assert.match(confirm, /token_hash/);
  const callback = readFileSync("src/app/auth/callback/route.ts", "utf8");
  assert.match(callback, /exchangeCodeForSession\(/);
  assert.match(readFileSync("src/proxy.ts", "utf8"), /strayAuthLinkTarget\(/);
  assert.match(
    readFileSync("src/features/auth/auth-form.tsx", "utf8"),
    /authLinkErrorMessage\(/,
  );
});
