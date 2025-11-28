# Sales Assignment System - Setup Guide

## Overview
The sales assignment system allows admins to assign surveyed stores to sales agents. Sales agents must visit assigned stores daily, with GPS verification (100m proximity) and photo capture required for each visit.

## Database Setup

### Step 0: Set Up Profiles Table (If Not Done)

**⚠️ IMPORTANT**: If you don't have a `profiles` table yet, run this first:

```sql
/mobile/scripts/setup-profiles-only.sql
```

This creates:
- `profiles` table for user roles (admin, sales, surveyor, etc.)
- RLS policies for security
- Auto-profile creation trigger

**Note**: This script does NOT create or modify your stores table, so it's safe to run with your existing UUID-based stores table.

### Step 1: Run the Sales Assignment Schema
Run this SQL script in your Supabase SQL Editor:
```
/mobile/scripts/setup-sales-assignments-integer.sql
```

This creates:
- `store_assignments` table - Tracks which stores are assigned to which sales agents
- `sales_visits` table - Records daily visits with GPS coordinates and photos
- RLS policies for security
- Distance calculation function
- Proper indexes for performance

**Note**: This script now uses UUID for store IDs (compatible with your stores table schema).

### Step 2: Set Up Storage Bucket
Run this SQL script to create the storage bucket for visit photos:
```
/mobile/scripts/setup-storage-bucket.sql
```

This creates:
- `store-photos` bucket for storing visit photos
- Public read access
- Authenticated upload permissions

### Step 3: Verify Database Schema
Check that these tables exist in Supabase:
- ✅ `profiles` - User profiles with role field
- ✅ `stores` - Store information (uses UUID for id)
- ✅ `store_assignments` - New table for assignments
- ✅ `sales_visits` - New table for visit tracking

## Admin Portal Features

### Assigning Stores to Sales Agents

1. **Navigate to Sales Management**
   - Go to `/dashboard/sales` in the admin portal
   - View all sales agents and their assigned store count

2. **Assign a Store**
   - Click "Assign Store" button
   - Select a store (only stores with status `PENDING_SALES` are shown)
   - Select a sales agent
   - Add optional notes for special instructions
   - Click "Assign Store"

3. **View Sales Agent Details**
   - Click on any sales agent in the list
   - View their assigned stores
   - See complete visit history with:
     - Visit dates and times
     - GPS distance from store
     - Visit status
     - Photo verification links

### Stats Available
- Total sales agents
- Active assignments
- Available stores
- Agent-specific metrics:
  - Total active assignments
  - Total visits (all time)
  - Completed visits this month

## Mobile App Features (Sales Agent)

### Viewing Assigned Stores

1. **Sales Home Screen**
   - Location: `/mobile/app/(tabs)/sales/index.tsx`
   - Shows all stores assigned to the logged-in sales agent
   - Displays visit status for each store:
     - ✅ Completed (green)
     - 🔵 In Progress (blue)
     - ⚠️ Not Visited (orange)
   - Stats cards show:
     - Completed visits today
     - Pending visits
   - Pull to refresh to update location and assignments

### Completing a Store Visit

1. **Navigate to Visit Screen**
   - Tap on any assigned store card
   - Opens visit screen with GPS tracking

2. **GPS Proximity Check**
   - App continuously tracks your distance from the store
   - Must be within **100 meters** to complete visit
   - Distance updates every 10 seconds
   - Visual indicator shows if you're in range:
     - ✅ Green = Within range
     - ⚠️ Red = Too far

3. **Take Visit Photo**
   - Tap "Take Photo" button
   - Camera opens automatically
   - Capture photo of the store
   - Photo can be retaken if needed
   - **Required**: Cannot complete visit without photo

4. **Complete Visit**
   - Ensure you're within 100m of store
   - Ensure photo is captured
   - Tap "Complete Visit" button
   - Photo uploads to Supabase storage
   - Visit record created with:
     - Check-in time
     - Check-out time
     - GPS coordinates
     - Distance from store
     - Photo URL
     - Visit status (COMPLETED)

### Visit Rules
- ✅ Can visit each store once per day
- ✅ Must be within 100 meters to complete
- ✅ Photo is mandatory
- ✅ GPS coordinates are recorded
- ✅ Distance calculation uses Haversine formula
- ❌ Cannot complete if already completed today
- ❌ Cannot complete if outside 100m radius
- ❌ Cannot complete without photo

## File Structure

### Mobile App
```
/mobile/app/
  ├── (tabs)/
  │   └── sales/
  │       └── index.tsx          # Sales home screen
  └── sales/
      └── visit.tsx               # Visit screen with GPS & photo

/mobile/scripts/
  ├── setup-sales-assignments-v2.sql  # Database schema
  └── setup-storage-bucket.sql        # Storage bucket setup
```

### Admin Portal
```
/admin/app/dashboard/
  └── sales/
      ├── page.tsx                # Sales management main page
      └── [id]/
          └── page.tsx            # Individual sales agent details
```

## Technical Implementation

### GPS Distance Calculation
Uses Haversine formula to calculate distance between two GPS coordinates:
```typescript
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371000; // Earth's radius in meters
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Returns distance in meters
};
```

### Photo Upload Process
1. Capture photo using `expo-image-picker`
2. Convert to ArrayBuffer
3. Upload to Supabase storage bucket `store-photos`
4. Get public URL
5. Store URL in `sales_visits` table

### Security (RLS Policies)
- **store_assignments**:
  - Sales agents can only view their own assignments
  - Admins can manage all assignments
- **sales_visits**:
  - Sales agents can only create/update their own visits
  - Admins can view all visits
- **Storage**:
  - Public read access for photos
  - Only authenticated users can upload

## Dependencies

### Mobile App
- `expo-location` - GPS tracking
- `expo-image-picker` - Photo capture
- `@tamagui/lucide-icons` - UI icons

### Admin Portal
- `@tanstack/react-table` - Data tables
- `shadcn/ui` - UI components
- `sonner` - Toast notifications

## Troubleshooting

### "Foreign key constraint error"
- **Issue**: Type mismatch in foreign key constraints
- **Fix**: Ensure you're using the correct SQL script (`setup-sales-assignments-integer.sql` for INTEGER IDs)

### "Location permission denied"
- **Issue**: User hasn't granted location access
- **Fix**: Request permissions in device settings

### "Camera permission denied"
- **Issue**: User hasn't granted camera access
- **Fix**: Request permissions in device settings

### "Photo upload failed"
- **Issue**: Storage bucket not configured
- **Fix**: Run `setup-storage-bucket.sql`

### "Distance always shows 0 or null"
- **Issue**: Store doesn't have GPS coordinates
- **Fix**: Ensure stores have valid `gps_latitude` and `gps_longitude`

## Next Steps

1. ✅ Run both SQL setup scripts
2. ✅ Verify storage bucket exists in Supabase Dashboard
3. ✅ Create sales agent accounts with role='sales'
4. ✅ Admin assigns stores to sales agents
5. ✅ Sales agents log in and complete daily visits

## Support
For issues or questions, check:
- Supabase logs for database errors
- Mobile app console for client errors
- Network tab for API/upload failures
