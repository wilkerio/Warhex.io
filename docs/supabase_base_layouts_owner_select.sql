-- Let each logged-in player read their own base layouts, including private ones
-- (is_public = false). Needed so "My bases" in the Load Base dialog follows the
-- account across devices instead of living only in one browser's localStorage.
-- Public layouts stay readable by everyone through "base_layouts_select_public".
-- Run once in the Supabase SQL editor.

drop policy if exists "base_layouts_select_own" on public.base_layouts;

create policy "base_layouts_select_own"
  on public.base_layouts
  for select
  using (auth.uid() is not null and user_id::text = auth.uid()::text);

-- Listing "my bases" filters by user_id and sorts by created_at.
create index if not exists base_layouts_user_created_idx
  on public.base_layouts (user_id, created_at desc);

-- Public listing filters by visibility and sorts by created_at.
create index if not exists base_layouts_public_created_idx
  on public.base_layouts (created_at desc)
  where is_public = true;
