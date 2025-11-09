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