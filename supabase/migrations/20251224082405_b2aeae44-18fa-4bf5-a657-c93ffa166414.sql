-- Drop the overly permissive policy
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;

-- Create a more restrictive policy that only allows viewing:
-- 1. Your own profile
-- 2. Profiles of people in your groups
CREATE POLICY "Users can view group member profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  id = auth.uid() 
  OR EXISTS (
    SELECT 1 
    FROM public.group_members gm1 
    JOIN public.group_members gm2 ON gm1.group_id = gm2.group_id 
    WHERE gm1.user_id = profiles.id 
      AND gm2.user_id = auth.uid()
  )
);