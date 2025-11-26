# 🚀 Quick Start Guide - Fix Login Issues

## Current Problem

You're getting "Database error creating new user" because the database tables and triggers aren't set up yet.

## ✅ Complete Setup (Follow in Order)

### Step 1: Set Up Database (REQUIRED - Do this first!)

1. **Open your Supabase Dashboard**: https://supabase.com/dashboard
2. Go to **SQL Editor** (in the left sidebar)
3. Click **"New Query"**
4. Copy the entire contents of `scripts/setup-profiles.sql`
5. Paste it into the SQL Editor
6. Click **"Run"** (or press Cmd/Ctrl + Enter)

You should see success messages like:
```
✅ Database setup complete!
✅ Profiles table created with RLS policies
✅ Stores table created with RLS policies
```

**Why this is important:** This creates the tables, triggers, and security policies needed for the app to work.

---

### Step 2: Disable Email Confirmation (For Testing)

1. In Supabase Dashboard, go to **Authentication** → **Providers**
2. Click on **Email**
3. Scroll down to **"Enable email confirmations"**
4. **Toggle it OFF** (disable it)
5. Click **Save**

**Alternative:** Add your Service Role Key to `.env` (see below)

---

### Step 3: Create Test Users

Now that the database is set up, run:

```bash
npm run create-users
```

You should see:
```
✅ Auth user created with ID: ...
✅ Profile created with role: surveyor
🎉 User surveyor.test@gmail.com is ready!
```

---

### Step 4: Test Login

Open your app and log in with:
- **Email:** `surveyor.test@gmail.com`
- **Password:** `Password123!`

You should now see the Surveyor Dashboard! 🎉

---

## Alternative: Using Service Role Key (Optional)

If you want to auto-confirm emails without disabling email confirmation:

1. Go to **Settings** → **API** in Supabase Dashboard
2. Copy the **service_role** key (⚠️ Keep it secret!)
3. Add to your `.env` file:

```bash
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...your_key_here
```

4. Delete existing users: `npm run delete-users`
5. Create users again: `npm run create-users`

---

## Troubleshooting

### "Database error creating new user"
→ **Run the SQL setup script first** (Step 1 above)

### "Email not confirmed"
→ **Disable email confirmation** (Step 2 above)

### "Row level security policy violation"
→ **Run the SQL setup script** - it sets up the RLS policies

### Users already exist but can't log in
→ Go to **Authentication** → **Users** in Supabase and delete them, then recreate

### Still stuck?
→ Check the Supabase Dashboard → **Logs** to see detailed error messages

---

## Test Accounts Created

After successful setup, you'll have:

| Role      | Email                      | Password      |
|-----------|----------------------------|---------------|
| Surveyor  | surveyor.test@gmail.com    | Password123!  |
| Sales     | sales.test@gmail.com       | Password123!  |
| Admin     | admin.test@gmail.com       | Password123!  |

---

## What to Test Next

Once you're logged in as a surveyor:

1. ✅ View the dashboard (should be empty initially)
2. ✅ Click the **+** button to add a new survey
3. ✅ Test GPS capture (click the GPS button)
4. ✅ Test camera (click the camera button)
5. ✅ Fill in store details and submit

Your first survey should appear in the dashboard!

---

## Need Help?

- Check the Supabase Dashboard → **Database** → **Tables** to verify tables were created
- Check **Authentication** → **Users** to see if users exist
- Check **Logs** → **Auth** for authentication errors
- Check **Logs** → **Database** for database errors
