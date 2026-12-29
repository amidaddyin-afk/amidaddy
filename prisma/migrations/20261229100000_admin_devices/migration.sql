-- Second step of admin sign-in: a code by email, then a key held by the browser.
-- Apply BEFORE deploying the code that uses it. Adds tables only.

create table if not exists public.admin_login_codes (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null,
  code_hash text not null,
  wrong_attempts integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists admin_login_codes_user_created_idx
  on public.admin_login_codes (user_id, created_at desc);

create table if not exists public.admin_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- The Supabase login this device belongs to; it stays the same on refresh.
  session_id uuid not null unique,
  public_key jsonb not null,
  proof_secret text not null,
  -- Sent by our server to Supabase with admin requests. Never sent to browsers.
  api_key text not null,
  label text not null,
  last_ip inet,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists admin_devices_user_idx
  on public.admin_devices (user_id, last_seen_at desc);

alter table public.admin_login_codes enable row level security;
alter table public.admin_devices enable row level security;
revoke all on table public.admin_login_codes from public, anon, authenticated;
revoke all on table public.admin_devices from public, anon, authenticated;
