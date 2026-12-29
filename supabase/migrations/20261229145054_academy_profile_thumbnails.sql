-- Thumbnails are loaded only on profile detail, never in the roster.
create table public.academy_profile_thumbnails (
  student_id uuid primary key references public.academy_profiles(user_id) on delete cascade,
  jpeg text not null check (
    octet_length(jpeg) between 8 and 16384
    and jpeg ~ '^/9j/[a-zA-Z0-9+/]*={0,2}$'
    and right(encode(decode(jpeg,'base64'),'hex'),4) = 'ffd9'
  )
);
alter table public.academy_profile_thumbnails enable row level security;
revoke all on public.academy_profile_thumbnails from public, anon, authenticated;
grant select, insert, update, delete on public.academy_profile_thumbnails to authenticated;
create policy class_photo_read on public.academy_profile_thumbnails for select to authenticated
  using (academy_private.academy_can_view_student(student_id));
create policy class_photo_manage on public.academy_profile_thumbnails for all to authenticated
  using ((student_id = (select auth.uid()) and academy_private.academy_role() is not null) or academy_private.academy_is_admin())
  with check ((student_id = (select auth.uid()) and academy_private.academy_role() is not null) or academy_private.academy_is_admin());
