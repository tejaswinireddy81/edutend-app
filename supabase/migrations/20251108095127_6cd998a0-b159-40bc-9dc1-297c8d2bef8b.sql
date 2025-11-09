-- GPS Data Retention: Anonymize location data after 7 days
-- This addresses privacy concerns by automatically removing precise location history

CREATE OR REPLACE FUNCTION public.anonymize_old_locations()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE attendance_records
  SET student_latitude = NULL,
      student_longitude = NULL
  WHERE marked_at < NOW() - INTERVAL '7 days'
    AND (student_latitude IS NOT NULL OR student_longitude IS NOT NULL);
END;
$$;

-- Create a scheduled job trigger (this would typically be run via pg_cron or external scheduler)
-- For now, we'll just create the function and recommend calling it periodically
COMMENT ON FUNCTION public.anonymize_old_locations() IS 'Anonymizes GPS coordinates older than 7 days. Should be called daily via scheduled job.';