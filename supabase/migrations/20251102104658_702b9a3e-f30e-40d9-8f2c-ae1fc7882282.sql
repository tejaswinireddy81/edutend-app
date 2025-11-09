-- Ensure authenticated users have table privileges alongside RLS
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.classes TO authenticated;