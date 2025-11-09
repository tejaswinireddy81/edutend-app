-- Fix storage policy: Teachers can view student face images for their classes
-- The policy was using c.name (class name) instead of name (storage object path)

DROP POLICY IF EXISTS "Teachers can view student face images for their classes" ON storage.objects;

CREATE POLICY "Teachers can view student face images for their classes"
ON storage.objects 
FOR SELECT
USING (
  bucket_id = 'face-images'
  AND EXISTS (
    SELECT 1 
    FROM class_enrollments ce
    JOIN classes c ON ce.class_id = c.id
    WHERE c.teacher_id = auth.uid()
    AND (ce.student_id)::text = (storage.foldername(name))[1]
  )
);