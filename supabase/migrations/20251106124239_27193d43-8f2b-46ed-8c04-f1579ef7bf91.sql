-- Allow students to view any class by ID (needed for joining classes)
CREATE POLICY "Students can view classes by ID for joining"
ON public.classes
FOR SELECT
TO authenticated
USING (true);

-- Drop the old restrictive policy for students viewing classes
DROP POLICY IF EXISTS "Students can view enrolled classes" ON public.classes;

-- Allow students to enroll themselves in classes
CREATE POLICY "Students can enroll themselves"
ON public.class_enrollments
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = student_id AND EXISTS (
  SELECT 1 FROM classes WHERE classes.id = class_enrollments.class_id
));