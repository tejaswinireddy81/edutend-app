-- Add USN column to profiles table for students
ALTER TABLE public.profiles
ADD COLUMN usn TEXT;

-- Create index for USN lookups
CREATE INDEX idx_profiles_usn ON public.profiles(usn);

-- Add unique constraint for USN (each USN should be unique)
ALTER TABLE public.profiles
ADD CONSTRAINT unique_usn UNIQUE (usn);