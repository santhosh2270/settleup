-- Add UPI ID column to profiles table
ALTER TABLE public.profiles
ADD COLUMN upi_id text;