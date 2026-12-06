begin;

-- Replace the four size-specific galleries while preserving the positions
-- and contents of the shared and 20 ml galleries.
lock table public.product_images in share row exclusive mode;

delete from public.product_images as image
using public.products as product
where image.product_id = product.id
  and image.variant_name = '100ml'
  and product.slug in ('billionaire', 'coldwar', 'heavenly', 'old-love');

insert into public.product_images (product_id, url, alt, position, variant_name)
select
  product.id,
  '/fragrances/' || product.slug || '/100ml/' || frame.filename,
  product.name || ' 100 ml bottle behind ribbed glass' || frame.alt_suffix,
  last_image.position + frame.sequence,
  '100ml'
from public.products as product
cross join lateral (
  select coalesce(max(image.position), -1) as position
  from public.product_images as image
  where image.product_id = product.id
) as last_image
cross join (values
  ('glass.webp', '', 1),
  ('glass-wide.webp', ', wide view', 2)
) as frame (filename, alt_suffix, sequence)
where product.slug in ('billionaire', 'coldwar', 'heavenly', 'old-love');

commit;
