import Link from "next/link";

export default function ShopHero() {
  return (
    <section className="shop-hero">
      <div className="shop-hero-inner">
        <div className="shop-hero-copy">
          <p className="eyebrow">The Amidaddy Collection</p>
          <h1>
            Four scents.
            <span>Every side of you.</span>
          </h1>
          <p className="shop-hero-lede">
            Discover your signature in 20ml, 100ml and discovery sets.
          </p>
          <div className="shop-hero-actions">
            <a href="#100ml" className="shop-hero-cta">
              Explore fragrances
            </a>
            <Link
              href="/products/signature-combo-20ml"
              className="shop-hero-secondary"
            >
              Discover all four
            </Link>
          </div>
        </div>

        <figure className="shop-hero-media">
          {/* eslint-disable-next-line @next/next/no-img-element -- Two pre-encoded widths let the browser fetch one complete hero frame. */}
          <img
            src="/site/shop/hero-glass-1360.webp"
            srcSet="/site/shop/hero-glass-720.webp 720w, /site/shop/hero-glass-1360.webp 1360w"
            sizes="(min-width: 1564px) 1010px, (min-width: 900px) 68vw, calc(100vw - 3rem)"
            alt="Old Love, Billionaire, Heavenly and Cold War 100ml bottles behind ribbed glass"
            width={1360}
            height={759}
            fetchPriority="high"
            decoding="async"
            className="shop-hero-img"
          />
        </figure>
      </div>
    </section>
  );
}
