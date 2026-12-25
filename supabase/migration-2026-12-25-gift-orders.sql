-- ─── Pen Library gift orders migration — 25 December 2026 ────────────────────
-- Run manually in: Supabase Dashboard → SQL Editor → New Query → Run.
-- This file has NOT been applied to any live database by the authors of the
-- branch. It is idempotent / safe to re-run.
--
-- What it does:
--   1. orders gift columns: is_gift, gift_receiver_name, gift_receiver_phone,
--      gift_message, gift_wrapping, gift_wrapping_fee
--   2. seeds site_settings.gift_wrapping_fee = '0' (free wrapping until the
--      admin sets a fee in Settings; an existing value is never overwritten)
--   3. lets the public read the gift_wrapping_fee setting (display only; the
--      fee charged is always recomputed server-side)
--
-- Notes:
--   * The app tolerates this migration not having run yet: ordinary orders
--     never send the gift columns, and a gift order that hits the missing
--     columns is retried with every gift detail kept in courier_name, so no
--     paid gift order is lost. Run this before relying on the admin gift
--     badge/checklist for new orders.
--   * orders.address holds the receiver's address for a gift delivery;
--     customer_* always stays the buyer who paid.

-- ─── 1. orders: gift columns ─────────────────────────────────────────────────
alter table public.orders
  add column if not exists is_gift             boolean not null default false,
  add column if not exists gift_receiver_name  text,
  add column if not exists gift_receiver_phone text,
  add column if not exists gift_message        text,
  add column if not exists gift_wrapping       boolean not null default false,
  add column if not exists gift_wrapping_fee   numeric(12,2) not null default 0;

create index if not exists idx_orders_is_gift on public.orders (is_gift) where is_gift;

comment on column public.orders.is_gift is 'True when the buyer sent this order as a gift; address is then the receiver''s.';
comment on column public.orders.gift_wrapping_fee is 'Wrapping fee actually charged, set server-side from site_settings.gift_wrapping_fee.';

-- ─── 2. gift wrapping fee setting (free until admin sets one) ────────────────
insert into public.site_settings (key, value)
values ('gift_wrapping_fee', '0')
on conflict (key) do nothing;

-- ─── 3. public read of the wrapping-fee setting ──────────────────────────────
-- Same key list as migration-2026-12-23-penlibrary-fixes.sql plus
-- gift_wrapping_fee, so checkout can display the fee. No writes are granted;
-- admin updates go through the service role.
drop policy if exists "public read site settings" on public.site_settings;
create policy "public read site settings" on public.site_settings
  for select to anon, authenticated
  using (key in (
    'email', 'phone', 'address', 'pickup_address', 'instagram_url',
    'whatsapp_community_url', 'whatsapp_group_url', 'announcement_bar',
    'gift_wrapping_fee'
  ));
