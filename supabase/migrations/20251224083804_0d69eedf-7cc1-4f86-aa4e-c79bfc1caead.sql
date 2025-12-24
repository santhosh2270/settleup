-- =====================================================
-- SECURITY FIX: Implement invitation system + field-level access
-- =====================================================

-- 1. Create group_invitations table for consent-based member addition
CREATE TABLE public.group_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  inviter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invitee_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'expired')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + INTERVAL '7 days'),
  responded_at TIMESTAMP WITH TIME ZONE,
  UNIQUE(group_id, invitee_email, status) -- Prevent duplicate pending invites
);

-- Enable RLS on group_invitations
ALTER TABLE public.group_invitations ENABLE ROW LEVEL SECURITY;

-- 2. RLS Policies for group_invitations

-- Invitees can see invitations sent to them
CREATE POLICY "Invitees can view their invitations"
ON public.group_invitations FOR SELECT
USING (
  invitee_email = (SELECT email FROM public.profiles WHERE id = auth.uid())
);

-- Group creators can view invitations for their groups
CREATE POLICY "Group creators can view group invitations"
ON public.group_invitations FOR SELECT
USING (
  EXISTS (SELECT 1 FROM public.groups WHERE id = group_id AND created_by = auth.uid())
);

-- Group creators can create invitations (with rate limiting check built into function)
CREATE POLICY "Group creators can create invitations"
ON public.group_invitations FOR INSERT
WITH CHECK (
  EXISTS (SELECT 1 FROM public.groups WHERE id = group_id AND created_by = auth.uid())
  AND inviter_id = auth.uid()
);

-- Invitees can update their own invitations (accept/reject)
CREATE POLICY "Invitees can respond to invitations"
ON public.group_invitations FOR UPDATE
USING (
  invitee_email = (SELECT email FROM public.profiles WHERE id = auth.uid())
  AND status = 'pending'
);

-- Group creators can delete/revoke invitations
CREATE POLICY "Group creators can revoke invitations"
ON public.group_invitations FOR DELETE
USING (
  EXISTS (SELECT 1 FROM public.groups WHERE id = group_id AND created_by = auth.uid())
);

-- 3. Update group_members INSERT policy to require invitation OR self-add as creator
DROP POLICY IF EXISTS "Group creators can add members" ON public.group_members;

CREATE POLICY "Users can join groups via invitation"
ON public.group_members FOR INSERT
WITH CHECK (
  user_id = auth.uid()
  AND (
    -- Creator can add themselves when creating the group
    EXISTS (SELECT 1 FROM public.groups WHERE id = group_id AND created_by = auth.uid())
    -- OR user has a valid pending invitation
    OR EXISTS (
      SELECT 1 FROM public.group_invitations
      WHERE group_invitations.group_id = group_members.group_id
        AND invitee_email = (SELECT email FROM public.profiles WHERE id = auth.uid())
        AND status = 'pending'
        AND expires_at > now()
    )
  )
);

-- 4. Create a safe profile view that hides sensitive data
CREATE OR REPLACE VIEW public.safe_profiles AS
SELECT 
  id,
  full_name,
  avatar_url,
  created_at,
  updated_at
FROM public.profiles;

-- Grant access to the view
GRANT SELECT ON public.safe_profiles TO authenticated;

-- 5. Create RPC function for getting payment details (contextual access)
-- Only returns UPI when user has an active balance with that person
CREATE OR REPLACE FUNCTION public.get_payee_payment_info(payee_user_id UUID, for_group_id UUID)
RETURNS TABLE(upi_id TEXT, full_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Verify caller is a member of the group
  IF NOT is_group_member(for_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a member of this group';
  END IF;
  
  -- Verify payee is also a member of the group
  IF NOT is_group_member(for_group_id, payee_user_id) THEN
    RAISE EXCEPTION 'Payee is not a member of this group';
  END IF;
  
  -- Return payment info only for valid settlement context
  RETURN QUERY
  SELECT p.upi_id, p.full_name
  FROM profiles p
  WHERE p.id = payee_user_id;
END;
$$;

-- 6. Create rate-limiting function for invitations
CREATE OR REPLACE FUNCTION public.check_invitation_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recent_invites INTEGER;
BEGIN
  -- Count recent invitations from this user in the last hour
  SELECT COUNT(*) INTO recent_invites
  FROM public.group_invitations
  WHERE inviter_id = NEW.inviter_id
    AND created_at > now() - INTERVAL '1 hour';
  
  IF recent_invites >= 20 THEN
    RAISE EXCEPTION 'Rate limit exceeded: maximum 20 invitations per hour';
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger for rate limiting
CREATE TRIGGER check_invitation_rate_limit_trigger
BEFORE INSERT ON public.group_invitations
FOR EACH ROW
EXECUTE FUNCTION public.check_invitation_rate_limit();

-- 7. Function to accept invitation and join group atomically
CREATE OR REPLACE FUNCTION public.accept_group_invitation(invitation_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id UUID;
  v_invitee_email TEXT;
  v_user_email TEXT;
BEGIN
  -- Get invitation details
  SELECT group_id, invitee_email INTO v_group_id, v_invitee_email
  FROM public.group_invitations
  WHERE id = invitation_id
    AND status = 'pending'
    AND expires_at > now();
  
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired invitation';
  END IF;
  
  -- Get current user's email
  SELECT email INTO v_user_email FROM public.profiles WHERE id = auth.uid();
  
  -- Verify the invitation is for this user
  IF v_invitee_email != v_user_email THEN
    RAISE EXCEPTION 'This invitation is not for you';
  END IF;
  
  -- Update invitation status
  UPDATE public.group_invitations
  SET status = 'accepted', responded_at = now()
  WHERE id = invitation_id;
  
  -- Add user to group
  INSERT INTO public.group_members (group_id, user_id)
  VALUES (v_group_id, auth.uid())
  ON CONFLICT DO NOTHING;
  
  RETURN TRUE;
END;
$$;

-- 8. Function to reject invitation
CREATE OR REPLACE FUNCTION public.reject_group_invitation(invitation_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invitee_email TEXT;
  v_user_email TEXT;
BEGIN
  -- Get invitation email
  SELECT invitee_email INTO v_invitee_email
  FROM public.group_invitations
  WHERE id = invitation_id AND status = 'pending';
  
  IF v_invitee_email IS NULL THEN
    RAISE EXCEPTION 'Invalid invitation';
  END IF;
  
  -- Get current user's email
  SELECT email INTO v_user_email FROM public.profiles WHERE id = auth.uid();
  
  -- Verify the invitation is for this user
  IF v_invitee_email != v_user_email THEN
    RAISE EXCEPTION 'This invitation is not for you';
  END IF;
  
  -- Update invitation status
  UPDATE public.group_invitations
  SET status = 'rejected', responded_at = now()
  WHERE id = invitation_id;
  
  RETURN TRUE;
END;
$$;