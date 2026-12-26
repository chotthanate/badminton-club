create or replace function public.publish_event_bills(target_event_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare target_club_id uuid; missing_count integer; released_count integer;
begin
  select club_id into target_club_id from public.events where id=target_event_id for no key update;
  if auth.uid() is null or target_club_id is null or not public.is_club_admin(target_club_id) then raise exception 'ไม่มีสิทธิ์ส่งยอดค่าใช้จ่าย'; end if;
  select count(*) into missing_count
  from public.signups s
  join public.club_members m on m.id=s.member_id
  join public.events e on e.id=s.event_id
  join public.attendance a on a.event_id=s.event_id and a.member_id=s.member_id and a.arrived
  where s.event_id=target_event_id and s.status='coming' and s.removed_at is null
    and not coalesce(m.payment_exempt,false)
    and (e.billing_model <> 'per_round'
      or exists (select 1 from public.queue_matches q join public.queue_match_players qp on qp.match_id=q.id
                 where q.event_id=s.event_id and q.status='completed' and qp.member_id=s.member_id)
      or exists (select 1 from public.member_extra_charges x where x.event_id=s.event_id
                 and x.member_id=s.member_id and x.unit_price*x.quantity>0)
      or exists (select 1 from public.per_round_snapshot_allocations x where x.event_id=s.event_id
                 and x.member_id=s.member_id and x.round_units>0))
    and not exists(select 1 from public.payments p where p.event_id=target_event_id and p.member_id=s.member_id and p.admin_confirmed_at is not null);
  if missing_count>0 then raise exception 'ยังสรุปยอดไม่ครบ % คน กรุณาสรุปให้ครบก่อนส่งยอด',missing_count; end if;
  update public.payments p set member_visible=true
  where p.event_id=target_event_id and p.admin_confirmed_at is not null and not p.member_visible
    and (p.paid_at is not null or exists (select 1 from public.attendance a
         where a.event_id=p.event_id and a.member_id=p.member_id and a.arrived));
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

-- Preserve the installed locking and authorization rules. The departing
-- player is checked in by this RPC itself after it allocates the snapshot.
do $upgrade$
declare
  body text := pg_get_functiondef('public.snapshot_per_round_departure(uuid,uuid,time,integer)'::regprocedure);
  old_count text := 'select count(*), coalesce(count(*) * 4, 0)
    into match_count, total_units
    from public.per_round_snapshot_matches snapshot_match
    where snapshot_match.snapshot_id = snapshot_row.id;';
  old_group text := 'where snapshot_match.snapshot_id = snapshot_row.id
        group by player.member_id';
  eligible text := ' and (player.member_id = target_member_id or exists (
          select 1 from public.attendance a where a.event_id = target_event_id
          and a.member_id = player.member_id and a.arrived))';
begin
  if strpos(body, old_count)=0 or strpos(body, old_group)=0 then
    raise exception 'Review departure snapshot definition before upgrade';
  end if;
  body := replace(body, old_count, 'select count(distinct snapshot_match.match_id), count(*)
    into match_count, total_units
    from public.per_round_snapshot_matches snapshot_match
    join public.queue_match_players player on player.match_id = snapshot_match.match_id
    where snapshot_match.snapshot_id = snapshot_row.id' || eligible || ';');
  execute replace(body, old_group, 'where snapshot_match.snapshot_id = snapshot_row.id' || eligible || '
        group by player.member_id');
end;
$upgrade$;
