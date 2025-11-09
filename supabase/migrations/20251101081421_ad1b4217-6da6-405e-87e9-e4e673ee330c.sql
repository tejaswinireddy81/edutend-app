-- Fix 1: Remove role column from profiles table
-- Step 1: Drop the dependent policy first
DROP POLICY IF EXISTS "Users can update their own profile except role" ON public.profiles;

-- Step 2: Make role nullable to allow migration
ALTER TABLE public.profiles ALTER COLUMN role DROP NOT NULL;

-- Step 3: Migrate any existing data to user_roles table
INSERT INTO public.user_roles (user_id, role)
SELECT id, role FROM public.profiles
ON CONFLICT (user_id, role) DO NOTHING;

-- Step 4: Drop the role column
ALTER TABLE public.profiles DROP COLUMN role;

-- Step 5: Create new policy without role check
CREATE POLICY "Users can update their own profile"
ON public.profiles
FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- Fix 2: Correct storage policy to use 'name' instead of 'c.name'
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