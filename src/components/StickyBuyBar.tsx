"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ShoppingBag } from "lucide-react";
import { formatInr } from "@/lib/money";
import { useCart } from "@/context/CartContext";

/**
 * Floating purchase bar.
 *
 * The product page is long - hero, then four story tiles, then description,
 * notes, application and FAQ. Once the main buy panel scrolls away the visitor
 * has to hunt back up for it. This keeps price and the add action within reach
 * for the whole scroll.
 *
 * Shown only while no real Add to bag button is on screen: after the hero's has
 * scrolled away and until the buy panel's arrives, then again below that. It
 * never competes with a real one. Fixed positioning means it cannot shift
 * the page layout.
 */
export default function StickyBuyBar({
  name,
  size,
  pricePaise,
  disabled,
  onAdd,
  added,
  heroRef,
  anchorRef,
}: {
  name: string;
  size: string;
  pricePaise?: number;
  disabled: boolean;
  onAdd: () => void;
  added: boolean;
  /** The hero's button; the bar first appears once this has scrolled away. */
  heroRef: React.RefObject<HTMLElement | null>;
  /** The buy panel's button; the bar steps aside while this is on screen. */
  anchorRef: React.RefObject<HTMLElement | null>;
}) {
  const [shown, setShown] = useState(false);
  const { totalQty } = useCart();
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hero = heroRef.current;
    const anchor = anchorRef.current;
    if (!hero || !anchor) return;
    let pastHero = false;
    let anchorVisible = false;
    const update = () => setShown(pastHero && !anchorVisible);
    // The root is stretched far below the screen, so the hero's button counts
    // as intersecting until it is above the top. Watching it cross the screen
    // instead would miss a jump that skips straight past it.
    const heroObserver = new IntersectionObserver(
      ([entry]) => {
        pastHero = !entry.isIntersecting;
        update();
      },
      { rootMargin: "0px 0px 100000px 0px" },
    );
    const anchorObserver = new IntersectionObserver(([entry]) => {
      anchorVisible = entry.isIntersecting;
      update();
    });
    heroObserver.observe(hero);
    anchorObserver.observe(anchor);
    return () => {
      heroObserver.disconnect();
      anchorObserver.disconnect();
    };
  }, [heroRef, anchorRef]);

  if (pricePaise === undefined) return null;

  return (
    <div
      ref={barRef}
      className={`sticky-buy ${shown ? "is-shown" : ""}`}
      // Hidden from assistive tech while off-screen: the real controls are
      // still in the document and this would otherwise duplicate them.
      aria-hidden={!shown}
    >
      <div className="sticky-buy-meta">
        <strong>{name}</strong>
        <span>
          {size} · {formatInr(pricePaise)}
        </span>
      </div>
      <div className="sticky-buy-actions">
        <button
          type="button"
          onClick={onAdd}
          disabled={disabled}
          tabIndex={shown ? 0 : -1}
          className="lux-button sticky-buy-add"
        >
          {added ? <Check size={16} /> : <ShoppingBag size={16} />}
          {added ? "Added" : "Add to bag"}
        </button>
        {totalQty > 0 && (
          <Link
            href="/checkout"
            tabIndex={shown ? 0 : -1}
            className="sticky-buy-checkout"
          >
            Checkout ({totalQty})
          </Link>
        )}
      </div>
    </div>
  );
}
