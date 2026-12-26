import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Truck, ShieldCheck } from "lucide-react";
import Photo from "@/components/Photo";
import ProductCard from "@/components/ProductCard";
import HeroVideoSlideshow from "@/components/HeroVideoSlideshow";
import Certifications from "@/components/Certifications";
import ScentChapters from "@/components/scroll-film/ScentChapters";
import ScentFinder from "@/components/ScentFinder";
import SizeShowcase from "@/components/SizeShowcase";
import TrackedLink from "@/components/TrackedLink";
import ViewItemList from "@/components/ViewItemList";
import { getCatalogProductBySlug, listCatalogProducts } from "@/lib/catalog";
import { formatInr } from "@/lib/money";
import {
  COMBO_LIST_PAISE,
  DEFAULT_FREE_SHIPPING_PAISE,
  DEFAULT_SHIPPING_FEE_PAISE,
} from "@/lib/commerce";

export const metadata: Metadata = {
  // Says what is sold: this is the headline of the Google result.
  title: { absolute: "Amidaddy Perfumes · Unisex Eau de Parfum in India" },
  description:
    "Unisex perfumes for men and women: fresh, floral, amber and woody Eau de Parfum. Try all four in 20ml, then buy the 100ml of the one you love.",
  alternates: { canonical: "/" },
};

/**
 * Serve a cached render rather than querying Supabase per visitor — the
 * catalogue is six products that change rarely, so a burst of traffic should
 * not become a burst of identical queries. Admin edits do not wait for this
 * window: every catalogue mutation calls revalidateStorefront()
 * (src/lib/revalidate-storefront.ts), which clears this page immediately.
 * Cart and checkout still read live data, so nothing can be bought at a stale
 * price regardless.
 */
export const revalidate = 300;

/** Mood line per fragrance. Also decides which ones have a homepage film. */
const MOOD: Record<string, string> = {
  billionaire: "Quiet confidence.",
  coldwar: "Keep your cool.",
  "old-love": "Stay a little closer.",
  heavenly: "Leave a softer impression.",
};

