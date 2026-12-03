begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- NULL means the account retains its original single role. Historical rows keep
-- their original student/teacher identity even if a permission is later removed.
alter table public.academy_profiles add column roles text[] check (
  roles is null or (cardinality(roles) between 1 and 3
    and roles <@ array['student','teacher','admin']::text[]
    and array_position(roles, null) is null)
);
alter table public.academy_registrations
  drop constraint academy_registrations_student_id_role_fkey,
  add constraint academy_registrations_student_id_fkey foreign key (student_id)
    references public.academy_profiles(user_id);
alter table public.academy_session_teachers
  drop constraint academy_session_teachers_teacher_id_role_fkey,
  add constraint academy_session_teachers_teacher_id_fkey foreign key (teacher_id)
    references public.academy_profiles(user_id);

create function academy_private.academy_has_role(p_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.academy_profiles p
    where p.user_id = (select auth.uid()) and p.active
      and p_role = any(coalesce(p.roles, array[p.role])));
$$;
revoke all on function academy_private.academy_has_role(text) from public, anon;
grant execute on function academy_private.academy_has_role(text) to authenticated;

create or replace function academy_private.academy_role()
returns text language sql stable security definer set search_path = '' as $$
  select case when 'admin' = any(coalesce(p.roles,array[p.role])) then 'admin'
              when 'teacher' = any(coalesce(p.roles,array[p.role])) then 'teacher'
              else 'student' end
  from public.academy_profiles p where p.user_id = (select auth.uid()) and p.active;
