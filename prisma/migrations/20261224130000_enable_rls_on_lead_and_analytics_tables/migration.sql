-- leads, lead_events, campaign_sends and analytics_events were created without
-- row level security. The app reads and writes them only through the server's
-- direct database connection, but Supabase's public REST API (reachable with
-- the publishable key that ships in the browser) can read and write any
-- public-schema table that has RLS off: every lead's email, name and phone.
--
-- Checked 24 Dec 2026: the live project already hides these rows, so RLS was
-- switched on outside the migrations. This makes a database rebuilt from
-- the migrations safe too. RLS with no policies closes the tables to the
-- public API, the same pattern as product_reviews.
--
-- Idempotent: enabling RLS that is already on is a no-op.

alter table public.leads enable row level security;
alter table public.lead_events enable row level security;
alter table public.campaign_sends enable row level security;
alter table public.analytics_events enable row level security;
