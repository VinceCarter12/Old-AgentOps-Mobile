-- 1. Enum Definitions (The Rules)
CREATE TYPE user_role AS ENUM ('admin', 'sub_admin', 'surveyor', 'sales', 'delivery', 'collector');
CREATE TYPE store_status AS ENUM ('PENDING_SALES', 'ACTIVE', 'INACTIVE', 'BLACKLISTED');
CREATE TYPE transaction_status AS ENUM ('PENDING_DELIVERY', 'PENDING_COLLECTION', 'COMPLETED', 'CANCELLED');
CREATE TYPE attendance_status AS ENUM ('PRESENT', 'LATE', 'ABSENT');

-- 2. Enable PostGIS (Optional, but good for advanced maps later)
CREATE EXTENSION IF NOT EXISTS postgis;


CREATE TABLE profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT,
  full_name TEXT,
  role user_role DEFAULT 'sales',
  phone_number TEXT,
  assigned_territory TEXT, 
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);


-- 4. DAILY ATTENDANCE (Payroll & Tracking)
CREATE TABLE daily_attendance (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) NOT NULL,
  work_date DATE DEFAULT CURRENT_DATE,
  
  clock_in_time TIMESTAMPTZ DEFAULT NOW(),
  clock_out_time TIMESTAMPTZ,
  
  clock_in_lat FLOAT,
  clock_in_long FLOAT,
  
  selfie_url TEXT,
  device_id TEXT, -- Anti-cheat: Locks to specific phone
  status attendance_status DEFAULT 'PRESENT'
);


CREATE TABLE stores (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_by UUID REFERENCES profiles(id), -- The Surveyor
  
  store_name TEXT NOT NULL,
  owner_name TEXT,
  contact_number TEXT,
  contact_person TEXTm
  current_supplier TEXT,

  
  address TEXT,
  city TEXT,
  province TEXT,
  landmark TEXT,
  remarks TEXT,
  
  -- Location Data
  gps_latitude FLOAT NOT NULL,
  gps_longitude FLOAT NOT NULL,
  
  -- Status & Metadata
  is_platinum_client BOOLEAN DEFAULT FALSE,
  store_photo_url TEXT,
  status store_status DEFAULT 'PENDING_SALES',
  
  -- Offline Sync Support
  created_at TIMESTAMPTZ DEFAULT NOW(),
  captured_at TIMESTAMPTZ DEFAULT NOW(), -- Actual time surveyor was there
  is_offline_entry BOOLEAN DEFAULT FALSE
);


-- 6. SALES VISITS (The Live Map Dots / History)
CREATE TABLE sales_visits (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  store_id UUID REFERENCES stores(id) NOT NULL,
  sales_agent_id UUID REFERENCES profiles(id) NOT NULL,
  
  visit_notes TEXT,
  visit_proof_photo TEXT,
  
  -- Validation
  check_in_time TIMESTAMPTZ DEFAULT NOW(),
  gps_at_visit_lat FLOAT,
  gps_at_visit_long FLOAT,
  distance_from_store_meters FLOAT,
  
  captured_at TIMESTAMPTZ DEFAULT NOW(), -- For offline sync
  is_offline_entry BOOLEAN DEFAULT FALSE
);

-- 8. TRANSACTION ITEMS (Manual Line Items)
CREATE TABLE transaction_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL, 
  quantity INTEGER NOT NULL,
  price_per_unit NUMERIC(10, 2) NOT NULL,
  total_price NUMERIC(10, 2) GENERATED ALWAYS AS (quantity * price_per_unit) STORED
);


-- 9. DELIVERY PROOFS
CREATE TABLE delivery_proofs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  transaction_id UUID REFERENCES transactions(id) NOT NULL,
  delivered_by UUID REFERENCES profiles(id),
  delivered_at TIMESTAMPTZ DEFAULT NOW(),
  receiver_name TEXT,
  signature_url TEXT,
  proof_photo_url TEXT
);


-- 10. COLLECTION RECORDS (Payments)
CREATE TABLE collection_records (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  transaction_id UUID REFERENCES transactions(id) NOT NULL,
  collected_by UUID REFERENCES profiles(id),
  amount_paid NUMERIC(12, 2) NOT NULL,
  payment_method TEXT, 
  collected_at TIMESTAMPTZ DEFAULT NOW(),
  receipt_photo_url TEXT
);


-- 11. SYSTEM LOGS (Audit Trail)
CREATE TABLE system_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id),
  action TEXT NOT NULL,
  table_name TEXT,
  record_id UUID,
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);


-- A. Auto-create Profile when User Signs Up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (new.id, new.email, new.raw_user_meta_data->>'full_name', 'sales'); 
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- B. Auto-Log System Changes (The Audit Trail)
CREATE OR REPLACE FUNCTION log_changes()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO system_logs (user_id, action, table_name, record_id, old_data, new_data)
  VALUES (auth.uid(), TG_OP, TG_TABLE_NAME, COALESCE(NEW.id, OLD.id), row_to_json(OLD), row_to_json(NEW));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Attach Audit Log to critical tables
CREATE TRIGGER audit_transactions AFTER INSERT OR UPDATE OR DELETE ON transactions
FOR EACH ROW EXECUTE PROCEDURE log_changes();

CREATE TRIGGER audit_stores AFTER INSERT OR UPDATE OR DELETE ON stores
FOR EACH ROW EXECUTE PROCEDURE log_changes();


