
-- Fix infinite recursion in classes table RLS policies
-- Drop the problematic ALL policy and create separate policies for each operation

DROP POLICY IF EXISTS "Teachers can manage their own classes" ON classes;
DROP POLICY IF EXISTS "Users can view their classes" ON classes;

-- Teachers can insert their own classes
CREATE POLICY "Teachers can insert classes"
ON classes
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = teacher_id);

-- Teachers can update their own classes
CREATE POLICY "Teachers can update their classes"
ON classes
FOR UPDATE
TO authenticated
USING (auth.uid() = teacher_id)
WITH CHECK (auth.uid() = teacher_id);

-- Teachers can delete their own classes
CREATE POLICY "Teachers can delete their classes"
ON classes
FOR DELETE
TO authenticated
USING (auth.uid() = teacher_id);

-- Teachers can view their own classes
CREATE POLICY "Teachers can view their classes"
ON classes
FOR SELECT
TO authenticated
USING (auth.uid() = teacher_id);

-- Students can view enrolled classes
CREATE POLICY "Students can view enrolled classes"
ON classes
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM class_enrollments
    WHERE class_enrollments.class_id = classes.id
    AND class_enrollments.student_id = auth.uid()
  )
);
