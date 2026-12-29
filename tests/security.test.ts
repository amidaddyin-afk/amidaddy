import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { escapeHtml } from "../src/lib/html.ts";
import { publicErrorMessage } from "../src/lib/public-error.ts";

test("customer text is escaped before it goes into hand-built HTML", () => {
  assert.equal(
    escapeHtml(`<a href="https://evil.example">Verify</a> & 'x'`),
    "&lt;a href=&quot;https://evil.example&quot;&gt;Verify&lt;/a&gt; &amp; &#039;x&#039;",
  );
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(400061), "400061");
});

test("the order email escapes every customer-supplied field", () => {
  const orders = readFileSync("src/lib/orders.ts", "utf8");
  const email = orders.slice(
    orders.indexOf("export async function sendOrderEmail"),
    orders.indexOf("function emailSubject"),
  );
  for (const field of [
    "customerName",
    "address",
    "city",
    "state",
    "postalCode",
    "country",
    "trackingUrl",
  ])
    assert.doesNotMatch(
      email,
      new RegExp(`\\$\\{order\\.${field}\\b(?!\\s*\\?)`),
      `order.${field} is interpolated without escapeHtml`,
    );
  assert.doesNotMatch(email, /\$\{line\.(name|size)\}/);
});

test("shoppers see our own messages but never database errors", () => {
  assert.equal(
    publicErrorMessage(new Error("This coupon is not valid."), "fallback"),
    "This coupon is not valid.",
  );
  const dbError = Object.assign(
    new Error('duplicate key value violates unique constraint "orders_pkey"'),
    { code: "23505" },
  );
  assert.equal(publicErrorMessage(dbError, "fallback"), "fallback");
  assert.equal(publicErrorMessage(new TypeError("x is undefined"), "fb"), "fb");
  assert.equal(publicErrorMessage("boom", "fallback"), "fallback");
  assert.equal(publicErrorMessage(new Error(""), "fallback"), "fallback");
});

test("every table created by a migration has row level security", () => {
  const sql = readdirSync("prisma/migrations", { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) =>
      readFileSync(`prisma/migrations/${entry.name}/migration.sql`, "utf8"),
    )
    .join("\n");
  const created = new Set(
    [
      ...sql.matchAll(/create table (?:if not exists )?public\.([a-z_]+)/gi),
    ].map((match) => match[1]),
  );
  const secured = new Set(
    [
      ...sql.matchAll(
        /alter table (?:if exists )?public\.([a-z_]+)\s+enable row level security/gi,
      ),
    ].map((match) => match[1]),
  );
  const open = [...created].filter((table) => !secured.has(table));
  assert.deepEqual(
    open,
    [],
    `tables readable through Supabase's public API: ${open.join(", ")}`,
  );
  assert.ok(created.size >= 25);
});

test("nothing in the browser looks for the login cookie", () => {
  // It is httpOnly, so a browser check always answers "signed out".
  const files = readdirSync("src", { recursive: true, encoding: "utf8" })
    .map((name) => `src/${name.replaceAll("\\", "/")}`)
    .filter((name) => /\.tsx?$/.test(name) && !name.includes("/generated/"));
  for (const file of files)
    assert.doesNotMatch(
      readFileSync(file, "utf8"),
      /createBrowserClient/,
      file,
    );
});
