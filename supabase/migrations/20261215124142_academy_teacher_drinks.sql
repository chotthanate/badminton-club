begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create table public.academy_teacher_drinks(
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.academy_sessions(id),
  teacher_id uuid not null references public.academy_profiles(user_id),
  teacher_name text not null,
  product_id uuid not null references public.academy_products(id),
  product_name text not null,
  quantity integer not null check(quantity between 1 and 100),
  unit_price_satang bigint not null check(unit_price_satang>=0),
  recorded_by uuid not null references public.academy_profiles(user_id),
  created_at timestamptz not null default now()
);
create index academy_teacher_drinks_session_idx on public.academy_teacher_drinks(session_id);
alter table public.academy_teacher_drinks enable row level security;
grant select on public.academy_teacher_drinks to authenticated;
grant all on public.academy_teacher_drinks to service_role;
create policy academy_teacher_drinks_admin_read on public.academy_teacher_drinks for select to authenticated
  using ((select academy_private.academy_is_admin()));

create function public.academy_add_teacher_drink(p_session uuid,p_teacher uuid,p_product uuid,p_quantity integer)
returns void language plpgsql security definer set search_path='' as $$
declare v_status text; v_teacher text; v_product public.academy_products%rowtype;
begin
  if not academy_private.academy_is_admin() then raise exception 'not authorized'; end if;
  select status into v_status from public.academy_sessions where id=p_session for update;
  if not found or v_status in ('finalized','cancelled') then raise exception 'คลาสนี้แก้ค่าใช้จ่ายไม่ได้'; end if;
  select display_name into v_teacher from public.academy_profiles
    where user_id=p_teacher and active and 'teacher'=any(coalesce(roles,array[role]));
  if not found then raise exception 'กรุณาเลือกบัญชีผู้สอนที่ใช้งานอยู่'; end if;
  select * into v_product from public.academy_products where id=p_product and active;
  if not found then raise exception 'ไม่พบรายการสินค้า'; end if;
  insert into public.academy_teacher_drinks(session_id,teacher_id,teacher_name,product_id,product_name,quantity,unit_price_satang,recorded_by)
    values(p_session,p_teacher,v_teacher,p_product,v_product.name,p_quantity,v_product.price_satang,auth.uid());
end;
$$;
revoke all on function public.academy_add_teacher_drink(uuid,uuid,uuid,integer) from public, anon;
grant execute on function public.academy_add_teacher_drink(uuid,uuid,uuid,integer) to authenticated;

create or replace function public.academy_finalize_session_billing(p_session_id uuid)
returns table(invoice_id uuid, student_id uuid, total_satang bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_session public.academy_sessions%rowtype;
  v_attendee_count integer;
  v_court_share bigint;
  v_registration record;
  v_invoice_id uuid;
  v_products bigint;
  v_teacher_total bigint;
  v_teacher_share bigint;
begin
  if not academy_private.academy_is_admin() then raise exception 'not authorized'; end if;
  select * into v_session from public.academy_sessions where id = p_session_id for update;
  if not found then raise exception 'session not found'; end if;
  if v_session.status = 'finalized' then
    return query select i.id, i.student_id, i.total_satang from public.academy_invoices i where i.session_id = p_session_id;
    return;
  end if;
  if v_session.status = 'cancelled' then raise exception 'cancelled session cannot be finalized'; end if;
  select count(*) into v_attendee_count from public.academy_attendance a join public.academy_registrations r on r.session_id=a.session_id and r.student_id=a.student_id where a.session_id = p_session_id and a.status = 'present' and r.status='registered';
  if v_attendee_count = 0 then raise exception 'no present students'; end if;
  v_court_share := ceil((v_session.court_cost_satang::numeric / v_attendee_count) / 100) * 100;

  select coalesce(sum(d.quantity * d.unit_price_satang),0) into v_teacher_total
    from public.academy_teacher_drinks d where d.session_id=p_session_id;

  for v_registration in
    select r.student_id, row_number() over (order by r.student_id) as share_order from public.academy_registrations r
    join public.academy_attendance a on a.session_id = r.session_id and a.student_id = r.student_id
    where r.session_id = p_session_id and r.status = 'registered' and a.status = 'present'
  loop
    select coalesce(sum(p.quantity * p.unit_price_satang), 0) into v_products
      from public.academy_purchases p where p.session_id = p_session_id and p.student_id = v_registration.student_id;
    v_teacher_share := v_teacher_total / v_attendee_count +
      case when v_registration.share_order <= v_teacher_total % v_attendee_count then 1 else 0 end;
    insert into public.academy_invoices(session_id, student_id, total_satang)
      values (p_session_id, v_registration.student_id, v_session.service_fee_satang + v_court_share + v_products + v_teacher_share)
      on conflict on constraint academy_invoices_session_id_student_id_key do nothing returning id into v_invoice_id;
    if v_invoice_id is null then raise exception 'billing already exists for a student'; end if;
    insert into public.academy_invoice_items(invoice_id, kind, description, unit_amount_satang)
      values (v_invoice_id, 'service_fee', 'ค่าบริการเรียน', v_session.service_fee_satang),
             (v_invoice_id, 'court_share', 'ส่วนแบ่งค่าสนาม', v_court_share);
    if v_teacher_share > 0 then
      insert into public.academy_invoice_items(invoice_id,kind,description,unit_amount_satang)
      values(v_invoice_id,'product','ส่วนแบ่งค่าน้ำครู',v_teacher_share);
    end if;
    insert into public.academy_invoice_items(invoice_id, kind, description, quantity, unit_amount_satang, source_id)
      select v_invoice_id, 'product', p.product_name_snapshot, p.quantity, p.unit_price_satang, p.id
      from public.academy_purchases p where p.session_id = p_session_id and p.student_id = v_registration.student_id;
  end loop;
  update public.academy_sessions set status = 'finalized', finalized_at = now(), finalized_by = auth.uid(), updated_at = now() where id = p_session_id;
  insert into public.academy_audit_log(actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), 'finalize_billing', 'session', p_session_id, jsonb_build_object('attendees', v_attendee_count, 'court_share_satang', v_court_share, 'teacher_drinks_satang', v_teacher_total));
  return query select i.id, i.student_id, i.total_satang from public.academy_invoices i where i.session_id = p_session_id;
end;
$$;

commit;
