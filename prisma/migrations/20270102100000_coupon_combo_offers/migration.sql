-- Which combos each coupon works on, ticked one by one in the admin portal
-- (keys: COUPON_COMBOS in src/lib/commerce.ts).
-- Apply BEFORE deploying the code that saves it. Adds one empty column only:
-- null means "saved before this existed" and keeps the coupon's old behaviour.
alter table public.coupons
  add column if not exists combo_offers text[];
