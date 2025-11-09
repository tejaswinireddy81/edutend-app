-- Fix: Restrict attendance session visibility to enrolled students only
DROP POLICY IF EXISTS "Students can view active sessions" ON public.attendance_sessions;

CREATE POLICY "Students can view active sessions for enrolled classes"
ON public.attendance_sessions
FOR SELECT
USING (
  is_active = true 
  AND EXISTS (
    SELECT 1 
    FROM class_enrollments 
    WHERE class_enrollments.class_id = attendance_sessions.class_id 
    AND class_enrollments.student_id = auth.uid()
  )
);

-- Add geo-location fields to attendance_sessions
ALTER TABLE public.attendance_sessions 
ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS location_radius_meters INTEGER DEFAULT 50;

-- Add facial recognition field to profiles
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS face_image_url TEXT;

-- Create timetable table
CREATE TABLE IF NOT EXISTS public.timetables (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  location TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(class_id, day_of_week, start_time)
);

-- Enable RLS on timetables
ALTER TABLE public.timetables ENABLE ROW LEVEL SECURITY;

-- Students can view timetables for enrolled classes
CREATE POLICY "Students can view timetables for enrolled classes"
ON public.timetables
FOR SELECT
USING (
  EXISTS (
    SELECT 1 
    FROM class_enrollments 
    WHERE class_enrollments.class_id = timetables.class_id 
    AND class_enrollments.student_id = auth.uid()
  )
);

-- Teachers can manage timetables for their classes
CREATE POLICY "Teachers can manage timetables for their classes"
ON public.timetables
FOR ALL
USING (
  EXISTS (
    SELECT 1 
    FROM classes 
    WHERE classes.id = timetables.class_id 
    AND classes.teacher_id = auth.uid()
  )
);

-- Add verification fields to attendance_records
ALTER TABLE public.attendance_records
ADD COLUMN IF NOT EXISTS location_verified BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS face_verified BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS qr_verified BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS student_latitude DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS student_longitude DOUBLE PRECISION;

-- Create storage bucket for face images
INSERT INTO storage.buckets (id, name, public)
VALUES ('face-images', 'face-images', false)
ON CONFLICT (id) DO NOTHING;

-- RLS policies for face images storage
CREATE POLICY "Users can upload their own face image"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'face-images' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can view their own face image"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'face-images' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can update their own face image"
ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'face-images' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Teachers can view face images of their students for verification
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
    AND ce.student_id::text = (storage.foldername(name))[1]
  )
);

-- Enable realtime for attendance_records
ALTER TABLE public.attendance_records REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_records;