import type { Metadata } from "next";
import Link from "next/link";
import Photo from "@/components/Photo";
import { catalogCardImage } from "@/features/catalog/photo-order";
import { getCatalogProductBySlug, listCatalogProducts } from "@/lib/catalog";
import { formatInr } from "@/lib/money";

export const metadata: Metadata = {
  title: "Our Approach",
  description:
    "Learn how Amidaddy fragrances develop on skin, compare our four signatures, and choose between 20ml and 100ml.",
  alternates: { canonical: "/our-approach" },
};

export const revalidate = 300;

const SIGNATURE_ORDER = ["coldwar", "heavenly", "old-love", "billionaire"];

export default async function OurApproachPage() {
  const [{ products }, discovery] = await Promise.all([
    listCatalogProducts({
      page: 1,
      pageSize: 48,
      collection: "unisex",
      inStock: "true",
      sort: "newest",
    }),
    getCatalogProductBySlug("signature-combo-20ml"),
  ]);
  const signatures = SIGNATURE_ORDER.flatMap((slug) => {
    const product = products.find((item) => item.slug === slug);
    return product ? [product] : [];
  });
  const discoveryPrice = discovery?.variants.find(
    (variant) => variant.name === "20ml",
  )?.pricePaise;

  return (
    <main data-surface="story" className="approach-page">
      <section className="ap-hero" aria-labelledby="approach-title">
        <div className="ap-inner ap-hero-inner">
          <div className="ap-hero-copy">
            <p className="ap-eyebrow">Our approach</p>
            <h1 id="approach-title">Find what feels like you.</h1>
            <p>
              Four unisex Eau de Parfums, each with a distinct character. Start
              with the notes that draw you in, then see how the scent wears on
              your skin.
            </p>
            <div className="ap-actions">
              {signatures.length > 0 && (
                <a href="#signatures" className="ap-cta">
                  Compare the scents
                </a>
              )}
              <a href="#manifesto" className="ap-link">
                How a scent develops
              </a>
            </div>
          </div>

          <Photo
            src="/site/shop/hero-glass-1360.webp"
            alt="Old Love, Billionaire, Heavenly and Cold War 100ml bottles behind ribbed glass"
            width={1360}
            height={759}
            preload
            quality={90}
            sizes="(max-width: 899px) 100vw, 62vw"
            className="ap-hero-img"
          />
        </div>
      </section>

      <section
        className="ap-inner ap-wear ap-glass"
        id="manifesto"
        aria-labelledby="wear-title"
      >
        <figure className="ap-wear-photo">
          <Photo
            src="/fragrances/billionaire/20ml/glass-portrait.webp"
            alt="Billionaire 20ml, half of the bottle behind reeded glass"
            width={1440}
            height={1800}
            sizes="(max-width: 899px) 100vw, 40vw"
          />
          <figcaption>Billionaire &middot; 20ml Eau de Parfum</figcaption>
        </figure>
        <div className="ap-wear-copy">
          <h2 id="wear-title">Give a fragrance time on your skin.</h2>
          <p>
            Try one scent at a time and check in with it over the course of a
            wear.
          </p>
          <dl className="ap-notes">
            <div>
              <dt>Top notes</dt>
              <dd>Notice what you smell first, just after spraying.</dd>
            </div>
            <div>
              <dt>Heart notes</dt>
              <dd>
                Check back once the opening settles. This is where the
                scent&rsquo;s main character comes through.
              </dd>
            </div>
            <div>
              <dt>Base notes</dt>
              <dd>
                Smell it again later in the day to see what lingers.
                That&rsquo;s the dry-down.
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {signatures.length > 0 && (
        <section
          className="ap-inner ap-signatures"
          id="signatures"
          aria-labelledby="signatures-title"
        >
          <div className="ap-section-heading">
            <h2 id="signatures-title">Four signatures to explore.</h2>
            <p>
              Start with the scent family and notes you&rsquo;re most drawn to.
            </p>
          </div>
          <ul className="ap-grid">
            {signatures.map((product) => {
              const size = product.variants.some(
                (variant) =>
                  variant.name === "100ml" &&
                  variant.active &&
                  variant.stock > variant.reserved,
              )
                ? "100ml"
                : "20ml";
              return (
                <li key={product.id} className="ap-glass">
                  <Link
                    href={`/products/${product.slug}?size=${size}`}
                    className="ap-card"
                  >
                    <span className="ap-card-media">
                      <Photo
                        src={catalogCardImage(product, size)}
                        alt={`${product.name} ${size} bottle`}
                        fill
                        sizes="(max-width: 599px) 50vw, (max-width: 899px) 45vw, 24vw"
                        className="object-cover"
                      />
                    </span>
                    <div className="ap-card-copy">
                      <p className="ap-eyebrow">{product.profile}</p>
                      <h3>{product.name}</h3>
                      <p>{product.notes}</p>
                      <span className="ap-card-link">
                        Explore {product.name}{" "}
                        <span aria-hidden="true">&#8599;</span>
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section
        className="ap-inner ap-formats ap-glass"
        aria-labelledby="formats-title"
      >
        <div className="ap-formats-copy">
          <h2 id="formats-title">Choose a size for how you wear it.</h2>
          <dl className="ap-notes">
            <div>
              <dt>20ml</dt>
              <dd>
                Try a scent over several wears or keep a smaller bottle in your
                bag.
              </dd>
            </div>
            <div>
              <dt>100ml</dt>
              <dd>Keep your favourite on hand for regular wear.</dd>
            </div>
          </dl>
          <div className="ap-actions">
            {discovery && (
              <Link href={`/products/${discovery.slug}`} className="ap-cta">
                Try all four in 20ml
                {typeof discoveryPrice === "number" && (
                  <span>{formatInr(discoveryPrice)}</span>
                )}
              </Link>
            )}
            <Link href="/shop#100ml" className="ap-link">
              Shop 100ml bottles
            </Link>
          </div>
        </div>
        <Photo
          src="/combos/discovery-4x20ml/glass-portrait.webp"
          alt="The four Amidaddy 20ml bottles behind reeded glass"
          width={1440}
          height={1800}
          sizes="(max-width: 899px) 100vw, 34vw"
          className="ap-formats-photo"
        />
      </section>
    </main>
  );
}
