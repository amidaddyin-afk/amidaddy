-- Apply AFTER the emailed-code sign-in is deployed and working.
--
-- Supabase's API is reachable with the public key, so an admin password alone
-- used to open orders and prices there, without going through the website. Admin
-- access now also needs a login that passed the emailed code, plus a key only
-- our server knows, so a copied login is refused too.
--
-- To undo: rerun the is_admin() definition in 20260806190000_admin_access and
-- point the three storage policies back at public.is_admin().

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.admin_devices d on d.user_id = p.id
    where p.id = auth.uid()
      and p.role = 'ADMIN'
      and d.session_id = (auth.jwt() ->> 'session_id')::uuid
      and d.revoked_at is null
      and d.api_key =
        nullif(current_setting('request.headers', true), '')::json ->> 'x-admin-device'
  );
$$;

-- Storage is not documented to pass request headers on, so photo uploads ask
-- for a device that proved itself in the last 15 minutes instead.
create or replace function public.is_admin_device()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.admin_devices d on d.user_id = p.id
    where p.id = auth.uid()
      and p.role = 'ADMIN'
      and d.session_id = (auth.jwt() ->> 'session_id')::uuid
      and d.revoked_at is null
      and d.last_seen_at > now() - interval '15 minutes'
  );
$$;
grant execute on function public.is_admin_device() to authenticated;

alter policy "admins insert product media" on storage.objects
  with check (bucket_id = 'product-media' and public.is_admin_device());
alter policy "admins update product media" on storage.objects
  using (bucket_id = 'product-media' and public.is_admin_device())
  with check (bucket_id = 'product-media' and public.is_admin_device());
alter policy "admins delete product media" on storage.objects
  using (bucket_id = 'product-media' and public.is_admin_device());
