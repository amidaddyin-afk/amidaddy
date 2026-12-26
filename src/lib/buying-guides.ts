/**
 * Buying guides: one page per question shoppers type into a search engine.
 *
 * Each guide must answer its question better than the shop page does. Do not
 * add near-copies that only swap a keyword (city names, "best"/"top" variants):
 * Google treats those as doorway pages and can demote the whole site.
 *
 * Prices, wear times and notes are read from the live catalogue on the page,
 * never written here, so an admin change cannot leave a guide out of date.
 */
export interface BuyingGuide {
  slug: string;
  /** Link text in the footer and between guides. */
  label: string;
  /** Search result title, before the "· Amidaddy Perfumes" suffix. */
  title: string;
  description: string;
  heading: string;
  intro: string;
  picksHeading: string;
  /** Product slugs, in order, with the reason each one is here. */
  picks: { slug: string; why: string }[];
  adviceHeading: string;
  advice: [string, string][];
  questions: [string, string][];
  /** The Scent School lesson that goes deeper. */
  lesson: { slug: string; label: string };
}

export const BUYING_GUIDES: BuyingGuide[] = [
  {
    slug: "long-lasting-perfume",
    label: "Long-lasting perfume",
    title: "Long-Lasting Perfume in India: How to Choose",
    description:
      "What makes a perfume last in Indian weather, how our four Eau de Parfums compare on wear time, and how to get more hours from any bottle.",
    heading: "Long-lasting perfume, chosen well.",
    intro:
      "Wear time comes from the base notes, your skin and the weather, not only from the label. Here is how to choose a perfume that is still there in the evening.",
    picksHeading: "Our four, by wear time.",
    picks: [
      {
        slug: "billionaire",
        why: "The longest wear of the four. Woods, oud and incense evaporate slowly.",
      },
      {
        slug: "old-love",
        why: "Amber and resin hold the base, so the warmth stays after the opening goes.",
      },
      {
        slug: "heavenly",
        why: "A soft vanilla and musk base that stays close to the skin.",
      },
      {
        slug: "coldwar",
        why: "The freshest of the four. Fresh scents fade sooner, so carry a 20ml to top up.",
      },
    ],
    adviceHeading: "What decides how long it lasts.",
    advice: [
      [
        "Base notes",
        "Woods, amber, resins, vanilla and musk evaporate slowly. Citrus and light herbs leave first.",
      ],
      [
        "Weather",
        "Heat makes a scent project more and fade faster. In summer, spray clothing as well as skin, testing the fabric first.",
      ],
      [
        "Skin",
        "Dry skin loses scent quickly. Apply an unscented moisturiser before you spray.",
      ],
      [
        "Storage",
        "Keep the bottle closed, cool and out of sunlight. A bathroom shelf is a poor place for it.",
      ],
    ],
    questions: [
      [
        "Does Eau de Parfum last longer than Eau de Toilette?",
        "Often, because it usually carries more fragrance oil. But the materials matter as much: a fresh Eau de Parfum can fade before a woody Eau de Toilette.",
      ],
      [
        "Why can't I smell my perfume after an hour?",
        "Your nose gets used to a constant smell. Ask someone else before you spray again; they can often still smell it.",
      ],
      [
        "How many sprays should I use?",
        "Start with two to four, on the neck, chest and inner elbows. Do not rub it in.",
      ],
    ],
    lesson: { slug: "make-it-last", label: "How to make perfume last longer" },
  },
  {
    slug: "perfume-for-men",
    label: "Perfume for men",
    title: "Perfume for Men: Woody, Fresh and Amber Scents",
    description:
      "How to choose a perfume for men by occasion: woody and spicy for evenings, fresh for the office, amber for dates. Available in 20ml and 100ml.",
    heading: "Perfume for men, by occasion.",
    intro:
      "Start with where you will wear it. A scent that suits a wedding evening can be too much for a morning meeting. All our perfumes are unisex; these three have the woody, fresh and amber characters many men look for.",
    picksHeading: "Three places to start.",
    picks: [
      {
        slug: "coldwar",
        why: "For the office and daytime. Citrus, pepper and juniper: clean, with an edge.",
      },
      {
        slug: "billionaire",
        why: "For evenings, events and formal wear. Spice over oud, sandalwood and incense.",
      },
      {
        slug: "old-love",
        why: "For dates and cooler weather. Saffron and amber, warm and a little dark.",
      },
    ],
    adviceHeading: "Match the scent to the day.",
    advice: [
      [
        "Office",
        "Choose something fresh, and use two sprays. Shared, air-conditioned rooms make strong scents feel stronger.",
      ],
      [
        "Evening",
        "Woods, spice and oud suit cooler air and formal clothes. They have the depth to last through dinner.",
      ],
      [
        "Hot days",
        "Heat amplifies sweetness. Fresh and aromatic scents are easier to wear.",
      ],
      [
        "First perfume",
        "Try 20ml over several days before you buy 100ml. The first minute tells you very little.",
      ],
    ],
    questions: [
      [
        "Can men wear unisex perfume?",
        "Yes. “For men” is a marketing label, not a property of the scent. Choose by the notes you enjoy.",
      ],
      [
        "Is perfume different from deodorant?",
        "Yes. A deodorant controls body odour. A perfume is worn for its scent and usually lasts longer. Many people use both.",
      ],
      [
        "Which one should I give a man as a gift?",
        "If you do not know his taste, the four-bottle discovery set lets him choose his own favourite.",
      ],
    ],
    lesson: { slug: "how-to-wear", label: "How to wear perfume" },
  },
  {
    slug: "perfume-for-women",
    label: "Perfume for women",
    title: "Perfume for Women: Floral, Vanilla and Amber Scents",
    description:
      "How to choose a perfume for women: soft floral vanilla for every day, warm amber for evenings, crisp and fresh for work. Available in 20ml and 100ml.",
    heading: "Perfume for women, by mood.",
    intro:
      "Floral is only one answer. Think about how you want to feel, then follow the notes. All our perfumes are unisex; these three run from soft and sweet to crisp and confident.",
    picksHeading: "Three places to start.",
    picks: [
      {
        slug: "heavenly",
        why: "For every day. Vanilla orchid and jasmine over musk: soft, sweet and close to the skin.",
      },
      {
        slug: "old-love",
        why: "For evenings. Saffron, mango and jasmine melting into warm amber.",
      },
      {
        slug: "coldwar",
        why: "For work, or if you find florals too sweet. Plum and citrus over pepper and cedar.",
      },
    ],
    adviceHeading: "Read the notes before you buy.",
    advice: [
      [
        "You like desserts and candles",
        "Look for vanilla, tonka bean and brown sugar. These are called gourmand notes.",
      ],
      [
        "You like fresh flowers",
        "Look for jasmine or orchid in the top or heart notes, with musk underneath to keep them soft.",
      ],
      [
        "You like festive evenings",
        "Saffron, amber and resin feel rich, and sit well with silk and heavier clothes.",
      ],
      [
        "You dislike sweetness",
        "Look for bergamot, pepper, juniper and oakmoss.",
      ],
    ],
    questions: [
      [
        "Which perfume suits everyday wear?",
        "One with moderate strength that you do not tire of. Two sprays of a soft floral or a fresh scent is an easy start.",
      ],
      [
        "Can I wear perfume on a silk saree?",
        "Spray your skin and let it dry before you dress. Perfume can mark silk and other delicate fabrics.",
      ],
      [
        "Can women wear woody perfume?",
        "Yes. Sandalwood, cedar and oud are worn by everyone. Try Billionaire if you like spice and depth.",
      ],
    ],
    lesson: {
      slug: "understand-your-perfume",
      label: "Top, heart and base notes explained",
    },
  },
  {
    slug: "perfume-gift-set",
    label: "Perfume gift sets",
    title: "Perfume Gift Sets: Four Unisex Scents in 20ml or 100ml",
    description:
      "Choosing perfume for someone else is hard. Compare our 4 × 20ml discovery set and 4 × 100ml collection, with delivery times for gifts in India.",
    heading: "A perfume gift that fits.",
    intro:
      "The risk with gifting perfume is guessing someone's taste. A set of four different scents removes the guess: they wear each one and keep their favourite.",
    picksHeading: "Two sets, all four scents.",
    picks: [
      {
        slug: "signature-combo-20ml",
        why: "Four 20ml bottles. The safer gift when you do not know their taste, and easy to travel with.",
      },
      {
        slug: "signature-combo-100ml",
        why: "Four 100ml bottles. A larger gift for a couple, a family or someone who already loves perfume.",
      },
    ],
    adviceHeading: "Before you order.",
    advice: [
      [
        "Timing",
        "We dispatch in 1–2 business days. Delivery then usually takes 3–7 business days, and up to 9 for remote pin codes. Order early for birthdays and festivals.",
      ],
      [
        "Unisex",
        "Every scent in both sets is unisex, so a set works for any recipient.",
      ],
      [
        "Sensitivity",
        "If they react to fragrance or get headaches from it, ask first.",
      ],
      [
        "Returns",
        "We replace damaged, wrong or missing items, but not a scent someone dislikes. That is one more reason to choose a set.",
      ],
    ],
    questions: [
      [
        "Which set should I choose?",
        "The 20ml set for discovery, the 100ml set for someone who will use all four regularly.",
      ],
      [
        "What if I already know what they like?",
        "Buy the single bottle. Fresh: Cold War. Floral: Heavenly. Amber: Old Love. Woody: Billionaire.",
      ],
      [
        "Do you offer Cash on Delivery?",
        "Not currently. All orders are prepaid, and we deliver within India.",
      ],
    ],
    lesson: { slug: "signatures", label: "Meet the four scents" },
  },
];

export function getBuyingGuide(slug: string): BuyingGuide | undefined {
  return BUYING_GUIDES.find((guide) => guide.slug === slug);
}
