import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Photo from "@/components/Photo";
import { catalogCardImage } from "@/features/catalog/photo-order";
import { BUYING_GUIDES, getBuyingGuide } from "@/lib/buying-guides";
import { listCatalogProducts } from "@/lib/catalog";
import { formatInr } from "@/lib/money";

export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return BUYING_GUIDES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const guide = getBuyingGuide((await params).slug);
  if (!guide) return {};
  return {
    title: guide.title,
    description: guide.description,
    alternates: { canonical: `/guides/${guide.slug}` },
  };
}

export default async function BuyingGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const guide = getBuyingGuide((await params).slug);
  if (!guide) notFound();

  const { products } = await listCatalogProducts({
    page: 1,
    pageSize: 48,
    sort: "newest",
    inStock: "true",
  });
  const picks = guide.picks.flatMap(({ slug, why }) => {
    const product = products.find((item) => item.slug === slug);
    const available = product?.variants.filter(
      (variant) => variant.active && variant.stock > variant.reserved,
    );
    if (!product || !available?.length) return [];
    const cheapest = available.reduce((a, b) =>
      b.pricePaise < a.pricePaise ? b : a,
    );
    return [{ product, why, cheapest, sizes: available.length }];
  });

  return (
    <main data-surface="story" className="approach-page guide-page">
      <section className="ap-hero" aria-labelledby="guide-title">
        <div className="ap-inner ap-hero-inner">
          <div className="ap-hero-copy">
            <p className="ap-eyebrow">Buying guide</p>
            <h1 id="guide-title">{guide.heading}</h1>
            <p>{guide.intro}</p>
            <div className="ap-actions">
              {picks.length > 0 && (
                <a href="#picks" className="ap-cta">
                  See the scents
                </a>
              )}
              <a href="#advice" className="ap-link">
                How to choose
              </a>
            </div>
          </div>
          <Photo
            src="/site/shop/hero-glass-1360.webp"
            alt="Old Love, Billionaire, Heavenly and Cold War perfume bottles behind ribbed glass"
            width={1360}
            height={759}
            preload
            sizes="(max-width: 899px) 100vw, 62vw"
            className="ap-hero-img"
          />
        </div>
      </section>

      {picks.length > 0 && (
        <section className="ap-inner" id="picks" aria-labelledby="picks-title">
          <div className="ap-section-heading">
            <h2 id="picks-title">{guide.picksHeading}</h2>
          </div>
          <ul className="ap-grid">
            {picks.map(({ product, why, cheapest, sizes }) => (
              <li key={product.id} className="ap-glass">
                <Link href={`/products/${product.slug}`} className="ap-card">
                  <span className="ap-card-media">
                    <Photo
                      src={catalogCardImage(product, cheapest.name)}
                      alt={`${product.name} ${product.concentration}`}
                      fill
                      sizes="(max-width: 899px) 45vw, 24vw"
                      className="object-cover"
                    />
                  </span>
                  <div className="ap-card-copy">
                    <p className="ap-eyebrow">
                      {product.packSize
                        ? `${product.packSize} × ${cheapest.name}`
                        : product.profile}
                    </p>
                    <h3>{product.name}</h3>
                    <p>
                      {why} Wear time: {product.longevity}.
                    </p>
                    <span className="ap-card-link">
                      {sizes > 1 && "From "}
                      {formatInr(cheapest.pricePaise)}
                      {!product.packSize && ` for ${cheapest.name}`}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        className="ap-inner guide-text ap-glass"
        id="advice"
        aria-labelledby="advice-title"
      >
        <h2 id="advice-title">{guide.adviceHeading}</h2>
        <dl className="ap-notes">
          {guide.advice.map(([term, detail]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{detail}</dd>
            </div>
          ))}
        </dl>
        <Link href={`/scent-school/${guide.lesson.slug}`} className="ap-link">
          {guide.lesson.label}
        </Link>
      </section>

      <section
        className="ap-inner guide-text"
        aria-labelledby="questions-title"
      >
        <h2 id="questions-title">Common questions.</h2>
        {guide.questions.map(([question, answer]) => (
          <div key={question} className="guide-question">
            <h3>{question}</h3>
            <p>{answer}</p>
          </div>
        ))}
        <nav className="ap-actions" aria-label="More buying guides">
          {BUYING_GUIDES.filter(({ slug }) => slug !== guide.slug).map(
            ({ slug, label }) => (
              <Link key={slug} href={`/guides/${slug}`} className="ap-link">
                {label}
              </Link>
            ),
          )}
          <Link href="/shop" className="ap-link">
            Shop all perfumes
          </Link>
        </nav>
      </section>
    </main>
  );
}
