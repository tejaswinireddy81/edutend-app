-- Fix RLS infinite recursion on classes by avoiding mutual references with class_enrollments
-- 1) Create a SECURITY DEFINER helper that checks enrollment without triggering RLS
create or replace function public.is_enrolled(_student_id uuid, _class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.class_enrollments
    where student_id = _student_id
      and class_id = _class_id
  );
$$;

-- 2) Recreate the student SELECT policy on classes to use the helper instead of a subquery
drop policy if exists "Students can view enrolled classes" on public.classes;

create policy "Students can view enrolled classes"
on public.classes
for select
using (public.is_enrolled(auth.uid(), id));