export default async function Home() {
  const { products } = await listCatalogProducts({
    page: 1,
    pageSize: 24,
    sort: "newest",
    inStock: "true",
  });
  const signatures = products.filter((p) => p.collection === "unisex");
  const combo = products.find((p) => p.slug === "signature-combo-20ml");
  const comboVariant = combo?.variants.find((v) => v.name === "20ml");
  // Headline prices for the value strip, read off the live catalogue rather
  // than hardcoded, so an admin price change moves them too.
  // Fetched by slug like its own product page, so the card shows exactly when
  // that page exists (the list query can miss it on an older catalogue).
  const collection = await getCatalogProductBySlug("signature-combo-100ml");
  const collectionVariant = collection?.variants[0];
  const pocket20Paise =
    signatures
      .flatMap((product) => product.variants)
      .find((variant) => variant.name === "20ml")?.pricePaise ?? 19_700;
  const siteUrl =
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "https://amidaddy.in";
  const shippingFee = Math.round(DEFAULT_SHIPPING_FEE_PAISE / 100);
  const freeShippingThreshold = Math.round(DEFAULT_FREE_SHIPPING_PAISE / 100);

  // One source for the visible FAQ and the FAQPage structured data below, so a
  // crawler and a customer never see different answers.
  const faqs: Array<[string, string]> = [
    [
      "Are these original fragrances?",
      "Amidaddy™ creates its own scent identities. Explore each composition's notes to find the one that feels right for you.",
    ],
    ["Are they unisex?", "Yes. Choose by the notes and mood you enjoy."],
    [
      "Is 20ml the same fragrance as 100ml?",
      "Yes. Both sizes carry the same composition; choose the format that fits your routine.",
    ],
    [
      "How long will it last?",
      "Wear varies with skin, weather and application. Check the individual fragrance page for its verified wear information.",
    ],
    [
      "What comes in the discovery combo?",
      "Four 20ml fragrances — Billionaire, Cold War, Heavenly and Old Love. It is a paid four-bottle set, not free samples.",
    ],
    [
      "What does delivery cost?",
      `Delivery is ₹${shippingFee}, with complimentary delivery on orders of ₹${freeShippingThreshold} or more. See our shipping policy for details.`,
    ],
    [
      "Can I return it?",
      "Read our returns policy for eligibility, time limits and how to request help.",
    ],
  ];
  return (
    <main data-surface="story" className="storefront-home house-home">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            {
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "Amidaddy Perfumes",
              url: siteUrl,
              logo: `${siteUrl}/site/brand/amidaddy-ad-signature-mark.png`,
              email: "support@amidaddy.in",
            },
            // Tells Google which site name to print above the result.
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "Amidaddy Perfumes",
              alternateName: "Amidaddy",
              url: siteUrl,
            },
            {
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: faqs.map(([question, answer]) => ({
                "@type": "Question",
                name: question,
                acceptedAnswer: { "@type": "Answer", text: answer },
              })),
            },
          ]).replace(/</g, "\\u003c"),
        }}
      />

      <ViewItemList
        listId="home_signatures"
        products={signatures}
        size="100ml"
      />

      {/* Hero: copy panel left, the fragrance films playing on the right. The
          still stays underneath as the poster and as the fallback for
          reduced-motion, blocked autoplay and metered connections, so the
          panel is never blank. */}
      <section className="house-hero">
        <div className="house-hero-copy">
          <p className="eyebrow">Eau de Parfum. Every side of you.</p>
          <h1>
            Leave an
            <br />
            <span>impression.</span>
          </h1>
          <p>Four unisex perfumes. Find the one that feels like you.</p>
          <div className="house-hero-actions">
            <a className="house-hero-cta" href="#shop-100ml">
              Shop fragrances <ArrowUpRight size={18} />
            </a>
            <Link
              className="house-hero-link"
              href="/products/signature-combo-20ml"
            >
              Explore the discovery set
            </Link>
          </div>
        </div>
        <div className="house-hero-image">
          <Photo
            src="/site/home/hero-poster.webp"
            alt="The Amidaddy collection, photographed for the launch"
            fill
            priority
            sizes="(max-width: 767px) 100vw, 60vw"
            className="object-cover"
          />
        </div>
        <HeroVideoSlideshow />
        <div className="house-hero-mobile-action">
          <a className="house-hero-cta" href="#shop-100ml">
            Shop fragrances <ArrowUpRight size={16} />
          </a>
        </div>
      </section>

      {/* Three ways in, directly under the hero, ordered as a price ladder:
          one travel bottle, the discovery set in the middle as the obvious
          pick, then the full collection. Prices and struck MRPs come from the
          live catalogue, so an admin price change moves these too. */}
      <section className="house-entry" aria-label="Shop by format">
        {[
          {
            key: "travel",
            href: "/shop#20ml",
            name: "Pocket signature",
            meta: "Any scent · 20ml",
            photo: "/fragrances/old-love/20ml/glass-portrait.webp",
            alt: "A 20ml Amidaddy Eau de Parfum",
            pricePaise: pocket20Paise,
            mrpPaise: 0,
          },
          comboVariant && {
            key: "discovery",
            href: "/products/signature-combo-20ml",
            name: "Meet all four",
            meta: "Discovery set · 4 × 20ml",
            photo: "/combos/discovery-4x20ml/glass-portrait.webp",
            alt: "The four-fragrance Amidaddy discovery set",
            pricePaise: comboVariant.pricePaise,
            mrpPaise: comboVariant.mrpPaise,
            badge: "Most loved",
          },
          collectionVariant && {
            key: "collection",
            href: "/products/signature-combo-100ml",
            name: "Own the collection",
            meta: "All four · 4 × 100ml",
            photo: "/site/shop/hero-glass-1360.webp",
            alt: "All four Amidaddy fragrances in 100ml",
            pricePaise: collectionVariant.pricePaise,
            // Struck against four single bottles, the same basis as the offer
            // popup, so both say the same "% off" for the same four bottles.
            mrpPaise: COMBO_LIST_PAISE * 4,
          },
        ].map(
          (card) =>
            card && (
              <Link
                key={card.key}
                className="house-entry-card"
                href={card.href}
                data-featured={card.badge ? true : undefined}
              >
                <span className="house-entry-shot">
                  <Photo
                    src={card.photo}
                    alt={card.alt}
                    fill
                    sizes="(max-width: 767px) 60vw, 22vw"
                    className="object-cover"
                  />
                </span>
                <span className="house-entry-body">
                  {card.badge && (
                    <span className="house-entry-badge">{card.badge}</span>
                  )}
                  <span className="house-entry-name">{card.name}</span>
                  <span className="house-entry-meta">{card.meta}</span>
                  <span className="house-entry-price">
                    {formatInr(card.pricePaise)}
                    {card.mrpPaise > card.pricePaise && (
                      <>
                        <s>{formatInr(card.mrpPaise)}</s>
                        <b>
                          Save{" "}
                          {Math.round(
                            (1 - card.pricePaise / card.mrpPaise) * 100,
                          )}
                          %
                        </b>
                      </>
                    )}
                  </span>
                </span>
              </Link>
            ),
        )}
      </section>

      {/* One compact reassurance row near the opening. The full certification
          band moves below the products, where it informs rather than delays. */}
      <div className="house-benefits">
        <span>Four unisex signatures</span>
        <span>
          <Truck size={16} /> Free delivery from Rs {freeShippingThreshold}
        </span>
        <span>
          <ShieldCheck size={16} /> Secure payments
        </span>
      </div>

      {/* 1. The four fragrances, comparable at a glance, each with a route to
            its own 100ml. */}
      <section className="home-collection" id="shop-100ml">
        <div className="house-heading">
          <h2>Four signatures. Find yours.</h2>
          <p>
            Every one is unisex. Pick the mood that fits, choose 20ml or 100ml,
            and add it here.
          </p>
        </div>
        <div className="product-grid home-product-grid">
          {signatures.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              index={index}
              initialSize="100ml"
              allSizes
            />
          ))}
        </div>
        {!signatures.length && (
          <p>Our collection is being refreshed. Please check back shortly.</p>
        )}
      </section>

      {/* The four films, each played by scrolling, after the grid so a visitor
            who already knows what they want has bought before this starts. */}
      <ScentChapters
        chapters={signatures.flatMap((product) =>
          MOOD[product.slug]
            ? [
                {
                  slug: product.slug,
                  name: product.name,
                  mood: MOOD[product.slug],
                  notes: product.notes,
                  occasion: product.occasion,
                },
              ]
            : [],
        )}
      />

      {/* 2. Discovery offer — the four-bottle set, after the singles so a
            visitor meets the fragrances before the way to try all of them. */}
      {combo && (
        <section className="house-discovery" id="discovery-set">
          <div className="house-discovery-copy">
            <h2>
              Meet all four.
              <br />
              Let your skin decide.
            </h2>
            <p>
              Billionaire, Cold War, Heavenly and Old Love — four 20ml
              fragrances, {combo.packSize ?? 4} bottles in one set. Try each on
              its own, let it develop over a few wears, then buy the 100ml of
              your favourite.
            </p>
            <TrackedLink
              href={`/products/${combo.slug}`}
              event="discovery_cta_click"
              params={{ location: "discovery_section" }}
              className="text-link"
            >
              See what is included <ArrowUpRight size={16} />
            </TrackedLink>
          </div>
          <ProductCard product={combo} initialSize="20ml" />
        </section>
      )}

      {/* Certification marks. Moved below the products and the discovery set:
          as a full band directly under the hero it pushed the first buyable
          thing off the fold. It informs a considering visitor, so it belongs
          after they have seen what is for sale. */}
      <section className="house-certifications" aria-label="Certifications">
        <p>Made to standard. Verified, not claimed.</p>
        <Certifications variant="strip" />
      </section>

      {/* 6. Brand/process evidence. */}
      <section className="house-composition house-band" id="story">
        <div className="house-band-backdrop" aria-hidden="true">
          <Photo
            src="/site/home/composition.webp"
            alt=""
            fill
            sizes="(max-width: 900px) 100vw, 60vw"
            className="object-cover"
          />
        </div>
        <div className="house-composition-media house-band-media">
          <Photo
            src="/site/home/composition.webp"
            alt=""
            fill
            sizes="(max-width: 900px) 100vw, 60vw"
            className="house-composition-photo house-composition-photo--desktop object-cover"
          />
          <Photo
            src="/site/home/composition-mobile.webp"
            alt=""
            fill
            sizes="100vw"
            className="house-composition-photo house-composition-photo--mobile object-cover"
          />
        </div>
        <div className="house-composition-copy house-band-copy">
          <h2>Every detail, considered.</h2>
          <p>
            Our attention goes to what is in the bottle and how it develops on
            skin, from the first spray to the trail it leaves.
          </p>
          <p>
            Amidaddy™ is built around original scent identities. Explore the
            notes, wear them, and decide what feels like you.
          </p>
          <Link className="text-link" href="/our-approach">
            Inside the composition <ArrowUpRight size={16} />
          </Link>
        </div>
      </section>

      {/* 5. Individual fragrance shopping — sizes. */}
      <section
        className="house-format house-band house-band--right"
        id="shop-20ml"
      >
        <SizeShowcase />
        <div className="house-format-copy house-band-copy">
          <h2>At home. On the move.</h2>
          <p>
            Every signature comes in two sizes, the same composition in each.
            Keep 20ml close when you travel; make 100ml part of the everyday.
          </p>
          <Link href="/shop#20ml" className="lux-button">
            Shop travel sizes <ArrowUpRight size={16} />
          </Link>
        </div>
      </section>

      <ScentFinder products={signatures} />

      {/* 8. FAQs. */}
      <section className="home-faq house-faq">
        <h2>Before it becomes yours.</h2>
        <div>
          {faqs.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <span>+</span>
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 9. Final purchase CTA. */}
      <section className="house-close">
        <div className="house-close-media">
          <Photo
            src="/combos/discovery-4x20ml/glass-portrait.webp"
            alt=""
            fill
            quality={82}
            sizes="(max-width: 900px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
        <div className="house-close-copy">
          <h2>Your next signature starts here.</h2>
          <TrackedLink
            href={combo ? `/products/${combo.slug}` : "#shop-100ml"}
            event="discovery_cta_click"
            params={{ location: "footer_cta" }}
            className="lux-button"
          >
            Shop the discovery combo <ArrowUpRight size={18} />
          </TrackedLink>
        </div>
      </section>
    </main>
  );
}
