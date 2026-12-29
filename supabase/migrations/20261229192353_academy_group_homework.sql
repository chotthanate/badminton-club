-- Empty KPI lists represent practice, without any score fields.
alter table public.academy_lesson_library drop constraint academy_lesson_library_kpis_check,
 add constraint academy_lesson_library_kpis_check check(jsonb_typeof(kpis)='array');
do $upgrade$
declare def text:=pg_get_functiondef('public.academy_copy_topics(uuid,uuid[])'::regprocedure);
begin
 if strpos(def,'if heading is null or tests is null')=0 then raise exception 'Review copy function'; end if;
 execute replace(def,'if heading is null or tests is null',
  'tests:=coalesce(tests,''[]''::jsonb); if heading is null');
end $upgrade$;

create function public.academy_create_class_topic(p_session uuid,p_title text,p_description text,p_kpis jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare topic uuid;
begin
 insert into public.academy_lesson_library(title,description,kpis)
 values(trim(p_title),p_description,p_kpis) returning id into topic;
 perform public.academy_copy_topics(p_session,array[topic]);
 return topic;
end $$;
revoke all on function public.academy_create_class_topic(uuid,text,text,jsonb) from public,anon;
grant execute on function public.academy_create_class_topic(uuid,text,text,jsonb) to authenticated;

-- Teacher assignments roll back together with the session if any ID is invalid.
alter table public.academy_sessions add column initial_teachers uuid[];
create function academy_private.assign_initial_teachers() returns trigger language plpgsql set search_path='' as $$
begin
 insert into public.academy_session_teachers(session_id,teacher_id)
 select distinct new.id,teacher from unnest(new.initial_teachers) teacher;
 return new;
end $$;
create trigger academy_initial_teachers after insert on public.academy_sessions
 for each row when (cardinality(new.initial_teachers)>0) execute function academy_private.assign_initial_teachers();

-- Keep old feedback intact. Each recipient has independent completion state.
create table public.academy_homework (
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null,
 session_id uuid not null references public.academy_sessions(id),
 student_id uuid not null references public.academy_profiles(user_id),
 improvements text not null check(length(trim(improvements))>0),
 created_by uuid not null default auth.uid() references public.academy_profiles(user_id),
 created_at timestamptz not null default now(),
 homework_completed boolean not null default false,
 unique(assignment_id,student_id)
);
create index academy_homework_student on public.academy_homework(student_id);
create index academy_homework_session on public.academy_homework(session_id);
alter table public.academy_homework enable row level security;
revoke all on public.academy_homework from public,anon,authenticated;
grant select,insert(assignment_id,session_id,student_id,improvements),update(homework_completed)
 on public.academy_homework to authenticated;
create policy homework_read on public.academy_homework for select to authenticated using
 (student_id=(select auth.uid()) or academy_private.academy_can_manage_session(session_id));
create policy homework_assign on public.academy_homework for insert to authenticated with check
 (academy_private.academy_can_manage_session(session_id) and exists(
   select 1 from public.academy_registrations r where r.session_id=academy_homework.session_id
   and r.student_id=academy_homework.student_id and r.status='registered' and r.participation_role='student'));
create policy homework_complete on public.academy_homework for update to authenticated
 using (student_id=(select auth.uid())) with check (student_id=(select auth.uid()));
