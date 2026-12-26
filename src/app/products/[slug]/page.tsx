import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import type { Metadata } from "next";
import { after } from "next/server";
import ProductDetail from "@/components/ProductDetail";
import ProductReviews from "@/components/ProductReviews";
import { getProductReviews } from "@/lib/reviews";
import { getCatalogProductBySlug, listCatalogProducts } from "@/lib/catalog";
import { releaseExpiredStock } from "@/lib/orders";
import {
  DEFAULT_FREE_SHIPPING_PAISE,
  DEFAULT_SHIPPING_FEE_PAISE,
} from "@/lib/commerce";

const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://amidaddy.in";

/** Cached render instead of a Supabase query per visitor. Admin edits clear it
 *  immediately via revalidateStorefront(); see src/app/page.tsx for the full
 *  rationale. Stock shown here can lag by up to this window, but checkout
 *  re-checks stock under a row lock, so an out-of-stock variant still cannot
 *  be bought. */
export const revalidate = 300;

const toAbsolute = (path: string) =>
  path.startsWith("http") ? path : `${SITE_URL}${path}`;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getCatalogProductBySlug(slug);
  if (!product) return {};

  // Unique, per-product title and description so no two product pages inherit
  // the site-wide default. The "· Amidaddy Perfumes" suffix comes from the
  // title template in the root layout.
  const isSet = product.collection === "combos";
  const title = isSet
    ? `${product.name} · Perfume Set of ${product.packSize ?? 4}`
    : `${product.name} Perfume · ${product.profile} ${product.concentration}`;
  const description = isSet
    ? `${product.description} Unisex perfume gift set from Amidaddy Perfumes, delivered across India.`
    : `${product.name}: ${product.profile} ${product.concentration} with notes of ${product.notes}. ` +
      `${product.mood}. Longevity ${product.longevity}. Unisex perfume for men and women.`;
  const canonical = `${SITE_URL}/products/${product.slug}`;
  const ogImage = {
    url: toAbsolute(product.image),
    alt: `${product.name} ${product.concentration} by Amidaddy Perfumes`,
  };

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      url: canonical,
      siteName: "Amidaddy Perfumes",
      title: `${title} · Amidaddy Perfumes`,
      description,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} · Amidaddy Perfumes`,
      description,
      images: [ogImage.url],
    },
  };
}

/**
 * Prerender every product page at build time. Without this Next cannot know
 * which slugs exist, so it renders each one on demand and the `revalidate`
 * window above never applies. There are six products; building them all is
 * trivial. A product added later still works — it renders on first request and
 * is then cached, and the admin save calls revalidateStorefront().
 */
export async function generateStaticParams() {
  const { products } = await listCatalogProducts({
    page: 1,
    pageSize: 48,
    sort: "newest",
  });
  return products.map((product) => ({ slug: product.slug }));
}

// `?size=` is deliberately NOT read here. Reading searchParams in a server
// component opts the whole page out of caching, and this page is the most
// visited one in the store. The size is presentational state, so ProductDetail
// (already a client component) reads the param itself and preselects from it.
export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getCatalogProductBySlug(slug);
  if (!product) notFound();
  // Runs when this cached page refreshes, not on every visit.
  after(() => releaseExpiredStock());
  const reviewSummary = await getProductReviews(product.id);
  const siteUrl = SITE_URL;
  const image = toAbsolute(product.image);
  const jsonLd = JSON.stringify([
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description: product.description,
      image: product.images.map((item) => toAbsolute(item)),
      brand: { "@type": "Brand", name: "Amidaddy Perfumes" },
      category: "Perfume",
      ...(reviewSummary.count > 0 && {
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: reviewSummary.average.toFixed(1),
          reviewCount: reviewSummary.count,
        },
      }),
      offers: product.variants.map((variant) => ({
        "@type": "Offer",
        url: `${siteUrl}/products/${product.slug}`,
        priceCurrency: "INR",
        price: (variant.pricePaise / 100).toFixed(2),
        availability:
          variant.active && variant.stock > variant.reserved
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
        sku: variant.sku,
        image,
        itemCondition: "https://schema.org/NewCondition",
        // Mirrors /policies/shipping-delivery. Keep the two in step.
        shippingDetails: {
          "@type": "OfferShippingDetails",
          shippingRate: {
            "@type": "MonetaryAmount",
            value:
              variant.pricePaise >= DEFAULT_FREE_SHIPPING_PAISE
                ? 0
                : DEFAULT_SHIPPING_FEE_PAISE / 100,
            currency: "INR",
          },
          shippingDestination: {
            "@type": "DefinedRegion",
            addressCountry: "IN",
          },
          deliveryTime: {
            "@type": "ShippingDeliveryTime",
            handlingTime: {
              "@type": "QuantitativeValue",
              minValue: 1,
              maxValue: 2,
              unitCode: "DAY",
            },
            transitTime: {
              "@type": "QuantitativeValue",
              minValue: 3,
              maxValue: 9,
              unitCode: "DAY",
            },
          },
        },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
        {
          "@type": "ListItem",
          position: 2,
          name: "Shop",
          item: `${siteUrl}/shop`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: product.name,
          item: `${siteUrl}/products/${product.slug}`,
        },
      ],
    },
  ]).replace(/</g, "\\u003c");
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      {/* Pairs with the wrapper on /shop: shop -> product slides forward,
          the "All fragrances" link back slides in reverse. Untyped arrivals
          (home, a shared link) fall through to default="none" and just get
          the shared-element image morph. */}
      <ViewTransition
        enter={{
          "nav-forward": "nav-forward",
          "nav-back": "nav-back",
          default: "none",
        }}
        exit={{
          "nav-forward": "nav-forward",
          "nav-back": "nav-back",
          default: "none",
        }}
        default="none"
      >
        <ProductDetail
          product={product}
          reviews={
            <ProductReviews
              productId={product.id}
              productName={product.name}
              slug={product.slug}
              summary={reviewSummary}
            />
          }
        />
      </ViewTransition>
    </>
  );
}
