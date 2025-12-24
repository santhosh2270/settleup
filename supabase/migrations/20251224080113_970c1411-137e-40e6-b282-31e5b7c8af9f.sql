-- Drop the problematic recursive policy
DROP POLICY IF EXISTS "Members can view group members" ON public.group_members;

-- Create a simpler non-recursive policy
-- Users can view group_members if they are a member of that group (direct check)
CREATE POLICY "Members can view group members" 
ON public.group_members 
FOR SELECT 
USING (
  user_id = auth.uid() 
  OR 
  group_id IN (
    SELECT gm.group_id FROM public.group_members gm WHERE gm.user_id = auth.uid()
  )
);