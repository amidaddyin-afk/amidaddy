"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  /** Slid out of sight while reading down; back on the first scroll up. */
  const [tucked, setTucked] = useState(false);
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const { openCart, totalQty } = useCart();
  useEffect(() => {
    // Only flip on the boundary crossing. Calling the setter on every scroll
    // event re-renders the whole navbar each frame - React bails on the
    // identical value, but only after invoking the component, which is work
    // the compositor does not get back.
    let last = window.scrollY;
    const handler = () => {
      const y = window.scrollY;
      setScrolled((current) => {
        const next = y > 36;
        return next === current ? current : next;
      });
      // Ignore the few pixels of jitter a thumb makes while resting.
      if (Math.abs(y - last) < 8 && y > 120) return;
      const down = y > last && y > 120;
      last = y;
      setTucked((current) => (current === down ? current : down));
    };
    handler();
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);
  useEffect(() => {
    if (!open && !searchOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOverlay = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setSearchOpen(false);
      }
    };
    document.body.style.overflow = "hidden";
    // Mirrors what the cart sets, so anything floating over the page (the
    // fragrance switcher) can hide itself while an overlay is up.
    document.body.dataset.overlay = open ? "menu" : "search";
    window.addEventListener("keydown", closeOverlay);
    return () => {
      document.body.style.overflow = previousOverflow;
      delete document.body.dataset.overlay;
      window.removeEventListener("keydown", closeOverlay);
    };
  }, [open, searchOpen]);
  return (
    <>
      <header
        className={`site-header ${scrolled ? "scrolled" : ""} ${tucked ? "is-tucked" : ""}`}
      >
        <div className="nav-inner">
          <button
            className="mobile-only"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-expanded={open}
          >
            <Menu />
          </button>
          <nav className="desktop-nav">
            <Link href="/shop">Fragrances</Link>
            <Link href="/#discovery-set">Discovery sets</Link>
            <Link href="/our-approach">Our approach</Link>
            <Link href="/scent-school">Scent School</Link>
          </nav>
          <Link
            href="/"
            className="wordmark"
            aria-label="Amidaddy Perfumes home"
          >
            <span className="wordmark-mark" aria-hidden="true" />
            <span className="wordmark-title" aria-hidden="true">
              am<span className="brand-i">i</span>daddy
              <span className="brand-tm">™</span>
            </span>
          </Link>
          <div className="nav-actions">
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              aria-expanded={searchOpen}
            >
              <Search />
            </button>
            <Link href="/account" aria-label="Account">
              <UserRound />
            </Link>
            <button
              onClick={openCart}
              aria-label={`Bag with ${totalQty} items`}
              className="bag-button"
            >
              <ShoppingBag />
              {totalQty > 0 && <span>{totalQty}</span>}
            </button>
          </div>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div
            key="menu-scrim"
            className="mobile-menu-scrim"
            aria-hidden="true"
            onClick={() => setOpen(false)}
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.25 }}
          />
        )}
        {open && (
          <motion.div
            key="menu"
            className="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            initial={reduceMotion ? false : { opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: reduceMotion ? 0 : 0.3 }}
          >
            <button
              autoFocus
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
            >
              <X />
            </button>
            <nav>
              {[
                ["Fragrances", "/shop"],
                ["Discovery sets", "/#discovery-set"],
                ["Our approach", "/our-approach"],
                ["Scent School", "/scent-school"],
                ["My account", "/account"],
              ].map(([label, href]) => (
                <Link key={href} href={href} onClick={() => setOpen(false)}>
                  {label}
                </Link>
              ))}
            </nav>
            <p>Presence, before words.</p>
          </motion.div>
        )}
        {searchOpen && (
          <motion.div
            key="search"
            className="search-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Search fragrances"
            initial={reduceMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.35 }}
          >
            <button
              onClick={() => setSearchOpen(false)}
              aria-label="Close search"
            >
              <X />
            </button>
            <form action="/shop">
              <label htmlFor="site-search">Search the collection</label>
              <div>
                <input
                  autoFocus
                  id="site-search"
                  name="search"
                  placeholder="Try amber, fresh, date night…"
                />
                <button aria-label="Submit search">
                  <Search />
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
