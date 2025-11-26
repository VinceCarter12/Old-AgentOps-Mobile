-- =============================================
-- Setup script for AgentOps Mobile App
-- Run this in your Supabase SQL Editor FIRST
-- Then run: npm run create-users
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
DROP POLICY IF EXISTS "Allow authenticated users to insert profiles" ON public.profiles;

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

-- Allow authenticated users to insert their own profile
CREATE POLICY "Allow authenticated users to insert profiles"
  ON public.profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id);

-- 5. Create a trigger function to automatically create profiles
-- SECURITY DEFINER means it runs with the permissions of the function owner (bypasses RLS)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.profiles (id, role, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'role', 'surveyor'),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email)
  );
  RETURN NEW;
EXCEPTION
  WHEN others THEN
    -- Log the error but don't fail the user creation
    RAISE WARNING 'Error creating profile for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

-- 6. Drop existing trigger if it exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 7. Create the trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 8. Create the stores table
CREATE TABLE IF NOT EXISTS public.stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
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

-- 9. Enable RLS for stores
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

-- 10. Drop existing store policies if they exist
DROP POLICY IF EXISTS "Surveyors can view stores" ON public.stores;
DROP POLICY IF EXISTS "Surveyors can create stores" ON public.stores;
DROP POLICY IF EXISTS "Users can update their own stores" ON public.stores;

-- 11. Create RLS Policies for stores
-- Anyone can view stores (adjust based on your needs)
CREATE POLICY "Surveyors can view stores"
  ON public.stores
  FOR SELECT
  TO authenticated
  USING (true);

-- Authenticated users can create stores
CREATE POLICY "Surveyors can create stores"
  ON public.stores
  FOR INSERT
  TO authenticated
  WITH CHECK (created_by = auth.uid());

-- Users can update their own stores
CREATE POLICY "Users can update their own stores"
  ON public.stores
  FOR UPDATE
  USING (created_by = auth.uid());

-- 12. Create storage bucket for store photos (ignore error if exists)
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES ('store-photos', 'store-photos', true);
EXCEPTION
  WHEN unique_violation THEN
    NULL; -- Bucket already exists, ignore
END $$;

-- 13. Drop existing storage policies
DROP POLICY IF EXISTS "Anyone can view store photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload store photos" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload to store-photos" ON storage.objects;

-- 14. Set up storage policies
CREATE POLICY "Anyone can view store photos"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'store-photos');

CREATE POLICY "Users can upload to store-photos"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'store-photos');

-- Success!
DO $$
BEGIN
  RAISE NOTICE '✅ Database setup complete!';
  RAISE NOTICE '✅ Profiles table created with RLS policies';
  RAISE NOTICE '✅ Stores table created with RLS policies';
  RAISE NOTICE '✅ Auto-profile creation trigger enabled';
  RAISE NOTICE '✅ Storage bucket configured';
  RAISE NOTICE '';
  RAISE NOTICE '📝 Next steps:';
  RAISE NOTICE '1. Go to Authentication → Providers → Email';
  RAISE NOTICE '2. Disable "Enable email confirmations"';
  RAISE NOTICE '3. Run: npm run create-users';
  RAISE NOTICE '4. Login with: surveyor.test@gmail.com / Password123!';
END $$;
