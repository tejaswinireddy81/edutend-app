-- Create class_enrollments table to track student enrollment
CREATE TABLE public.class_enrollments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(class_id, student_id)
);

-- Enable RLS on class_enrollments
ALTER TABLE public.class_enrollments ENABLE ROW LEVEL SECURITY;

-- Students can view their own enrollments
CREATE POLICY "Students can view their own enrollments"
ON public.class_enrollments
FOR SELECT
USING (auth.uid() = student_id);

-- Teachers can view enrollments for their classes
CREATE POLICY "Teachers can view enrollments for their classes"
ON public.class_enrollments
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.classes
    WHERE classes.id = class_enrollments.class_id
    AND classes.teacher_id = auth.uid()
  )
);

-- Teachers can manage enrollments for their classes
CREATE POLICY "Teachers can insert enrollments for their classes"
ON public.class_enrollments
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.classes
    WHERE classes.id = class_enrollments.class_id
    AND classes.teacher_id = auth.uid()
  )
);

CREATE POLICY "Teachers can delete enrollments for their classes"
ON public.class_enrollments
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.classes
    WHERE classes.id = class_enrollments.class_id
    AND classes.teacher_id = auth.uid()
  )
);

-- Drop the old attendance marking policy
DROP POLICY IF EXISTS "Students can mark their own attendance" ON public.attendance_records;

-- Create new policy with enrollment verification
CREATE POLICY "Students can mark their own attendance"
ON public.attendance_records
FOR INSERT
WITH CHECK (
  auth.uid() = student_id 
  AND EXISTS (
    SELECT 1 
    FROM attendance_sessions s 
    JOIN class_enrollments e ON s.class_id = e.class_id 
    WHERE s.id = session_id 
    AND e.student_id = auth.uid()
  )
);