-- ─── Pen Library fixes migration — 23 December 2026 ─────────────────────────
-- Run manually in: Supabase Dashboard → SQL Editor → New Query → Run.
-- This file has NOT been applied to any live database by the authors of the
-- branch. It is written to be idempotent / safe to re-run where possible.
--
-- What it does:
--   1. books.isbn + books.status ('draft' | 'published', default 'published')
--   2. unique(title, author) on books, only if existing data has no dupes
--   3. orders stock-decrement failure flag columns
--   4. RLS + grants: site_settings, consultations, club_members, club_rsvps,
--      book_requests, and books (published-only public read, cost_price hidden)
--
-- Notes:
--   * service_role bypasses RLS and keeps full grants; admin/server code
--     using the service key is unaffected by the anon/authenticated changes.
--   * cost_price is hidden from anon/authenticated with COLUMN-level grants:
--     we revoke table-wide SELECT and grant SELECT on every public column
--     except cost_price. Consequence: any NEW books column added later is
--     not publicly readable until it is added to the grant list below.
--   * The app code tolerates this migration not having run yet (it retries
--     book queries without isbn/status), but the RLS/grant fixes only take
--     effect once this file is applied. Check live policies first: the live
--     DB may have extra policies not in the repo.

-- ─── 1. books: isbn + status ─────────────────────────────────────────────────
alter table public.books add column if not exists isbn   text;
alter table public.books add column if not exists status text default 'published';

update public.books set status = 'published' where status is null;
alter table public.books alter column status set default 'published';
alter table public.books alter column status set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'books_status_check'
  ) then
    alter table public.books
      add constraint books_status_check check (status in ('draft', 'published'));
  end if;
end $$;

create index if not exists idx_books_status on public.books (status);
create index if not exists idx_books_isbn   on public.books (isbn) where isbn is not null;

-- ─── 2. unique(title, author) — only when safe ───────────────────────────────
-- Case/space-insensitive, matching the CSV importer's duplicate rule.
-- If duplicates already exist this is skipped with a notice; clean the
-- duplicates first, then re-run this file.
do $$
begin
  if exists (
    select 1
    from public.books
    group by lower(btrim(title)), lower(btrim(author))
    having count(*) > 1
  ) then
    raise notice 'books has duplicate (title, author) rows — unique index skipped';
  else
    create unique index if not exists books_title_author_unique
      on public.books (lower(btrim(title)), lower(btrim(author)));
  end if;
end $$;

-- ─── 3. orders: stock-decrement failure flag ─────────────────────────────────
alter table public.orders
  add column if not exists stock_decrement_failed boolean not null default false,
  add column if not exists stock_decrement_note   text;

-- ─── 4a. site_settings: RLS on, public read of display keys only ─────────────
-- All keys the app stores are public display settings (see src/lib/settings.ts).
-- No anon/authenticated writes; admin updates go through the service role.
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;

drop policy if exists "public read site settings" on public.site_settings;
create policy "public read site settings" on public.site_settings
  for select to anon, authenticated
  using (key in (
    'email', 'phone', 'address', 'pickup_address', 'instagram_url',
    'whatsapp_community_url', 'whatsapp_group_url', 'announcement_bar'
  ));

-- ─── 4b. consultations: insert only, nobody can read them back ───────────────
alter table public.consultations enable row level security;
revoke all on public.consultations from anon, authenticated;
grant insert on public.consultations to anon, authenticated;

drop policy if exists "anyone can request consultation" on public.consultations;
create policy "anyone can request consultation" on public.consultations
  for insert to anon, authenticated
  with check (status = 'requested');

-- ─── 4c. club_members: insert, own-row select for signed-in users ────────────
alter table public.club_members enable row level security;
revoke all on public.club_members from anon, authenticated;
grant insert on public.club_members to anon, authenticated;
grant select on public.club_members to authenticated;

drop policy if exists "guest can join club" on public.club_members;
create policy "guest can join club" on public.club_members
  for insert to anon
  with check (uid is null);

drop policy if exists "user can join club" on public.club_members;
create policy "user can join club" on public.club_members
  for insert to authenticated
  with check (uid is null or uid = auth.uid()::text);

drop policy if exists "user can read own club membership" on public.club_members;
create policy "user can read own club membership" on public.club_members
  for select to authenticated
  using (uid = auth.uid()::text);

-- ─── 4d. club_rsvps: insert + own select (+ own update for upsert) ───────────
alter table public.club_rsvps enable row level security;
revoke all on public.club_rsvps from anon, authenticated;
grant select, insert, update on public.club_rsvps to authenticated;

drop policy if exists "user can rsvp" on public.club_rsvps;
create policy "user can rsvp" on public.club_rsvps
  for insert to authenticated
  with check (uid = auth.uid()::text);

drop policy if exists "user can read own rsvps" on public.club_rsvps;
create policy "user can read own rsvps" on public.club_rsvps
  for select to authenticated
  using (uid = auth.uid()::text);

drop policy if exists "user can update own rsvps" on public.club_rsvps;
create policy "user can update own rsvps" on public.club_rsvps
  for update to authenticated
  using (uid = auth.uid()::text)
  with check (uid = auth.uid()::text);

-- ─── 4e. book_requests: insert + own select ──────────────────────────────────
alter table public.book_requests enable row level security;
revoke all on public.book_requests from anon, authenticated;
grant select, insert on public.book_requests to authenticated;

drop policy if exists "users own requests" on public.book_requests;
drop policy if exists "user can read own requests" on public.book_requests;
create policy "user can read own requests" on public.book_requests
  for select to authenticated
  using (user_id = auth.uid()::text);

drop policy if exists "user can create own requests" on public.book_requests;
create policy "user can create own requests" on public.book_requests
  for insert to authenticated
  with check (user_id = auth.uid()::text);

-- ─── 4f. books: published-only public read, cost_price hidden ────────────────
alter table public.books enable row level security;
revoke all on public.books from anon, authenticated;
-- Column-level SELECT: every public column EXCEPT cost_price.
grant select (
  id, title, author, price, sale_price, category, cover_url, description,
  featured, stock, pre_order, best_seller, created_at, isbn, status
) on public.books to anon, authenticated;

drop policy if exists "public read books" on public.books;
drop policy if exists "public read published books" on public.books;
create policy "public read published books" on public.books
  for select to anon, authenticated
  using (status = 'published');

-- service_role keeps full access (it also bypasses RLS).
grant all on public.books         to service_role;
grant all on public.site_settings to service_role;
grant all on public.consultations to service_role;
grant all on public.club_members  to service_role;
grant all on public.club_rsvps    to service_role;
grant all on public.book_requests to service_role;
grant all on public.orders        to service_role;

-- ─── 5. decrement_stock: guard + lock down RPC execute ───────────────────────
-- Replaces the function with a qty guard (negative qty must never ADD stock)
-- and revokes the default PUBLIC execute grant so anon/authenticated callers
-- cannot drain or inflate stock through PostgREST RPC.
create or replace function public.decrement_stock(book_id uuid, qty integer)
returns boolean language plpgsql as $$
declare
  current_stock integer;
begin
  if qty is null or qty <= 0 then
    return false;
  end if;
  select stock into current_stock from public.books where id = book_id for update;
  if current_stock is null or current_stock < qty then
    return false;
  end if;
  update public.books set stock = stock - qty where id = book_id;
  return true;
end;
$$;

revoke all on function public.decrement_stock(uuid, integer) from public, anon, authenticated;
grant execute on function public.decrement_stock(uuid, integer) to service_role;
