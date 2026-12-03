begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
alter table public.academy_profiles add column skill_level text not null default 'Rookie-';
alter table public.academy_profiles add column registration_completed_at timestamptz;
alter table public.academy_registrations add column arrival_time time;
alter table public.academy_attendance add column attended_minutes integer check(attended_minutes between 0 and 1440);
alter table public.academy_feedback add column homework_completed boolean not null default false;

create function private.academy_can_view_student(p_student_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select (p_student_id=auth.uid() and private.academy_role() is not null) or private.academy_is_admin() or (private.academy_role()='teacher' and exists(
 select 1 from public.academy_registrations r join public.academy_session_teachers t on t.session_id=r.session_id where r.student_id=p_student_id and t.teacher_id=auth.uid()));
$$;
revoke all on function private.academy_can_view_student(uuid) from public,anon;
grant execute on function private.academy_can_view_student(uuid) to authenticated;
create table public.academy_student_details(
 student_id uuid primary key references public.academy_profiles(user_id) on delete cascade,
 full_name text not null,
 age integer not null check(age between 1 and 120),
 gender text not null check(gender in ('ชาย','หญิง','LGBTQ+')),
 phone text not null check(length(phone) between 8 and 20),
 blood_group text not null check(blood_group in ('A','B','AB','O','ไม่ทราบ','ไม่ระบุ')),
 emergency_name text not null,
 emergency_phone text not null check(length(emergency_phone) between 8 and 20),
 emergency_relationship text not null,
 updated_at timestamptz not null default now()
);
alter table public.academy_student_details enable row level security;
create policy academy_student_details_scoped on public.academy_student_details for select to authenticated using(private.academy_can_view_student(student_id));
grant select on public.academy_student_details to authenticated;

create function public.academy_save_registration(p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v_id uuid:=auth.uid();v_username text:=lower(trim(p_data->>'username'));v_nickname text:=trim(p_data->>'nickname');
begin
 if v_id is null or private.academy_role() is null then raise exception 'not authorized'; end if;
 if v_username !~ '^[a-z0-9._-]{3,40}$' or coalesce(v_nickname,'')='' or coalesce(trim(p_data->>'fullName'),'')='' or coalesce(trim(p_data->>'emergencyName'),'')='' or coalesce(trim(p_data->>'emergencyRelationship'),'')='' then raise exception 'กรุณากรอกข้อมูลให้ครบ'; end if;
 update public.academy_profiles set username=v_username,display_name=v_nickname,registration_completed_at=coalesce(registration_completed_at,now()),updated_at=now() where user_id=v_id;
 insert into public.academy_student_details(student_id,full_name,age,gender,phone,blood_group,emergency_name,emergency_phone,emergency_relationship)
 values(v_id,trim(p_data->>'fullName'),(p_data->>'age')::int,p_data->>'gender',trim(p_data->>'phone'),p_data->>'bloodGroup',trim(p_data->>'emergencyName'),trim(p_data->>'emergencyPhone'),trim(p_data->>'emergencyRelationship'))
 on conflict(student_id) do update set full_name=excluded.full_name,age=excluded.age,gender=excluded.gender,phone=excluded.phone,blood_group=excluded.blood_group,emergency_name=excluded.emergency_name,emergency_phone=excluded.emergency_phone,emergency_relationship=excluded.emergency_relationship,updated_at=now();
end;
$$;
revoke all on function public.academy_save_registration(jsonb) from public,anon;
grant execute on function public.academy_save_registration(jsonb) to authenticated;

create function public.academy_update_student_skill(p_student_id uuid,p_skill text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.academy_is_admin() and (private.academy_role() is distinct from 'teacher' or not exists(select 1 from public.academy_registrations r join public.academy_session_teachers t on t.session_id=r.session_id where r.student_id=p_student_id and t.teacher_id=auth.uid())) then raise exception 'not authorized'; end if;
 if p_skill not in ('Rookie-','Rookie','BG','N','S','P') then raise exception 'invalid skill'; end if;
 update public.academy_profiles set skill_level=p_skill,updated_at=now() where user_id=p_student_id and role='student';
end;
$$;
revoke all on function public.academy_update_student_skill(uuid,text) from public,anon;
grant execute on function public.academy_update_student_skill(uuid,text) to authenticated;

create function public.academy_complete_homework(p_feedback_id uuid,p_completed boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.academy_feedback set homework_completed=p_completed,updated_at=now() where id=p_feedback_id and student_id=auth.uid();
 if not found then raise exception 'not authorized'; end if;
end;
$$;
revoke all on function public.academy_complete_homework(uuid,boolean) from public,anon;
grant execute on function public.academy_complete_homework(uuid,boolean) to authenticated;

create function public.academy_validate_arrival()
returns trigger language plpgsql set search_path='' as $$
declare v_start timestamptz;v_end timestamptz;v_at timestamptz;
begin
 if new.arrival_time is null then return new; end if;
 select starts_at,ends_at into v_start,v_end from public.academy_sessions where id=new.session_id;
 v_at:=(((v_start at time zone 'Asia/Bangkok')::date+new.arrival_time) at time zone 'Asia/Bangkok');
 if v_at<v_start then v_at:=v_at+interval '1 day'; end if;
 if v_at<v_start or v_at>=v_end then raise exception 'เวลาที่มาอยู่นอกช่วงคลาส'; end if;
 return new;
end;
$$;
create trigger academy_registration_arrival before insert or update on public.academy_registrations for each row execute function public.academy_validate_arrival();
revoke all on function public.academy_validate_arrival() from public,anon,authenticated;

create table public.academy_fund_entries(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('tuition','tuition_reversal','deposit','withdrawal')),
 amount_satang bigint not null check(amount_satang<>0),
 description text not null check(length(trim(description)) between 1 and 500),
 source_invoice_id uuid references public.academy_invoices(id),
 created_by uuid default auth.uid() references public.academy_profiles(user_id),
 created_at timestamptz not null default now(),
 check((kind in ('tuition','deposit') and amount_satang>0) or (kind in ('tuition_reversal','withdrawal') and amount_satang<0))
);
alter table public.academy_fund_entries enable row level security;
create policy academy_fund_admin_read on public.academy_fund_entries for select to authenticated using(private.academy_is_admin());
grant select on public.academy_fund_entries to authenticated;
create function public.academy_record_fund_movement(p_kind text,p_amount_satang bigint,p_description text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not private.academy_is_admin() then raise exception 'not authorized'; end if;
 if p_kind not in ('deposit','withdrawal') or p_amount_satang<=0 then raise exception 'invalid movement'; end if;
 insert into public.academy_fund_entries(kind,amount_satang,description) values(p_kind,case when p_kind='withdrawal' then -p_amount_satang else p_amount_satang end,trim(p_description)) returning id into result;
 return result;
end;
$$;
revoke all on function public.academy_record_fund_movement(text,bigint,text) from public,anon;
grant execute on function public.academy_record_fund_movement(text,bigint,text) to authenticated;
create function public.academy_capture_paid_tuition()
returns trigger language plpgsql security definer set search_path='' as $$
declare fee bigint;
begin
 if (new.status='paid')=(old.status='paid') then return new; end if;
 select least(new.total_satang,coalesce(sum(total_satang),0)) into fee from public.academy_invoice_items where invoice_id=new.id and kind='service_fee';
 if fee>0 then insert into public.academy_fund_entries(kind,amount_satang,description,source_invoice_id,created_by)
 values(case when new.status='paid' then 'tuition' else 'tuition_reversal' end,case when new.status='paid' then fee else -fee end,case when new.status='paid' then 'รับค่าเรียน' else 'ยกเลิกรับค่าเรียน' end,new.id,auth.uid()); end if;
 return new;
end;
$$;
-- A receipt includes court and products; only its tuition snapshot enters this fund.
create trigger academy_tuition_to_fund after update of status on public.academy_invoices for each row execute function public.academy_capture_paid_tuition();
revoke all on function public.academy_capture_paid_tuition() from public,anon,authenticated;

alter table public.academy_payments add column ocr_text text;
alter table public.academy_payments add column ocr_amount_satang bigint;
alter table public.academy_payments add column ocr_confidence numeric;
alter table public.academy_payments add column image_hash text;
create unique index academy_unique_slip_hash on public.academy_payments(image_hash) where image_hash is not null and status<>'rejected';

create or replace function public.academy_submit_payment(p_invoice_ids uuid[],p_slip_path text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;v_total bigint;v_count integer;
begin
 if auth.uid() is null or private.academy_role() is null or coalesce(array_length(p_invoice_ids,1),0) not between 1 and 60 then raise exception 'invalid request'; end if;
 if split_part(p_slip_path,'/',1)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='academy-payment-slips' and name=p_slip_path) then raise exception 'invalid slip path'; end if;
 perform 1 from public.academy_invoices where id=any(p_invoice_ids) order by id for update;
 select count(*),sum(total_satang) into v_count,v_total from public.academy_invoices where id=any(p_invoice_ids) and status='unpaid';
 if v_count<>array_length(p_invoice_ids,1) then raise exception 'invoice unavailable'; end if;
 if exists(select 1 from public.academy_payment_allocations where invoice_id=any(p_invoice_ids)) then raise exception 'invoice already submitted'; end if;
 insert into public.academy_payments(payer_id,amount_satang,method,slip_path) values(auth.uid(),v_total,'slip',p_slip_path) returning id into result;
 insert into public.academy_payment_allocations(payment_id,invoice_id,amount_satang) select result,id,total_satang from public.academy_invoices where id=any(p_invoice_ids);
 update public.academy_invoices set status='slip_pending' where id=any(p_invoice_ids);
 return result;
end;
$$;

create function public.academy_attach_payment_ocr(p_payment_id uuid,p_ocr jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.academy_payments set ocr_text=left(p_ocr->>'text',12000),ocr_amount_satang=(p_ocr->>'amountSatang')::bigint,ocr_confidence=(p_ocr->>'confidence')::numeric,image_hash=case when p_ocr->>'hash' ~ '^[a-f0-9]{64}$' then p_ocr->>'hash' else null end,slip_reference=left(p_ocr->>'reference',100)
 where id=p_payment_id and payer_id=auth.uid() and status='slip_pending';
 if not found then raise exception 'not authorized'; end if;
 -- OCR helps review; it never proves a bank transfer on its own.
end;
$$;
revoke all on function public.academy_attach_payment_ocr(uuid,jsonb) from public,anon;
grant execute on function public.academy_attach_payment_ocr(uuid,jsonb) to authenticated;

create or replace function public.academy_list_payable_invoices()
returns table(invoice_id uuid,student_id uuid,student_name text,session_id uuid,session_date date,total_satang bigint,status text,details text)
language sql stable security definer set search_path='' as $$
 select i.id,i.student_id,p.display_name,i.session_id,s.session_date,i.total_satang,i.status,coalesce(string_agg(ii.description,' · ' order by ii.kind,ii.description),'')
 from public.academy_invoices i join public.academy_profiles p on p.user_id=i.student_id and p.active join public.academy_sessions s on s.id=i.session_id left join public.academy_invoice_items ii on ii.invoice_id=i.id
 where private.academy_role() is not null and i.status in ('unpaid','slip_pending','manual_review')
 group by i.id,p.display_name,s.session_date order by p.display_name,s.session_date;
$$;
create function public.academy_submit_payment_with_ocr(p_invoice_ids uuid[],p_slip_path text,p_ocr jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 result:=public.academy_submit_payment(p_invoice_ids,p_slip_path);
 perform public.academy_attach_payment_ocr(result,p_ocr);
 return result;
end;
$$;
revoke all on function public.academy_submit_payment(uuid[],text) from authenticated;
revoke all on function public.academy_submit_payment_with_ocr(uuid[],text,jsonb) from public,anon;
grant execute on function public.academy_submit_payment_with_ocr(uuid[],text,jsonb) to authenticated;
alter policy academy_registrations_student_insert on public.academy_registrations with check (
 student_id=auth.uid() and source in ('student','line') and exists(select 1 from public.academy_profiles p where p.user_id=auth.uid() and p.active and p.registration_completed_at is not null)
 and exists(select 1 from public.academy_sessions s where s.id=session_id and s.status='open' and now()<s.starts_at)
);
alter policy academy_registrations_student_update on public.academy_registrations with check (
 student_id=auth.uid() and exists(select 1 from public.academy_profiles p where p.user_id=auth.uid() and p.active and p.registration_completed_at is not null)
 and exists(select 1 from public.academy_sessions s where s.id=session_id and s.status='open' and now()<s.starts_at)
);

commit;
