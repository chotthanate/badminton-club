-- A saved total supersedes legacy itemized drinks, including an explicit zero.
create table public.academy_teacher_water_totals (
  session_id uuid primary key references public.academy_sessions(id) on delete cascade,
  amount_satang bigint not null check (amount_satang between 0 and 99999999),
  recorded_by uuid not null references public.academy_profiles(user_id),
  updated_at timestamptz not null default now()
);
alter table public.academy_teacher_water_totals enable row level security;
revoke all on public.academy_teacher_water_totals from public,anon,authenticated;
grant select on public.academy_teacher_water_totals to authenticated;
create policy class_water_read on public.academy_teacher_water_totals for select to authenticated
  using ((select academy_private.academy_is_admin()));

create function public.academy_save_class_costs(p_session_id uuid, p_service_fee_satang bigint,
  p_court_cost_satang bigint, p_teacher_water_satang bigint)
returns void language plpgsql security definer set search_path='' as $$
begin
  -- Existing admin, current date and unlocked session checks run under the same row lock.
  perform public.academy_update_current_session_costs(p_session_id,p_service_fee_satang,p_court_cost_satang);
  insert into public.academy_teacher_water_totals(session_id,amount_satang,recorded_by)
    values(p_session_id,p_teacher_water_satang,auth.uid())
    on conflict(session_id) do update set amount_satang=excluded.amount_satang,
      recorded_by=excluded.recorded_by, updated_at=now();
end;
$$;
revoke all on function public.academy_save_class_costs(uuid,bigint,bigint,bigint) from public,anon;
grant execute on function public.academy_save_class_costs(uuid,bigint,bigint,bigint) to authenticated;

do $upgrade$
declare
  billing text:=pg_get_functiondef('public.academy_finalize_session_billing(uuid)'::regprocedure);
  legacy text:=pg_get_functiondef('public.academy_add_teacher_drink(uuid,uuid,uuid,integer)'::regprocedure);
  marker text:='from public.academy_teacher_drinks d where d.session_id=p_session_id;';
  add_marker text:='insert into public.academy_teacher_drinks(';
begin
  if strpos(billing,marker)=0 or strpos(legacy,add_marker)=0 then raise exception 'Review teacher drink functions'; end if;
  execute replace(billing,marker,marker || '
  v_teacher_total := coalesce((select w.amount_satang from public.academy_teacher_water_totals w where w.session_id=p_session_id),v_teacher_total);');
  execute replace(legacy,add_marker,'if exists(select 1 from public.academy_teacher_water_totals where session_id=p_session) then
    raise exception ''กรุณารีเฟรชและแก้ค่าน้ำผู้สอนในค่าใช้จ่ายของคลาส'';
  end if;
  ' || add_marker);
end;
$upgrade$;
