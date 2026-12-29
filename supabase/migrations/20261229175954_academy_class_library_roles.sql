create table public.academy_lesson_library (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title))>0),
 description text not null default '',
 kpis jsonb not null check(jsonb_typeof(kpis)='array' and jsonb_array_length(kpis)>0),
 created_by uuid not null default auth.uid() references public.academy_profiles(user_id)
);
alter table public.academy_lesson_library enable row level security;
revoke all on public.academy_lesson_library from public,anon,authenticated;
grant select,insert(title,description,kpis) on public.academy_lesson_library to authenticated;
create policy lesson_staff on public.academy_lesson_library to authenticated
 using ((select academy_private.academy_has_role('teacher')) or (select academy_private.academy_is_admin()));

alter table public.academy_sessions add column initial_topics uuid[];
alter table public.academy_lesson_topics add column source_topic uuid;
create unique index academy_topic_once on public.academy_lesson_topics(session_id,source_topic) where source_topic is not null;

-- Invoker keeps existing session, topic and KPI policies for both source and destination.
create function public.academy_copy_topics(p_session uuid,p_topics uuid[])
returns void language plpgsql security invoker set search_path='' as $$
declare src uuid; topic uuid; heading text; detail text; tests jsonb;
begin
 if not academy_private.academy_can_manage_session(p_session) or not exists(
   select 1 from public.academy_sessions where id=p_session and status not in ('cancelled','finalized')
 ) then raise exception 'ไม่สามารถเพิ่มเนื้อหาในคลาสนี้'; end if;
 foreach src in array p_topics loop
   select title,description,kpis into heading,detail,tests from public.academy_lesson_library where id=src;
   if not found then
    select t.title,t.description,(select jsonb_agg(jsonb_build_object('name',k.name,'maximum',k.maximum_score)
      order by k.display_order,k.id) from public.academy_kpis k where k.lesson_topic_id=t.id)
      into heading,detail,tests from public.academy_lesson_topics t where t.id=src and t.session_id<>p_session and t.source_topic is null;
   end if;
   if heading is null or tests is null then raise exception 'ไม่พบหัวข้อหรือเกณฑ์คะแนน'; end if;
   insert into public.academy_lesson_topics(session_id,title,description,source_topic,display_order)
    values(p_session,heading,detail,src,(select count(*) from public.academy_lesson_topics where session_id=p_session))
    returning id into topic;
   insert into public.academy_kpis(lesson_topic_id,name,maximum_score,display_order)
    select topic,nullif(trim(item->>'name'),''),(item->>'maximum')::numeric,ord-1
    from jsonb_array_elements(tests) with ordinality a(item,ord);
 end loop;
end $$;
revoke all on function public.academy_copy_topics(uuid,uuid[]) from public,anon;
grant execute on function public.academy_copy_topics(uuid,uuid[]) to authenticated;
create function academy_private.copy_initial_topics() returns trigger language plpgsql set search_path='' as $$
begin
 perform public.academy_copy_topics(new.id,new.initial_topics);
 return new;
end $$;
create trigger academy_initial_topics after insert on public.academy_sessions
 for each row when (cardinality(new.initial_topics)>0) execute function academy_private.copy_initial_topics();

-- Participation never grants teaching permissions. Freeze eligibility at registration.
alter table public.academy_registrations
 add column participation_role text not null default 'student' check(participation_role in ('student','teacher')),
 add column tuition_waived boolean not null default false;
create function academy_private.registration_pricing() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if old.session_id<>new.session_id or old.student_id<>new.student_id then raise exception 'ไม่สามารถเปลี่ยนเจ้าของการลงชื่อ'; end if;
   if not (old.status='cancelled' and new.status='registered') then
     if new.participation_role<>old.participation_role then raise exception 'กรุณายกเลิกก่อนเปลี่ยนบทบาท'; end if;
     new.tuition_waived:=old.tuition_waived;
     return new;
   end if;
 end if;
 select exists(select 1 from public.academy_profiles where user_id=new.student_id and active
   and coalesce(roles,array[role]) @> array['teacher','student']) into new.tuition_waived;
 if new.participation_role='teacher' and not new.tuition_waived then raise exception 'ไม่มีสิทธิลงชื่อผู้สอน'; end if;
 return new;
end $$;
create trigger academy_registration_pricing before insert or update on public.academy_registrations
 for each row execute function academy_private.registration_pricing();

do $upgrade$
declare f text:=pg_get_functiondef('public.academy_finalize_session_billing(uuid)'::regprocedure);
begin
 if strpos(f,'select r.student_id, row_number()')=0 or strpos(f,'r.status=''registered'';')=0
  or strpos(f,'r.status = ''registered'' and a.status')=0 or array_length(string_to_array(f,'v_session.service_fee_satang'),1)<>3
 then raise exception 'Review billing definition'; end if;
 f:=replace(f,'r.status=''registered'';','r.status=''registered'' and r.participation_role=''student'';');
 f:=replace(f,'r.status = ''registered'' and a.status','r.status = ''registered'' and r.participation_role=''student'' and a.status');
 f:=replace(f,'select r.student_id, row_number()','select r.student_id, r.tuition_waived, row_number()');
 execute replace(f,'v_session.service_fee_satang','(case when v_registration.tuition_waived then 0 else v_session.service_fee_satang end)');
end $upgrade$;
