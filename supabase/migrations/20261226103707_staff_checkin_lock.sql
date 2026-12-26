create or replace function public.load_staff_dashboard(target_club_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare target_event_id uuid; state jsonb;
begin
  if not public.is_club_operator(target_club_id) then raise exception 'ไม่มีสิทธิ์เปิดหน้าปฏิบัติงาน'; end if;
  select id into target_event_id from public.events where club_id=target_club_id and status in ('open','closed')
    order by (status='open') desc,event_date desc,created_at desc limit 1;
  if target_event_id is null then return jsonb_build_object('event',null); end if;
  -- Staff only need to know whether a check-in can be undone.
  state := public.load_queue_state(target_event_id);
  return jsonb_set(state, '{attendance}', coalesce((
    select jsonb_agg(a.item || jsonb_build_object('checkin_locked',exists(
      select 1 from public.payments p
      where p.event_id=target_event_id and p.member_id=(a.item->>'member_id')::uuid
        and (p.admin_confirmed_at is not null or p.paid_at is not null)
    )) order by a.idx)
    from jsonb_array_elements(state->'attendance') with ordinality a(item,idx)
  ),'[]'::jsonb));
end;
$$;

create or replace function public.operator_update_attendance(target_event_id uuid,target_member_id uuid,next_arrived boolean,next_arrived_at time,next_left_at time)
returns void language plpgsql security definer set search_path = '' as $$
declare target_club_id uuid;
begin
  select club_id into target_club_id from public.events where id=target_event_id;
  if not public.can_operate_current_event(target_event_id) then raise exception 'ไม่มีสิทธิ์เช็กชื่อในรอบนี้'; end if;
  perform 1 from public.attendance where event_id=target_event_id and member_id=target_member_id for update nowait;
  perform 1 from public.signups where event_id=target_event_id and member_id=target_member_id and status='coming' and removed_at is null for share nowait;
  if not found then raise exception 'ไม่พบผู้เล่นที่ยังอยู่ในรอบนี้'; end if;
  if not next_arrived and exists (
    select 1 from public.payments p
    where p.event_id=target_event_id and p.member_id=target_member_id
      and (p.admin_confirmed_at is not null or p.paid_at is not null)
  ) then raise exception 'สรุปยอดแล้ว ไม่สามารถยกเลิกเช็กชื่อได้'; end if;
  if (not next_arrived or next_left_at is not null) and exists(select 1 from public.queue_match_players p join public.queue_matches m on m.id=p.match_id
    where p.event_id=target_event_id and p.member_id=target_member_id and m.status='playing') then raise exception 'กรุณาจบเกมในสนามก่อนบันทึกว่าผู้เล่นกลับแล้ว'; end if;
  insert into public.attendance(club_id,event_id,member_id,arrived,arrived_at,left_at)
    values(target_club_id,target_event_id,target_member_id,next_arrived,case when next_arrived then next_arrived_at end,case when next_arrived then next_left_at end)
    on conflict(event_id,member_id) do update set arrived=excluded.arrived,arrived_at=excluded.arrived_at,left_at=excluded.left_at;
  insert into public.audit_logs(club_id,event_id,actor_id,action,details) values
    (target_club_id,target_event_id,auth.uid(),'แก้เวลาเข้าออกของผู้เล่น',jsonb_build_object('member_id',target_member_id,'arrived_at',next_arrived_at,'left_at',next_left_at));
exception when lock_not_available then raise exception 'ข้อมูลผู้เล่นกำลังบันทึก กรุณารอแล้วลองอีกครั้ง';
end;
$$;
