"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { fetchSignedIn } from "@/lib/signed-in";
import { useNearView } from "@/lib/use-near-view";

type AuthState = "signed-out" | "signed-in";

/**
 * Account links for the footer.
 *
 * Deliberately client-side. The footer renders from the root layout, so reading
 * the session on the server would call cookies() on every route and turn the
 * statically prerendered pages (/login, /policies/*, /scent-school, ...) into
 * per-request renders. Asking from the browser keeps those pages static.
 *
 * Until the answer arrives - and for visitors without JavaScript - the
 * signed-out links are shown, which is the correct default for most traffic.
 * It asks only once the footer is about a screen away, and again on each new
 * page: the footer stays mounted while someone signs in or out.
 */
export default function FooterAccountLinks() {
  const [state, setState] = useState<AuthState>("signed-out");
  const linkRef = useRef<HTMLAnchorElement>(null);
  const near = useNearView(linkRef);
  const pathname = usePathname();

  useEffect(() => {
    if (!near) return;
    let active = true;
    void fetchSignedIn().then((signedIn) => {
      if (active) setState(signedIn ? "signed-in" : "signed-out");
    });
    return () => {
      active = false;
    };
  }, [near, pathname]);

  if (state === "signed-in") {
    return (
      <>
        <Link href="/account">My account</Link>
        <Link href="/account/orders">Order history</Link>
      </>
    );
  }

  return (
    <>
      <Link ref={linkRef} href="/login">
        Sign in
      </Link>
      <Link href="/signup">Create account</Link>
    </>
  );
}
