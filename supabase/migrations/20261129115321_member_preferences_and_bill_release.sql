-- Add only preference/publication metadata; retain every existing financial value.
set lock_timeout = '3s';
set statement_timeout = '30s';
alter table public.club_members add column avoided_member_ids uuid[] not null default '{}';
alter table public.payments add column member_visible boolean not null default true;
-- Fast metadata default preserves old bills without updating any stored row.
-- New bills default hidden; confirming any old unconfirmed row also hides it.
alter table public.payments alter column member_visible set default false;

create function public.operator_update_member_with_preferences(target_member_id uuid, profile_patch jsonb, avoided_ids uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare target_club_id uuid; result jsonb;
begin
  select club_id into target_club_id from public.club_members where id=target_member_id for no key update;
  if auth.uid() is null or target_club_id is null or not public.is_club_operator(target_club_id) then
    raise exception 'ไม่มีสิทธิ์แก้ไขผู้เล่น';
  end if;
  if exists(select 1 from unnest(coalesce(avoided_ids,'{}'::uuid[])) x(id)
    where x.id is null or x.id=target_member_id or not exists(select 1 from public.club_members m where m.id=x.id and m.club_id=target_club_id and m.role='member')) then
    raise exception 'กรุณาเลือกผู้เล่นอื่นในกลุ่มเดียวกัน';
  end if;
  result := public.operator_update_member_profile(target_member_id, profile_patch);
  update public.club_members set avoided_member_ids=array(select distinct x from unnest(coalesce(avoided_ids,'{}'::uuid[])) x order by x) where id=target_member_id;
  return result || jsonb_build_object('avoided_member_ids',coalesce(avoided_ids,'{}'::uuid[]));
end;
$$;
revoke all on function public.operator_update_member_with_preferences(uuid,jsonb,uuid[]) from public,anon;
grant execute on function public.operator_update_member_with_preferences(uuid,jsonb,uuid[]) to authenticated;

create function public.publish_event_bills(target_event_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare target_club_id uuid; missing_count integer; released_count integer;
begin
  select club_id into target_club_id from public.events where id=target_event_id for no key update;
  if auth.uid() is null or target_club_id is null or not public.is_club_admin(target_club_id) then raise exception 'ไม่มีสิทธิ์ส่งยอดค่าใช้จ่าย'; end if;
  -- Match the current billing screen: active signups, including arrivals not checked yet.
  -- Withdrawn players with a finalized bill still retain that bill and can pay it.
  select count(*) into missing_count from public.signups s join public.club_members m on m.id=s.member_id
    where s.event_id=target_event_id and s.status='coming' and s.removed_at is null and not coalesce(m.payment_exempt,false)
      and not exists(select 1 from public.payments p where p.event_id=target_event_id and p.member_id=s.member_id and p.admin_confirmed_at is not null);
  if missing_count>0 then raise exception 'ยังสรุปยอดไม่ครบ % คน กรุณาสรุปให้ครบก่อนส่งยอด',missing_count; end if;
  update public.payments set member_visible=true where event_id=target_event_id and admin_confirmed_at is not null and not member_visible;
  get diagnostics released_count=row_count;
  if released_count > 0 then
    insert into public.audit_logs(club_id,event_id,actor_id,action,details) values
      (target_club_id,target_event_id,auth.uid(),'ส่งยอดค่าใช้จ่ายให้ผู้เล่น',jsonb_build_object('released_count',released_count));
  end if;
  return released_count;
end;
$$;
revoke all on function public.publish_event_bills(uuid) from public,anon;
grant execute on function public.publish_event_bills(uuid) to authenticated;

-- Changed/reopened bills need another explicit release, while recording cash
-- and reviewing existing slips keep their publication state.
create function public.reset_changed_bill_visibility()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.admin_confirmed_at is null or new.amount is distinct from old.amount
    or new.admin_confirmed_at is distinct from old.admin_confirmed_at then
    new.member_visible := false;
  end if;
  return new;
end;
$$;
create trigger payments_reset_changed_visibility before update on public.payments
for each row execute function public.reset_changed_bill_visibility();
revoke all on function public.reset_changed_bill_visibility() from public,anon,authenticated;

-- Direct student reads must follow the same publication rule as LINE/LIFF.
alter policy "payments_select_self_or_admin" on public.payments
  using ((select public.is_club_admin(club_id)) or (member_visible and admin_confirmed_at is not null and (select public.is_own_member(member_id))));

create or replace function public.load_queue_state(target_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare target_club_id uuid; result jsonb;
begin
  select club_id into target_club_id from public.events where id = target_event_id;
  if target_club_id is null or not public.is_club_operator(target_club_id) then
    raise exception 'ไม่มีสิทธิ์ดูข้อมูลรอบนี้';
  end if;
  select jsonb_build_object(
    'event', (select to_jsonb(e) from public.events e where id = target_event_id),
    'members', coalesce((select jsonb_agg(m order by m.created_at) from (
      select id, display_name, nickname, aliases, role, active, line_user_id, payment_exempt,
        skill_level, playable_skill_levels, allow_lower_level, allow_higher_level, avoided_member_ids, created_at
      from public.club_members where club_id = target_club_id) m), '[]'::jsonb),
    'signups', coalesce((select jsonb_agg(s order by s.created_at) from public.signups s where event_id = target_event_id), '[]'::jsonb),
    'attendance', coalesce((select jsonb_agg(a) from public.attendance a where event_id = target_event_id), '[]'::jsonb),
    'courts', coalesce((select jsonb_agg(c order by c.position, c.created_at) from public.event_courts c where event_id = target_event_id), '[]'::jsonb),
    'queuePlayers', coalesce((select jsonb_agg(p) from public.event_queue_players p where event_id = target_event_id), '[]'::jsonb),
    'queueMatches', coalesce((select jsonb_agg(m order by m.sequence desc) from public.queue_matches m where event_id = target_event_id), '[]'::jsonb),
    'queueMatchPlayers', coalesce((select jsonb_agg(p) from public.queue_match_players p where event_id = target_event_id), '[]'::jsonb)
  ) into result;
  if not public.is_club_admin(target_club_id) then
    -- Preserve the existing staff boundary: operational names/skills/times,
    -- without payment exemptions, LINE identifiers or financial event settings.
    result := result || jsonb_build_object(
      'event', (select jsonb_object_agg(key, value) from jsonb_each(result->'event') where key = any(array['id','club_id','title','event_date','venue','status','starts_at','ends_at','created_at','updated_at'])),
      'members', coalesce((select jsonb_agg(m - array['line_user_id','payment_exempt']) from jsonb_array_elements(result->'members') m where m->>'role' = 'member' and (m->>'active')::boolean), '[]'::jsonb),
      'signups', coalesce((select jsonb_agg(s - 'submitted_by_line_user_id') from jsonb_array_elements(result->'signups') s), '[]'::jsonb),
      'attendance', coalesce((select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(a) where key = any(array['id','club_id','event_id','member_id','arrived','arrived_at','left_at','created_at','updated_at']))) from jsonb_array_elements(result->'attendance') a), '[]'::jsonb)
    );
  end if;
  return result;
end;
$$;
reset lock_timeout;
reset statement_timeout;