$$;
create or replace function academy_private.academy_is_session_teacher(p_session_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select academy_private.academy_has_role('teacher') and exists (
    select 1 from public.academy_session_teachers
    where session_id = p_session_id and teacher_id = (select auth.uid()));
$$;

-- Check role for new participation while keeping historical references intact.
create function academy_private.academy_validate_participant_role()
returns trigger language plpgsql security definer set search_path = '' as $$
declare participant uuid;
begin
  if tg_table_name = 'academy_registrations' then
    participant := new.student_id;
    if tg_op = 'UPDATE' and new.student_id = old.student_id and new.session_id = old.session_id
      and not (old.status = 'cancelled' and new.status = 'registered') then return new; end if;
  else
    participant := new.teacher_id;
    if tg_op = 'UPDATE' and new.teacher_id = old.teacher_id and new.session_id = old.session_id then return new; end if;
  end if;
  if not exists (select 1 from public.academy_profiles p where p.user_id = participant and p.active
      and new.role = any(coalesce(p.roles,array[p.role]))) then
    raise exception 'บัญชีนี้ไม่มีสิทธิในบทบาทที่เลือก';
  end if;
  return new;
end;
$$;
revoke all on function academy_private.academy_validate_participant_role() from public, anon, authenticated;
create trigger academy_registration_participant_role before insert or update on public.academy_registrations
  for each row execute function academy_private.academy_validate_participant_role();
create trigger academy_teacher_participant_role before insert or update on public.academy_session_teachers
  for each row execute function academy_private.academy_validate_participant_role();

alter policy academy_registrations_student_insert on public.academy_registrations with check (
  student_id = auth.uid() and academy_private.academy_has_role('student') and source in ('student','line')
  and exists(select 1 from public.academy_profiles p where p.user_id=auth.uid() and p.registration_completed_at is not null)
  and exists(select 1 from public.academy_sessions s where s.id=session_id and s.status='open' and now()<s.starts_at)
);
alter policy academy_registrations_student_update on public.academy_registrations
  using (student_id = auth.uid() and academy_private.academy_has_role('student'))
  with check (
    student_id = auth.uid() and academy_private.academy_has_role('student')
    and exists(select 1 from public.academy_profiles p where p.user_id=auth.uid() and p.registration_completed_at is not null)
    and exists(select 1 from public.academy_sessions s where s.id=session_id and s.status='open' and now()<s.starts_at)
);

create or replace function public.academy_check_in_teacher(p_session_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not academy_private.academy_is_session_teacher(p_session_id) then raise exception 'teacher is not assigned to this session'; end if;
  update public.academy_session_teachers set checked_at = now()
    where session_id = p_session_id and teacher_id = auth.uid();
end;
$$;

create or replace function public.academy_update_student_skill(p_student_id uuid,p_skill text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not academy_private.academy_is_admin() and not exists (
    select 1 from public.academy_registrations r where r.student_id=p_student_id
      and academy_private.academy_is_session_teacher(r.session_id)
  ) then raise exception 'not authorized'; end if;
  if p_skill not in ('Rookie-','Rookie','BG','N','S','P') then raise exception 'invalid skill'; end if;
  update public.academy_profiles p set skill_level=p_skill,updated_at=now()
    where p.user_id=p_student_id and 'student'=any(coalesce(p.roles,array[p.role]));
end;
$$;

create function public.academy_update_account_roles(p_user_id uuid,p_display_name text,p_roles text[])
returns void language plpgsql security definer set search_path = '' as $$
declare previous public.academy_profiles%rowtype;
begin
  if not academy_private.academy_is_admin() then raise exception 'not authorized'; end if;
  if coalesce(length(trim(p_display_name)),0) not between 1 and 100
     or coalesce(cardinality(p_roles),0) not between 1 and 3 or not p_roles <@ array['student','teacher','admin']::text[]
     or array_position(p_roles,null) is not null
     or cardinality(p_roles) <> (select count(distinct item) from unnest(p_roles) item)
  then raise exception 'กรุณาระบุชื่อและเลือกอย่างน้อยหนึ่งบทบาท'; end if;
  if p_user_id = auth.uid() and not ('admin' = any(p_roles)) then raise exception 'ไม่สามารถถอดสิทธิแอดมินของบัญชีที่กำลังใช้งาน'; end if;
  -- Serialize role changes and recheck after waiting for another admin.
  perform pg_advisory_xact_lock(286104, 1);
  if not academy_private.academy_is_admin() then raise exception 'not authorized'; end if;
  select * into previous from public.academy_profiles where user_id = p_user_id and active for update;
  if not found then raise exception 'ไม่พบบัญชี'; end if;
  update public.academy_profiles set roles = p_roles, display_name = trim(p_display_name), updated_at = now()
    where user_id = p_user_id;
  insert into public.academy_audit_log(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'update_account_roles','profile',p_user_id,
    jsonb_build_object('previous_roles',coalesce(previous.roles,array[previous.role]),'roles',p_roles));
end;
$$;
revoke all on function public.academy_update_account_roles(uuid,text,text[]) from public, anon;
grant execute on function public.academy_update_account_roles(uuid,text,text[]) to authenticated;

create table public.academy_payment_channels (
  id boolean primary key default true check (id),
  bank_name text not null check (length(trim(bank_name)) between 1 and 100),
  account_number text not null check (account_number ~ '^[0-9 -]{6,30}$' and length(regexp_replace(account_number,'[^0-9]','','g')) between 6 and 18),
  account_name text not null check (length(trim(account_name)) between 1 and 150),
  qr_image text check (qr_image is null or (
    length(qr_image) <= 700000 and qr_image ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$')),
  updated_at timestamptz not null default now()
);
alter table public.academy_payment_channels enable row level security;
create policy academy_payment_channels_read on public.academy_payment_channels for select
  to authenticated using (academy_private.academy_role() is not null);
grant select on public.academy_payment_channels to authenticated;
grant all on public.academy_payment_channels to service_role;
create function public.academy_save_payment_channel(p_bank_name text,p_account_number text,p_account_name text,p_qr_image text,p_expected_updated_at timestamptz)
returns public.academy_payment_channels language plpgsql security definer set search_path = '' as $$
declare saved public.academy_payment_channels;
begin
  if not academy_private.academy_is_admin() then raise exception 'not authorized'; end if;
  perform pg_advisory_xact_lock(286104, 2);
  if (select updated_at from public.academy_payment_channels where id) is distinct from p_expected_updated_at then
    raise exception 'ช่องทางชำระเงินถูกแก้ไขแล้ว กรุณาโหลดข้อมูลล่าสุด';
  end if;
  if exists(select 1 from public.academy_payment_channels c
    where c.qr_image is not null and c.qr_image=p_qr_image
      and (c.bank_name,c.account_number,c.account_name) is distinct from
          (trim(p_bank_name),trim(p_account_number),trim(p_account_name))) then
    raise exception 'บัญชีเปลี่ยนแล้ว กรุณาเลือกรูป QR ใหม่หรือนำรูปเดิมออก';
  end if;
  insert into public.academy_payment_channels(id,bank_name,account_number,account_name,qr_image)
  values(true,trim(p_bank_name),trim(p_account_number),trim(p_account_name),p_qr_image)
  on conflict(id) do update set bank_name=excluded.bank_name,account_number=excluded.account_number,
    account_name=excluded.account_name,qr_image=excluded.qr_image,updated_at=clock_timestamp()
  returning * into saved;
  insert into public.academy_audit_log(actor_id,action,entity_type,details)
  values(auth.uid(),'save_payment_channel','payment_channel',jsonb_build_object('has_qr',p_qr_image is not null));
  return saved;
end;
$$;
revoke all on function public.academy_save_payment_channel(text,text,text,text,timestamptz) from public, anon;
grant execute on function public.academy_save_payment_channel(text,text,text,text,timestamptz) to authenticated;
commit;
