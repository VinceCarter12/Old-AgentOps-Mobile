-- =============================================
-- Setup script for AgentOps Mobile App
-- Run this in your Supabase SQL Editor
-- =============================================

-- 1. Create the profiles table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT CHECK (role IN ('admin', 'sub_admin', 'surveyor', 'sales', 'delivery', 'collector')),
  full_name TEXT,
  assigned_territory TEXT,
  phone_number TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Service role can do anything" ON public.profiles;

-- 4. Create RLS Policies
-- Allow users to read their own profile
CREATE POLICY "Users can view their own profile"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id);

-- Allow users to update their own profile
CREATE POLICY "Users can update their own profile"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id);

-- Allow service role to do everything (for triggers and admin operations)
CREATE POLICY "Service role can do anything"
  ON public.profiles
  FOR ALL
  USING (auth.role() = 'service_role');

-- 5. Create a trigger function to automatically create profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, role, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'role', 'surveyor'), -- Default to surveyor if not specified
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email)
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Drop existing trigger if it exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 7. Create the trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 8. Manually insert profiles for the test users we just created
-- Replace these UUIDs with the ones from your script output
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

-- 9. Create the stores table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  store_name TEXT NOT NULL,
  owner_name TEXT,
  contact_number TEXT,
  address TEXT,
  gps_latitude FLOAT NOT NULL,
  gps_longitude FLOAT NOT NULL,
  is_platinum_client BOOLEAN DEFAULT FALSE,
  store_photo_url TEXT,
  status TEXT CHECK (status IN ('PENDING_SALES', 'ACTIVE', 'INACTIVE', 'BLACKLISTED')) DEFAULT 'PENDING_SALES',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  captured_at TIMESTAMPTZ,
  is_offline_entry BOOLEAN DEFAULT FALSE
);

-- 10. Enable RLS for stores
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

-- 11. Drop existing store policies if they exist
DROP POLICY IF EXISTS "Surveyors can view their own stores" ON public.stores;
DROP POLICY IF EXISTS "Surveyors can create stores" ON public.stores;
DROP POLICY IF EXISTS "Surveyors can update their own stores" ON public.stores;
DROP POLICY IF EXISTS "All roles can view stores" ON public.stores;

-- 12. Create RLS Policies for stores
-- Surveyors can view their own stores
CREATE POLICY "Surveyors can view their own stores"
  ON public.stores
  FOR SELECT
  USING (
    created_by = auth.uid()
    OR
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'sub_admin', 'sales', 'delivery', 'collector')
    )
  );

-- Surveyors can create stores
CREATE POLICY "Surveyors can create stores"
  ON public.stores
  FOR INSERT
  WITH CHECK (
    created_by = auth.uid()
    AND
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'surveyor'
    )
  );

-- Surveyors can update their own stores
CREATE POLICY "Surveyors can update their own stores"
  ON public.stores
  FOR UPDATE
  USING (created_by = auth.uid());

-- 13. Create storage bucket for store photos (if not exists)
INSERT INTO storage.buckets (id, name, public)
VALUES ('store-photos', 'store-photos', true)
ON CONFLICT (id) DO NOTHING;

-- 14. Set up storage policies
DROP POLICY IF EXISTS "Anyone can view store photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload store photos" ON storage.objects;

CREATE POLICY "Anyone can view store photos"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'store-photos');

CREATE POLICY "Authenticated users can upload store photos"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'store-photos'
    AND auth.role() = 'authenticated'
  );

-- Success message
DO $$
BEGIN
  RAISE NOTICE '✅ Database setup complete!';
  RAISE NOTICE '✅ Profiles table created with RLS policies';
  RAISE NOTICE '✅ Stores table created with RLS policies';
  RAISE NOTICE '✅ Auto-profile creation trigger enabled';
  RAISE NOTICE '✅ Storage bucket configured';
  RAISE NOTICE '';
  RAISE NOTICE '📱 You can now log in with:';
  RAISE NOTICE '   Email: surveyor.test@gmail.com';
  RAISE NOTICE '   Password: Password123!';
END $$;
