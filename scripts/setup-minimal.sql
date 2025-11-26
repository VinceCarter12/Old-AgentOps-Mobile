-- =============================================
-- MINIMAL Setup for AgentOps Mobile App
-- Run this FIRST if the full setup script fails
-- =============================================

-- 1. Create profiles table (simple version)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT,
  full_name TEXT,
  assigned_territory TEXT,
  phone_number TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Enable RLS on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. Simple RLS policy - allow all authenticated users to read/write
CREATE POLICY IF NOT EXISTS "Allow authenticated access"
  ON public.profiles
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 4. Create stores table (simple version)
CREATE TABLE IF NOT EXISTS public.stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES auth.users(id),
  store_name TEXT NOT NULL,
  owner_name TEXT,
  contact_number TEXT,
  address TEXT,
  gps_latitude FLOAT NOT NULL,
  gps_longitude FLOAT NOT NULL,
  is_platinum_client BOOLEAN DEFAULT FALSE,
  store_photo_url TEXT,
  status TEXT DEFAULT 'PENDING_SALES',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  captured_at TIMESTAMPTZ,
  is_offline_entry BOOLEAN DEFAULT FALSE
);

-- 5. Enable RLS on stores
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

-- 6. Simple RLS policy - allow all authenticated users to read/write
CREATE POLICY IF NOT EXISTS "Allow authenticated access"
  ON public.stores
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 7. Insert the test user profiles
-- Replace these UUIDs with the ones from your npm run create-users output
INSERT INTO public.profiles (id, role, full_name, assigned_territory, phone_number)
VALUES
  ('c9fb8f22-4675-4f34-bbba-61dc7f3fd9c5', 'surveyor', 'John Surveyor', 'Metro Manila', '+63 917 123 4567'),
  ('5cad5f52-8d3b-46f0-8701-af324954bbf5', 'sales', 'Jane Sales', 'Quezon City', '+63 917 234 5678'),
  ('e838e2e4-8d7e-4bcf-af82-feb0adf4d9ff', 'admin', 'Admin User', 'All Territories', '+63 917 345 6789')
ON CONFLICT (id) DO UPDATE
SET
  role = EXCLUDED.role,
  full_name = EXCLUDED.full_name,
  assigned_territory = EXCLUDED.assigned_territory,
  phone_number = EXCLUDED.phone_number;

-- Done!
SELECT 'Setup complete! Tables created with basic RLS policies.' AS status;
