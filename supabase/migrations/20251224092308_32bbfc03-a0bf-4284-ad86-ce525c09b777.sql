-- Fix 1: Add CHECK constraints for positive amounts on expenses, expense_splits, and settlements
ALTER TABLE public.expenses 
ADD CONSTRAINT positive_expense_amount CHECK (amount > 0 AND amount <= 99999999.99);

ALTER TABLE public.expense_splits 
ADD CONSTRAINT positive_split_amount CHECK (amount >= 0 AND amount <= 99999999.99);

ALTER TABLE public.settlements 
ADD CONSTRAINT positive_settlement_amount CHECK (amount > 0 AND amount <= 99999999.99);

-- Fix 2: Drop and recreate safe_profiles view without SECURITY DEFINER
DROP VIEW IF EXISTS public.safe_profiles;

CREATE VIEW public.safe_profiles AS
SELECT 
  id,
  full_name,
  avatar_url,
  created_at,
  updated_at
FROM public.profiles;

-- Grant access to authenticated users
GRANT SELECT ON public.safe_profiles TO authenticated;