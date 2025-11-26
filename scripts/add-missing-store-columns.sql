-- Migration: Add missing columns to stores table
-- Run this in your Supabase SQL Editor

-- Add missing columns to stores table
ALTER TABLE public.stores
ADD COLUMN IF NOT EXISTS contact_person TEXT,
ADD COLUMN IF NOT EXISTS current_supplier TEXT,
ADD COLUMN IF NOT EXISTS city TEXT,
ADD COLUMN IF NOT EXISTS province TEXT,
ADD COLUMN IF NOT EXISTS landmark TEXT,
ADD COLUMN IF NOT EXISTS remarks TEXT;

-- Update the contact_number to NOT NULL if you want it required
-- ALTER TABLE public.stores ALTER COLUMN contact_number SET NOT NULL;

-- Success message
DO $$
BEGIN
  RAISE NOTICE '✅ Successfully added missing columns to stores table:';
  RAISE NOTICE '   - contact_person';
  RAISE NOTICE '   - current_supplier';
  RAISE NOTICE '   - city';
  RAISE NOTICE '   - province';
  RAISE NOTICE '   - landmark';
  RAISE NOTICE '   - remarks';
  RAISE NOTICE '';
  RAISE NOTICE '✅ Migration complete! You can now submit surveys with all fields.';
END $$;
