begin;

-- Keep the shared and 20 ml galleries in their existing positions.
lock table public.product_images in share row exclusive mode;

with galleries as (
  select
    product.id,
    product.name,
    path.prefix,
    (
      select coalesce(max(image.position), -1)
      from public.product_images as image
      where image.product_id = product.id
    ) as last_position
  from public.products as product
  cross join lateral (
    select '/fragrances/' || product.slug || '/100ml/' as prefix
  ) as path
  where product.slug in ('billionaire', 'coldwar', 'heavenly', 'old-love')
    and array(
      select image.url
      from public.product_images as image
      where image.product_id = product.id and image.variant_name = '100ml'
      order by image.position
      limit 2
    ) <> array[path.prefix || 'glass.webp', path.prefix || 'glass-wide.webp']
), new_frames as (
  select
    gallery.id as product_id,
    gallery.prefix || frame.filename as url,
    gallery.name || ' 100 ml bottle behind ribbed glass' || frame.alt_suffix as alt,
    frame.priority
  from galleries as gallery
  cross join (values
    ('glass.webp', '', 1),
    ('glass-wide.webp', ', wide view', 2)
  ) as frame (filename, alt_suffix, priority)
), gallery_frames as (
  select
    image.product_id,
    image.id,
    image.url,
    image.alt,
    coalesce(new_frame.priority, 3) as priority,
    image.position
  from public.product_images as image
  join galleries as gallery on gallery.id = image.product_id
  left join new_frames as new_frame
    on new_frame.product_id = image.product_id and new_frame.url = image.url
  where image.variant_name = '100ml'

  union all

  select frame.product_id, null, frame.url, frame.alt, frame.priority, 0
  from new_frames as frame
  where not exists (
    select 1
    from public.product_images as image
    where image.product_id = frame.product_id
      and image.variant_name = '100ml'
      and image.url = frame.url
  )
), ordered_frames as (
  -- Use fresh positions so the unique product/position constraint cannot
  -- collide with any existing gallery while the rows are being reordered.
  select
    frame.*,
    gallery.last_position + row_number() over (
      partition by frame.product_id order by frame.priority, frame.position
    ) as next_position
  from gallery_frames as frame
  join galleries as gallery on gallery.id = frame.product_id
), repositioned as (
  update public.product_images as image
  set position = frame.next_position
  from ordered_frames as frame
  where image.id = frame.id
)
insert into public.product_images (product_id, url, alt, position, variant_name)
select product_id, url, alt, next_position, '100ml'
from ordered_frames
where id is null;

commit;
