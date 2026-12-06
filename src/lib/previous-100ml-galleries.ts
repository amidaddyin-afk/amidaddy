import { createHash } from "node:crypto";

// Ordered public photo URLs from the catalog before the glass photo refresh.
// An exact match lets the storefront serve the new photos while the database
// migration is pending. Any Admin change to the gallery order or URLs wins.
const previousGalleryHashes: Partial<Record<string, string>> = {
  billionaire:
    "1407fa802f21b05f4091c35102abc6c00d365d9ace2eb7df52915839e48a756e",
  coldwar: "b3e0800671666203be7e4b9d938e0d8ca9cfd7d2456b4c2e136a750dace56a1a",
  heavenly: "65ac12d21620e1ce7414c1cfd3723e7c51933a1cf72834060dc456cd93085b42",
  "old-love":
    "c4aecf918de1776c5343fec234d84a23974ad0bbebc573121a97df63ca5545e5",
};

export function isPrevious100mlGallery(slug: string, urls: readonly string[]) {
  const expected = previousGalleryHashes[slug];
  return (
    expected !== undefined &&
    createHash("sha256")
      .update([...new Set(urls)].join("\n"))
      .digest("hex") === expected
  );
}
