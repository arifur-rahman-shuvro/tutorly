-- Phase 5: question bank (teacher-only) and homework marks / rubric / late tracking.

create table public.bank_questions (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(body) between 1 and 4000),
  statements text[] not null default '{}' check (coalesce(array_length(statements, 1), 0) <= 8),
  options text[] not null check (array_length(options, 1) between 2 and 8),
  correct int not null check (correct >= 0),
  marks numeric(6,2) not null default 1 check (marks > 0),
  explanation text,
  label_style text not null default 'en' check (label_style in ('en', 'bn')),
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  subject text,
  chapter text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  check (correct < array_length(options, 1))
);
create index bank_questions_subject_idx on public.bank_questions (subject);
create index bank_questions_difficulty_idx on public.bank_questions (difficulty);
alter table public.bank_questions enable row level security;
create policy teacher_all on public.bank_questions for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

alter table public.homework
  add column max_marks numeric(6,2) check (max_marks is null or max_marks > 0),
  add column rubric jsonb not null default '[]'::jsonb check (jsonb_typeof(rubric) = 'array' and jsonb_array_length(rubric) <= 12),
  add column allow_late boolean not null default false;

alter table public.homework_submissions
  add column marks numeric(6,2) check (marks is null or marks >= 0),
  add column rubric_scores jsonb check (rubric_scores is null or jsonb_typeof(rubric_scores) = 'array'),
  add column is_late boolean not null default false;

-- Same as before, plus: late submissions are accepted only when the homework allows them, and are flagged.
create or replace function public.submit_homework(p_homework uuid, p_body text, p_images text[], p_drive_url text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h public.homework; uid uuid := auth.uid(); v_last public.homework_submissions; v_id uuid; v_late boolean;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into h from public.homework where id = p_homework;
  if not found or not public.assigned_to_me(p_homework => p_homework) then raise exception 'not_allowed'; end if;
  v_late := h.deadline is not null and now() > h.deadline;
  if v_late and not h.allow_late then raise exception 'deadline_passed'; end if;
  if coalesce(trim(p_body), '') = '' and coalesce(array_length(p_images, 1), 0) = 0 and coalesce(trim(p_drive_url), '') = '' then
    raise exception 'empty_submission';
  end if;
  if not h.allow_images and coalesce(array_length(p_images, 1), 0) > 0 then raise exception 'images_not_allowed'; end if;
  if coalesce(array_length(p_images, 1), 0) > 0 and exists (
       select 1 from unnest(p_images) x where split_part(x, '/', 1) <> uid::text) then
    raise exception 'bad_image_path';
  end if;

  select * into v_last from public.homework_submissions where homework_id = p_homework and student_id = uid
   order by attempt_no desc limit 1;
  if found and not h.allow_resubmit then raise exception 'resubmit_not_allowed'; end if;

  insert into public.homework_submissions (homework_id, student_id, attempt_no, body, image_paths, drive_url, is_late)
  values (p_homework, uid, coalesce(v_last.attempt_no, 0) + 1, nullif(trim(p_body), ''), coalesce(p_images, '{}'),
          nullif(trim(p_drive_url), ''), v_late)
  returning id into v_id;
  return v_id;
end $$;
