-- Pen Library event image — 25 December 2026. Idempotent.
-- Run in Supabase SQL Editor (Penlibrary project) before relying on event
-- images. The app tolerates this not having run: events still save, only
-- the image is skipped until the column exists.
alter table public.club_meetings
  add column if not exists image_url text;
