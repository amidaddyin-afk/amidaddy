import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  deviceLabel,
  deviceSigned,
  hashLoginCode,
  issueTicket,
  newLoginCode,
  PROOF_MINUTES,
  sessionIdFromToken,
  ticketIsValid,
} from "../src/lib/admin-device.ts";
import { clientIp, ipNetwork } from "../src/lib/client-ip.ts";

test("sign-in codes are six digits and stored only as a hash", () => {
  for (let i = 0; i < 200; i++) assert.match(newLoginCode(), /^\d{6}$/);
  assert.notEqual(hashLoginCode("a", "123456"), hashLoginCode("b", "123456"));
  assert.doesNotMatch(hashLoginCode("a", "123456"), /123456/);
});

test("a proof works only for its device, its purpose and its time", () => {
  const now = Date.now();
  const proof = issueTicket("secret", "proof", "phone", now);
  assert.ok(ticketIsValid(proof, "secret", "proof", "phone", now));
  assert.ok(!ticketIsValid(proof, "secret", "proof", "laptop", now));
  assert.ok(!ticketIsValid(proof, "secret", "nonce", "phone", now));
  assert.ok(!ticketIsValid(proof, "other", "proof", "phone", now));
  const later = now + PROOF_MINUTES * 60_000;
  assert.ok(!ticketIsValid(proof, "secret", "proof", "phone", later));
  const stretched = `${later * 2}.${proof.split(".")[1]}`;
  assert.ok(!ticketIsValid(stretched, "secret", "proof", "phone", now));
  for (const bad of [undefined, "", ".", "x.y", "1e99.y"])
    assert.ok(!ticketIsValid(bad, "secret", "proof", "phone", now));
});

test("only the browser that holds the key can answer the server", () => {
  const mine = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const thief = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const publicKey = mine.publicKey.export({ format: "jwk" });
  const answer = (key: typeof mine.privateKey, text: string) =>
    sign("sha256", Buffer.from(text), {
      key,
      dsaEncoding: "ieee-p1363",
    }).toString("base64url");
  assert.ok(deviceSigned(publicKey, "q1", answer(mine.privateKey, "q1")));
  assert.ok(!deviceSigned(publicKey, "q2", answer(mine.privateKey, "q1")));
  assert.ok(!deviceSigned(publicKey, "q1", answer(thief.privateKey, "q1")));
  assert.ok(!deviceSigned(publicKey, "q1", ""));
  assert.ok(!deviceSigned({ kty: "EC" }, "q1", "x"));
});

test("the login id is read from a token and nothing else", () => {
  const token = (claims: object) =>
    `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
  const id = "22222222-2222-4222-8222-222222222222";
  assert.equal(sessionIdFromToken(token({ session_id: id })), id);
  assert.equal(sessionIdFromToken(token({ session_id: "x" })), null);
  assert.equal(sessionIdFromToken(token({})), null);
  assert.equal(sessionIdFromToken("junk"), null);
  assert.equal(sessionIdFromToken(undefined), null);
});

test("limits count the real visitor behind Cloudflare, and cannot be fooled", () => {
  const from = (values: Record<string, string>) =>
    clientIp({ get: (name) => values[name] ?? null });
  const visitor = "49.36.10.20";
  assert.equal(
    from({ "x-forwarded-for": "172.70.1.1", "cf-connecting-ip": visitor }),
    visitor,
  );
  assert.equal(
    from({ "x-forwarded-for": "2606:4700::1", "cf-connecting-ip": visitor }),
    visitor,
  );
  // Calling Vercel directly with a made-up Cloudflare header.
  assert.equal(
    from({ "x-forwarded-for": "8.8.8.8", "cf-connecting-ip": visitor }),
    "8.8.8.8",
  );
  assert.equal(from({ "x-forwarded-for": "172.70.1.1" }), "172.70.1.1");
  assert.equal(from({ "cf-connecting-ip": visitor }), null);
  assert.equal(from({}), null);
});

test("one IPv6 connection counts as one visitor", () => {
  assert.equal(ipNetwork("2401:4900:1c5a:1::1"), "2401:4900:1c5a:1::/64");
  assert.equal(
    ipNetwork("2401:4900:1C5A:0001:aaaa:bbbb:cccc:dddd"),
    ipNetwork("2401:4900:1c5a:1::1"),
  );
  assert.notEqual(
    ipNetwork("2401:4900:1c5a:2::1"),
    ipNetwork("2401:4900:1c5a:1::1"),
  );
  assert.equal(ipNetwork("49.36.10.20"), "49.36.10.20");
  assert.equal(ipNetwork("::ffff:49.36.10.20"), "::ffff:49.36.10.20");
});

test("devices get a readable name", () => {
  assert.equal(
    deviceLabel(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
    ),
    "Chrome on Windows",
  );
  assert.equal(
    deviceLabel(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    ),
    "Safari on iPhone",
  );
  assert.equal(deviceLabel("<b>"), "Browser on unknown device");
});

test("every admin page, API and action checks the device", () => {
  const files = (folder: string) =>
    readdirSync(folder, { recursive: true, encoding: "utf8" }).map(
      (name) => `${folder}/${name}`,
    );
  for (const page of files("src/app/admin").filter((f) =>
    f.endsWith("page.tsx"),
  ))
    assert.match(readFileSync(page, "utf8"), /await requireAdminPage\(/, page);
  for (const route of files("src/app/api/admin").filter((f) =>
    f.endsWith("route.ts"),
  ))
    assert.match(
      readFileSync(route, "utf8"),
      /isAdmin\(|getAdminAccess\(/,
      route,
    );
  // The one place that decides, so no gate can fall back to the role alone.
  const auth = readFileSync("src/lib/auth.ts", "utf8");
  assert.equal(auth.match(/"ADMIN"/g)?.length, 1);
});
