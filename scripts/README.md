# Setup Scripts for AgentOps Mobile

This directory contains scripts to help you set up the AgentOps Mobile application.

## Quick Start Guide

### Step 1: Set Up Database

1. Go to your **Supabase Dashboard** → **SQL Editor**
2. Copy the entire contents of `setup-profiles.sql`
3. Paste and run it in the SQL Editor
4. This will:
   - Create the `profiles` and `stores` tables
   - Set up Row Level Security (RLS) policies
   - Create an auto-trigger for new user profiles
   - Configure the storage bucket for store photos
   - Insert the test user profiles

### Step 2: Create Test Users

Run the following command in your terminal:

```bash
npm run create-users
```

This will create 3 test accounts:

| Role | Email | Password |
|------|-------|----------|
| Surveyor | surveyor.test@gmail.com | Password123! |
| Sales | sales.test@gmail.com | Password123! |
| Admin | admin.test@gmail.com | Password123! |

### Step 3: Test the App

1. Make sure your Expo dev server is running:
   ```bash
   npm start
   ```

2. Open the app on your iOS simulator or device

3. Log in with the surveyor account:
   - **Email:** surveyor.test@gmail.com
   - **Password:** Password123!

4. Test the surveyor features:
   - View the dashboard
   - Click the + button to add a new survey
   - Test GPS capture
   - Test camera capture
   - Submit a survey

## Scripts Reference

### `create-test-user.js`

Creates test user accounts in Supabase Auth.

**Usage:**
```bash
npm run create-users
```

**What it does:**
- Creates auth users in Supabase
- Attempts to create profile records
- Displays login credentials

### `setup-profiles.sql`

Database setup script for Supabase.

**Run this in Supabase SQL Editor**

**What it does:**
- Creates `profiles` table with RLS
- Creates `stores` table with RLS
- Sets up automatic profile creation trigger
- Configures storage bucket for photos
- Inserts test user profiles

## Troubleshooting

### "Email address is invalid"

This usually means:
- Supabase has strict email validation enabled
- Try using a different email domain (gmail.com, yahoo.com, etc.)
- Check your Supabase project settings

### "Row level security policy violation"

This means:
- You need to run the `setup-profiles.sql` script first
- The script sets up proper RLS policies
- Or your RLS policies are too restrictive

### "Unable to create profile"

This is expected! The script handles this gracefully. The profiles will be created when you run the SQL setup script.

### Users already exist

If you run the script multiple times, it will detect existing users and skip them. You can still use the original credentials.

## Next Steps

After setup, you should:

1. ✅ Confirm you can log in to the app
2. ✅ Test creating a new survey
3. ✅ Test GPS capture
4. ✅ Test camera functionality
5. ✅ Verify the survey appears in the dashboard

## Security Notes

- These are **test credentials** only
- Do not use these in production
- Change the passwords in the script for your test environment
- Make sure to set up proper authentication for production

## Need Help?

Check the main project README or contact the development team.
