begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
alter table public.academy_student_details
 add column birth_date date,
 add column blood_group_other text,
 add column emergency_phone_2 text,
 add column emergency_relationship_2 text,
 alter column emergency_name set default '';
alter table public.academy_student_details drop constraint academy_student_details_blood_group_check;
alter table public.academy_student_details add constraint academy_student_details_blood_group_check check(blood_group in ('A','B','AB','O','ไม่ทราบ','ไม่ระบุ','อื่นๆ'));
alter table public.academy_student_details add constraint academy_details_other_blood check(blood_group<>'อื่นๆ' or coalesce(length(trim(blood_group_other)),0) between 1 and 80);
alter table public.academy_student_details add constraint academy_details_emergency_two check(
 (emergency_phone_2 is null and emergency_relationship_2 is null) or
 (emergency_phone_2 is not null and emergency_relationship_2 is not null and length(emergency_phone_2) between 8 and 20 and length(trim(emergency_relationship_2)) between 1 and 100));
create or replace function public.academy_save_registration(p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v_id uuid:=auth.uid();v_nickname text:=trim(p_data->>'nickname');v_birth date;v_age integer;
begin
 if v_id is null or academy_private.academy_role() is null then raise exception 'not authorized'; end if;
 if coalesce(v_nickname,'')='' or coalesce(trim(p_data->>'fullName'),'')='' or coalesce(trim(p_data->>'emergencyRelationship'),'')='' then raise exception 'กรุณากรอกข้อมูลให้ครบ'; end if;
 v_birth:=nullif(p_data->>'birthDate','')::date;
 if v_birth is null then raise exception 'กรุณาระบุวันเกิด'; end if;
 v_age:=extract(year from age((now() at time zone 'Asia/Bangkok')::date,v_birth));
 if v_birth>(now() at time zone 'Asia/Bangkok')::date or v_age not between 1 and 120 then raise exception 'วันเกิดไม่ถูกต้อง'; end if;
 update public.academy_profiles set display_name=v_nickname,registration_completed_at=coalesce(registration_completed_at,now()),updated_at=now() where user_id=v_id;
 insert into public.academy_student_details(student_id,full_name,age,birth_date,gender,phone,blood_group,blood_group_other,emergency_phone,emergency_relationship,emergency_phone_2,emergency_relationship_2)
 values(v_id,trim(p_data->>'fullName'),v_age,v_birth,p_data->>'gender',trim(p_data->>'phone'),p_data->>'bloodGroup',nullif(trim(p_data->>'bloodGroupOther'),''),trim(p_data->>'emergencyPhone'),trim(p_data->>'emergencyRelationship'),nullif(trim(p_data->>'emergencyPhone2'),''),nullif(trim(p_data->>'emergencyRelationship2'),''))
 on conflict(student_id) do update set full_name=excluded.full_name,age=excluded.age,birth_date=excluded.birth_date,gender=excluded.gender,phone=excluded.phone,blood_group=excluded.blood_group,blood_group_other=excluded.blood_group_other,emergency_phone=excluded.emergency_phone,emergency_relationship=excluded.emergency_relationship,emergency_phone_2=excluded.emergency_phone_2,emergency_relationship_2=excluded.emergency_relationship_2,updated_at=now();
end;
$$;
-- Username may be changed only by its owner; role, internal email and history stay intact.
create function public.academy_save_account_username(p_username text)
returns void language plpgsql security definer set search_path='' as $$
declare v_username text:=lower(trim(p_username));
begin
 if auth.uid() is null or academy_private.academy_role() is null then raise exception 'not authorized'; end if;
 if v_username is null or v_username !~ '^[a-z0-9._-]{3,40}$' then raise exception 'invalid username'; end if;
 update public.academy_profiles set username=v_username,updated_at=now() where user_id=auth.uid();
end;
$$;
revoke all on function public.academy_save_account_username(text) from public,anon;
grant execute on function public.academy_save_account_username(text) to authenticated;
commit;
