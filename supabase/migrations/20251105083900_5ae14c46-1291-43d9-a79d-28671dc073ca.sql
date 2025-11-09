-- Fix 1: Enforce session expiration at database level
-- Drop the existing policy that doesn't check expiration
DROP POLICY IF EXISTS "Students can view active sessions for enrolled classes" ON attendance_sessions;

-- Create new policy that enforces time-based expiration
CREATE POLICY "Students can view unexpired active sessions"
ON attendance_sessions FOR SELECT
USING (
  is_active = true
  AND (start_time + (duration_minutes || ' minutes')::INTERVAL) > NOW()
  AND EXISTS (
    SELECT 1 FROM class_enrollments
    WHERE class_id = attendance_sessions.class_id 
      AND student_id = auth.uid()
  )
);

-- Fix 2: Restrict face image access to only teachers of enrolled students
-- Drop the overly permissive policy
DROP POLICY IF EXISTS "Teachers can view student face images for their classes" ON storage.objects;

-- Create restrictive policy that checks actual enrollment
CREATE POLICY "Teachers can view face images of enrolled students"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'face-images'
  AND get_user_role(auth.uid()) = 'teacher'
  AND EXISTS (
    SELECT 1 FROM classes c
    JOIN class_enrollments ce ON c.id = ce.class_id
    WHERE c.teacher_id = auth.uid()
      AND (storage.foldername(name))[1] = ce.student_id::text
  )
);