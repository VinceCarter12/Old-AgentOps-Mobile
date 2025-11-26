# Database Migration - Add Missing Store Columns

## Problem
The app is trying to save fields that don't exist in the database:
- `contact_person`
- `current_supplier`
- `city`
- `province`
- `landmark`
- `remarks`

## Solution
Run the migration SQL to add these columns to your database.

## Steps to Apply Migration

### Option 1: Using Supabase Dashboard (Recommended)

1. Go to your Supabase project dashboard
2. Click on **SQL Editor** in the left sidebar
3. Click **New Query**
4. Copy and paste the contents of `add-missing-store-columns.sql`
5. Click **Run** (or press Cmd/Ctrl + Enter)
6. You should see success messages confirming the columns were added

### Option 2: Using Supabase CLI

```bash
# Make sure you're in the project directory
cd /Users/johnbalagtas/Desktop/agentops/mobile

# Run the migration
supabase db execute -f scripts/add-missing-store-columns.sql
```

## Verify Migration

After running the migration, you can verify it worked by running this query in the SQL Editor:

```sql
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'stores'
ORDER BY ordinal_position;
```

You should see all the new columns listed.

## What This Does

This migration adds the following columns to the `stores` table:
- **contact_person** (TEXT) - Name of the contact person at the store
- **current_supplier** (TEXT) - Current supplier information
- **city** (TEXT) - City where the store is located
- **province** (TEXT) - Province where the store is located
- **landmark** (TEXT) - Nearby landmark for easier location
- **remarks** (TEXT) - Additional notes or observations

All columns are optional (nullable) so existing records won't be affected.

## After Migration

Once you run this migration, your app will be able to submit surveys with all the form fields without errors!
