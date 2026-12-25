import { ViewTransition } from "react";
import ShopHero from "@/components/shop/ShopHero";

/** shop <-> product slide. Forward carries the user deeper (into a product),
 *  back returns them here; anything untyped (a browser back button, a link
 *  from elsewhere) just crossfades via the default. */
const navTransition = {
  enter: {
    "nav-forward": "nav-forward",
    "nav-back": "nav-back",
    default: "none",
  },
  exit: {
    "nav-forward": "nav-forward",
    "nav-back": "nav-back",
    default: "none",
  },
} as const;

/** Everything on /shop that needs no data: it is on screen at once, and stays
 *  put while the product list loads underneath. */
export default function ShopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ViewTransition
      enter={navTransition.enter}
      exit={navTransition.exit}
      default="none"
    >
      <main data-surface="commerce" className="shop-page cinematic">
        <ShopHero />
        <section className="mx-auto max-w-[1500px] px-5 pb-28 sm:px-8">
          {children}
        </section>
      </main>
    </ViewTransition>
  );
}
