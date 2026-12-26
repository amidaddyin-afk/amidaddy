import type { MetadataRoute } from "next";
import { BUYING_GUIDES } from "@/lib/buying-guides";
import { listCatalogProducts } from "@/lib/catalog";
import { policyLinks } from "@/lib/policies";
import { LESSONS_WITH_NUMBERS } from "@/lib/scent-school";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const { products } = await listCatalogProducts({
    page: 1,
    pageSize: 48,
    sort: "newest",
  });
  // No lastModified: we do not track real edit dates, and Google ignores the
  // field on sites where every page always claims to have changed today.
  return [
    "",
    "/shop",
    "/our-approach",
    ...BUYING_GUIDES.map(({ slug }) => `/guides/${slug}`),
    "/scent-school",
    ...LESSONS_WITH_NUMBERS.map((lesson) => `/scent-school/${lesson.slug}`),
    ...policyLinks.map(({ slug }) => `/policies/${slug}`),
    ...products.map((product) => `/products/${product.slug}`),
  ].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority: path === "" ? 1 : 0.8,
  }));
}
