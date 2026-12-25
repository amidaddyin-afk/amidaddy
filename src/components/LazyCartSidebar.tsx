"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useCart } from "@/context/CartContext";
import { hasPageLoaded } from "@/lib/fragrance-film";

const CartSidebar = dynamic(() => import("@/components/CartSidebar"), {
  ssr: false,
});

/**
 * The bag drawer is closed on arrival, so its code waits until the page has
 * finished loading. It is fetched then rather than on the first tap, so the
 * drawer still opens at once; a tap before that fetches it straight away.
 */
export default function LazyCartSidebar() {
  const { isOpen } = useCart();
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    let timer = 0;
    const later = () => {
      timer = window.setTimeout(() => setIdle(true), 1200);
    };
    if (hasPageLoaded()) later();
    else window.addEventListener("load", later, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", later);
    };
  }, []);

  // `isOpen` only starts the load. Once the drawer is mounted it stays mounted,
  // or closing it early would skip its exit animation.
  const [wanted, setWanted] = useState(false);
  if (isOpen && !wanted) setWanted(true);

  return idle || wanted ? <CartSidebar /> : null;
}
