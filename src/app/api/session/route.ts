import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Whether this visitor is signed in, and nothing else about them. The login
 *  cookie is hidden from browser scripts, so cached pages have to ask here. */
export async function GET() {
  const signedIn = await createClient()
    .then((supabase) => supabase.auth.getUser())
    .then(({ data }) => Boolean(data.user))
    .catch(() => false);
  return NextResponse.json(
    { signedIn },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
