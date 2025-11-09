-- Fix Critical Security Issues

-- 1. CREATE USER ROLES TABLE (Privilege Escalation Fix)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role user_role NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Users can view their own roles only
CREATE POLICY "Users can view their own roles"
ON public.user_roles
FOR SELECT
USING (auth.uid() = user_id);

-- Create security definer function to check roles
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM user_roles WHERE user_id = _user_id LIMIT 1;
$$;

-- 2. UPDATE TRIGGER TO USE NEW USER_ROLES TABLE
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Always create user as student by default
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'student');
  
  -- Create profile without role (role now in user_roles table)
  INSERT INTO public.profiles (id, email, full_name, institution)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'institution', '')
  );
  RETURN NEW;
END;
$$;

-- Prevent users from updating their role in profiles table
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;

CREATE POLICY "Users can update their own profile except role"
ON public.profiles
FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()));

-- 3. FIX CLASSES VISIBILITY (Public Data Exposure)
DROP POLICY IF EXISTS "Students can view classes" ON public.classes;

CREATE POLICY "Users can view their classes"
ON public.classes
FOR SELECT
USING (
  -- Teachers can see their own classes
  auth.uid() = teacher_id
  OR
  -- Students can see classes they're enrolled in
  EXISTS (
    SELECT 1 FROM class_enrollments
    WHERE class_id = classes.id
    AND student_id = auth.uid()
  )
);

-- 4. FIX STORAGE POLICY (Teacher Access to Student Faces)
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