-- Fix search_path for update_updated_at function
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Fix search_path for deactivate_expired_sessions function
CREATE OR REPLACE FUNCTION public.deactivate_expired_sessions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE attendance_sessions
  SET is_active = false
  WHERE is_active = true
  AND (start_time + (duration_minutes || ' minutes')::INTERVAL) < NOW();
END;
$$;