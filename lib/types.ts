// Database Types based on TABLES.md schema

export type UserRole = 'admin' | 'sub_admin' | 'surveyor' | 'sales' | 'delivery' | 'collector';
export type StoreStatus = 'PENDING_SALES' | 'ACTIVE' | 'INACTIVE' | 'BLACKLISTED';
export type TransactionStatus = 'PENDING_DELIVERY' | 'PENDING_COLLECTION' | 'COMPLETED' | 'CANCELLED';

// Profile (User)
export interface Profile {
  id: string; // UUID from auth.users
  role: UserRole;
  full_name: string | null;
  assigned_territory: string | null;
  phone_number: string | null;
  email?: string | null;
  avatar_url?: string | null;
}

// Store
export interface Store {
  id: string;
  created_by: string; // FK to profiles.id
  store_name: string;
  owner_name: string | null;
  contact_number: string;
  contact_person: string | null;
  current_supplier: string | null;
  address: string;
  address_line1: string | null;
  address_line2: string | null;
  address_line3: string | null;
  city: string;
  province: string;
  landmark: string | null;
  remarks: string | null;

  // GPS Coordinates (Required for surveyor)
  gps_latitude: number;
  gps_longitude: number;

  is_platinum_client: boolean;
  store_photo_url: string | null;
  customer_type: 'PROSPECT' | 'NEW_CUSTOMER' | 'EXISTING_CUSTOMER' | null;
  status: StoreStatus;

  created_at: string; // TIMESTAMPTZ
  captured_at: string | null; // TIMESTAMPTZ - Offline sync timestamp
  is_offline_entry: boolean;
}

// Insert type for creating new stores (omit auto-generated fields)
export interface StoreInsert {
  store_name: string;
  owner_name?: string;
  contact_number: string;
  contact_person?: string;
  current_supplier?: string;
  address: string;
  address_line1?: string;
  address_line2?: string;
  address_line3?: string;
  city: string;
  province: string;
  landmark?: string;
  remarks?: string;
  gps_latitude: number;
  gps_longitude: number;
  is_platinum_client?: boolean;
  store_photo_url?: string;
  customer_type?: 'PROSPECT' | 'NEW_CUSTOMER' | 'EXISTING_CUSTOMER';
  status?: StoreStatus;
  captured_at: string;
  is_offline_entry?: boolean;
  created_by: string;
}

// Sales Visit
export interface SalesVisit {
  id: string;
  store_id: string;
  sales_agent_id: string;
  visit_proof_photo: string | null;
  check_in_time: string; // TIMESTAMPTZ
  gps_at_visit_lat: number;
  gps_at_visit_long: number;
  distance_from_store_meters: number;
}

// Transaction
export interface Transaction {
  id: string;
  store_id: string;
  sales_agent_id: string;
  delivery_driver_id: string | null;
  collector_id: string | null;
  current_status: TransactionStatus;
  total_amount: number;
  balance_remaining: number;
  order_proof_photo_url: string | null;
  description_of_order: string | null;
}

// Transaction Item
export interface TransactionItem {
  id: string;
  transaction_id: string;
  item_name: string;
  quantity: number;
  price_per_unit: number;
}

// Delivery Proof
export interface DeliveryProof {
  id: string;
  transaction_id: string;
  delivered_by: string;
  receiver_name: string | null;
  proof_photo_url: string | null;
  signature_url: string | null;
  delivered_at: string; // TIMESTAMPTZ
}

// Collection Record
export interface CollectionRecord {
  id: string;
  transaction_id: string;
  collected_by: string;
  amount_paid: number;
  payment_method: string; // 'CASH' | 'CHECK'
  receipt_photo_url: string | null;
  collected_at: string; // TIMESTAMPTZ
}

// Daily Attendance
export interface DailyAttendance {
  id: string;
  user_id: string;
  clock_in_time: string; // TIMESTAMPTZ
  clock_out_time: string | null; // TIMESTAMPTZ
  clock_in_lat: number;
  clock_in_long: number;
  selfie_url: string | null;
}
