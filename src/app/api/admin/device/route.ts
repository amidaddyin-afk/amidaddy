import { NextResponse } from "next/server";
import { z } from "zod";
import { setProofCookie, touchAdminDevice } from "@/lib/admin-access";
import { deviceSigned, issueTicket, ticketIsValid } from "@/lib/admin-device";
import { getAdminAccess } from "@/lib/auth";

const noStore = { headers: { "Cache-Control": "private, no-store" } };
const refused = () =>
  NextResponse.json(
    { error: "Unknown device" },
    { status: 403, headers: noStore.headers },
  );

/** Step 1: a one-minute question only this device can answer. */
export async function GET() {
  const access = await getAdminAccess();
  if (access.status === "denied" || access.status === "needs-code")
    return refused();
  const { device } = access;
  return NextResponse.json(
    { nonce: issueTicket(device.proofSecret, "nonce", device.id) },
    noStore,
  );
}

/** Step 2: the question signed with the device key renews its access. */
export async function POST(request: Request) {
  const access = await getAdminAccess();
  if (access.status === "denied" || access.status === "needs-code")
    return refused();
  const { device } = access;
  const answer = z
    .object({ nonce: z.string().max(200), signature: z.string().max(200) })
    .safeParse(await request.json().catch(() => null));
  if (
    !answer.success ||
    !ticketIsValid(answer.data.nonce, device.proofSecret, "nonce", device.id) ||
    !deviceSigned(device.publicKey, answer.data.nonce, answer.data.signature)
  )
    return refused();
  await touchAdminDevice(device.id);
  await setProofCookie(device);
  return NextResponse.json({ ok: true }, noStore);
}
