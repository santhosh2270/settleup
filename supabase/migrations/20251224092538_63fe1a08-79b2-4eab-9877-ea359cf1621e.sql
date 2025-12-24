-- Fix email and UPI exposure to group members

-- Step 1: Drop the existing permissive RLS policy that exposes too much data
DROP POLICY IF EXISTS "Users can view group member profiles" ON public.profiles;

-- Step 2: Create a new policy that only allows users to view their own profile
CREATE POLICY "Users can view own profile" 
ON public.profiles 
FOR SELECT 
USING (id = auth.uid());

-- Step 3: Create a SECURITY DEFINER function to get safe group member profiles
CREATE OR REPLACE FUNCTION public.get_group_member_profiles(p_group_id uuid)
RETURNS TABLE(
  id uuid,
  full_name text,
  avatar_url text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Verify caller is a member of the group
  IF NOT is_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a member of this group';
  END IF;
  
  -- Return safe profile info (no email, no UPI) for group members
  RETURN QUERY
  SELECT p.id, p.full_name, p.avatar_url
  FROM profiles p
  INNER JOIN group_members gm ON gm.user_id = p.id
  WHERE gm.group_id = p_group_id;
END;
$$;