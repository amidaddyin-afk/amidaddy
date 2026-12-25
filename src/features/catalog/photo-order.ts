import type { Product, ProductMedia, ProductVariant } from "@/lib/data";

type Size = ProductVariant["name"];

/**
 * The house photograph for every product and size: the bottle half in the
 * light, half behind reeded glass. It leads the card, the product page and the
 * bag, so every size is introduced the same way and always by its own bottle.
 * Rendered by scripts/build-glass-shots.mjs.
 *
 * This outranks the first photo saved in the admin portal; saved photos follow
 * it. To let the portal choose the first photo again, delete the entry here.
 */
const SIGNATURE_PHOTOS: Record<string, Partial<Record<Size, string>>> = {
  "old-love": {
    "20ml": "/fragrances/old-love/20ml/glass-portrait.webp",
    "100ml": "/fragrances/old-love/100ml/glass-portrait.webp",
  },
  heavenly: {
    "20ml": "/fragrances/heavenly/20ml/glass-portrait.webp",
    "100ml": "/fragrances/heavenly/100ml/glass-portrait.webp",
  },
  coldwar: {
    "20ml": "/fragrances/coldwar/20ml/glass-portrait.webp",
    "100ml": "/fragrances/coldwar/100ml/glass-portrait.webp",
  },
  billionaire: {
    "20ml": "/fragrances/billionaire/20ml/glass-portrait.webp",
    "100ml": "/fragrances/billionaire/100ml/glass-portrait.webp",
  },
  "signature-combo-20ml": {
    "20ml": "/combos/discovery-4x20ml/glass-portrait.webp",
  },
  "signature-combo-100ml": {
    "100ml": "/combos/collection-4x100ml/glass-portrait.webp",
  },
};

/** Photos too small for the frames they are shown in, so they render soft.
 *  Matched by the end of the address because uploads carry a storage host. */
const SOFT_PHOTOS = [
  "/100ml/glass.webp",
  "/100ml/glass-wide.webp",
  "/collection-4x100ml/pack-wide.webp",
  "/08097ed4-3890-4303-b23e-d129242d5623-grok-image-55deef60-4abc-446c-a8de-d1fdd649d1f9.jpg",
];

const signaturePhoto = (product: Product, size: Size) =>
  SIGNATURE_PHOTOS[product.slug]?.[size];

/** Lead with the house photograph, then the size's own sharp photos. */
const withSignature = (product: Product, size: Size, photos: string[]) => {
  const signature = signaturePhoto(product, size);
  if (!signature) return photos;
  return [
    signature,
    ...photos.filter(
      (url) =>
        url !== signature && !SOFT_PHOTOS.some((soft) => url.endsWith(soft)),
    ),
  ];
};

/** The image a shopper sees on a catalogue card for the selected size.
 * A photo saved into this size's own gallery is the most specific answer, so it
 * wins. The replaced catalogue cover only stands in for sizes with no photos of
 * their own - otherwise a 100 ml cover would front the 20 ml card. */
export const catalogCardImage = (
  product: Product,
  size: ProductVariant["name"],
) =>
  signaturePhoto(product, size) ??
  product.variantImages?.[size]?.[0] ??
  product.catalogImage ??
  product.image;

/**
 * The photos a product page shows for the selected size - and only those.
 *
 * A size with its own gallery gets exactly that gallery. Falling back to
 * `product.images` is what put 100 ml bottles under the 20ml tab: that list is
 * the whole shoot and is dominated by 100 ml frames. The shared gallery is only
 * reached when the size has no photos of its own, and even then the replaced
 * cover leads, because a shopper choosing a size must never be shown another
 * size's bottle.
 */
export const productGalleryImages = (
  product: Product,
  size: ProductVariant["name"],
) => {
  if (product.variantImages?.[size]?.length)
    return withSignature(product, size, product.variantImages[size]!);
  // Signature products never borrow the shared shoot: it mixes bottle sizes.
  if (signaturePhoto(product, size)) return withSignature(product, size, []);
  return product.catalogImage
    ? [
        product.catalogImage,
        ...product.images.filter((url) => url !== product.catalogImage),
      ]
    : product.images;
};

/**
 * A product's photos are one flat list, because `position` is a single sequence
 * per product row. Each gallery ("all sizes", 20 ml, 100 ml) is a filtered view
 * of that list, so reordering within a gallery must move photos between the
 * slots that gallery already occupies and leave every other slot alone.
 */
export type Gallery = "20ml" | "100ml" | null;

/** The positions in the flat list that belong to one gallery, in order. */
export const galleryIndices = (photos: ProductMedia[], gallery: Gallery) =>
  photos
    .map((photo, index) => ({ photo, index }))
    .filter((entry) => (entry.photo.variantName ?? null) === gallery)
    .map((entry) => entry.index);

/** Swap a photo with its neighbour inside its own gallery. */
export function movePhoto(
  photos: ProductMedia[],
  gallery: Gallery,
  position: number,
  delta: number,
): ProductMedia[] {
  const indices = galleryIndices(photos, gallery);
  const target = position + delta;
  if (target < 0 || target >= indices.length) return photos;
  const next = [...photos];
  const a = indices[position];
  const b = indices[target];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

/** Promote a photo to the front of its gallery - the one shoppers see first. */
export function makeFirstPhoto(
  photos: ProductMedia[],
  gallery: Gallery,
  position: number,
): ProductMedia[] {
  const indices = galleryIndices(photos, gallery);
  if (position <= 0 || position >= indices.length) return photos;
  const next = [...photos];
  const [moved] = next.splice(indices[position], 1);
  next.splice(indices[0], 0, moved);
  return next;
}

/**
 * Puts a new photo at the front of one size's gallery, which is the photo the
 * shop card and product page lead with for that size.
 *
 * A size with no uploaded photos is still showing its built-in set, and saving
 * any photo for a size replaces that set entirely. So the built-ins are saved
 * behind the new photo, and the gallery grows instead of shrinking to one.
 */
export function withCoverPhoto(
  photos: ProductMedia[],
  builtIn: string[],
  photo: ProductMedia & { variantName: "20ml" | "100ml" },
): ProductMedia[] {
  const indices = galleryIndices(photos, photo.variantName);
  if (indices.length) {
    const next = [...photos];
    next.splice(indices[0], 0, photo);
    return next;
  }
  return [
    ...photos,
    photo,
    ...builtIn
      .filter((url) => url !== photo.url)
      .map((url) => ({ url, alt: photo.alt, variantName: photo.variantName })),
  ];
}
