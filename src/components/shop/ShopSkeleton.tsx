import { Bar, Block, LoadingNote } from "@/components/Skeleton";
import ShopFilters from "@/components/shop/ShopFilters";

// The same ids as the real sections, so a link to /shop#20ml lands in the right
// place even when it arrives before the products do.
const SECTIONS = [
  {
    id: "100ml",
    label: "100ml fragrances",
    eyebrow: "The full ritual",
    lead: "100ml",
    title: "fragrances",
    cards: 4,
  },
  {
    id: "20ml",
    label: "20ml fragrances",
    eyebrow: "The discovery edit",
    lead: "20ml",
    title: "fragrances",
    cards: 4,
  },
  {
    id: "pack-of-4",
    label: "Discovery sets",
    eyebrow: "The complete discovery wardrobe",
    lead: "",
    title: "Combo pack of 4",
    cards: 1,
  },
];

function CardSkeleton() {
  return (
    <div className="product-card" aria-hidden="true">
      <div className="product-visual">
        <Block className="absolute inset-0" />
      </div>
      <div className="p-5 sm:p-6">
        <div>
          <p className="eyebrow">
            <Bar width="55%" />
            <br />
            <Bar width="30%" />
          </p>
          <p className="display-title mt-2 text-2xl">
            <Bar width="45%" />
          </p>
        </div>
        <p className="text-subtle mt-4 text-sm leading-6">
          <Bar width="80%" />
        </p>
        <div className="mt-5 flex gap-2">
          <span className="size-chip">
            <Bar width="2rem" />
          </span>
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="w-20 text-lg">
            <Bar />
          </p>
          <Block className="sk-button" />
        </div>
      </div>
    </div>
  );
}

export default function ShopSkeleton() {
  return (
    <>
      <LoadingNote>Loading fragrances</LoadingNote>
      <nav className="shop-jump" aria-label="Shop by size">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`}>
            <span>{section.label}</span>
            <small>
              <Bar width="4rem" />
            </small>
          </a>
        ))}
      </nav>
      <ShopFilters disabled />
      <div className="text-subtle mb-6 flex text-xs tracking-[.16em] uppercase">
        <span className="w-32">
          <Bar />
        </span>
      </div>
      <div className="shop-size-sections">
        {SECTIONS.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="shop-size-section"
          >
            <div className="shop-size-heading">
              <p className="eyebrow">{section.eyebrow}</p>
              <h2 className="display-title">
                {section.lead && (
                  <span className="shop-size-heading-lead">{section.lead}</span>
                )}
                {section.title}
              </h2>
              <span>
                <Bar width="4rem" />
              </span>
            </div>
            <div className="product-grid">
              {Array.from({ length: section.cards }, (_, index) => (
                <CardSkeleton key={index} />
              ))}
            </div>
          </section>
        ))}
        <section id="combo">
          <Block className="sk-combo" />
        </section>
      </div>
    </>
  );
}
