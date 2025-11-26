# Fix "Email Not Confirmed" Error

You're getting this error because Supabase requires email confirmation by default for new user signups.

## Quick Fix (Choose One)

### Option 1: Disable Email Confirmation (Fastest - 2 minutes)

**Best for testing environments**

1. Go to your [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project
3. Navigate to **Authentication** → **Providers** (in the left sidebar)
4. Click on **Email** provider
5. Scroll down to find **"Enable email confirmations"**
6. **Toggle it OFF** (disable it)
7. Click **Save**
8. Try logging in again - it should work now!

**Note:** Your existing test users will now work without needing email confirmation.

---

### Option 2: Add Service Role Key (Recommended for development)

**Best for auto-confirming test users**

#### Step 1: Get Your Service Role Key

1. Go to your [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project
3. Navigate to **Settings** → **API** (in the left sidebar)
4. Scroll down to **Project API keys**
5. Copy the **`service_role` key** (⚠️ Keep this secret!)

   It looks like: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`

#### Step 2: Add to .env File

1. Open `.env` file in your project root
2. Add this line (replace with your actual key):

```bash
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
```

Your `.env` should now look like:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://zqsybalqawedostjsefl.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_qPaHyM5HogN-8n3v_r5ebA_SXDh4t4q
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

#### Step 3: Delete Old Users and Recreate

1. Go to **Authentication** → **Users** in Supabase Dashboard
2. Delete the existing test users (surveyor.test@gmail.com, etc.)
3. Run the create users script again:

```bash
npm run create-users
```

This time, users will be created with **email_confirm: true** automatically!

---

### Option 3: Manually Confirm Existing Users (Quick but manual)

**If you want to keep email confirmation enabled**

1. Go to your [Supabase Dashboard](https://supabase.com/dashboard)
2. Navigate to **Authentication** → **Users**
3. Find your test users in the list
4. For each user (surveyor.test@gmail.com, sales.test@gmail.com, admin.test@gmail.com):
   - Click on the user
   - Find the "Email Confirmed" field
   - Click to confirm it manually
5. Try logging in again

---

## Verification

After applying any fix, test the login:

1. Open your app
2. Enter credentials:
   - Email: `surveyor.test@gmail.com`
   - Password: `Password123!`
3. You should now be able to log in successfully!

---

## Security Note

⚠️ **IMPORTANT:** Never commit the `SUPABASE_SERVICE_ROLE_KEY` to version control!

Make sure `.env` is in your `.gitignore` file:

```bash
# .gitignore
.env
.env.local
```

The service role key has **full admin access** to your Supabase project. Keep it secret!

---

## Need More Help?

Check the `scripts/README.md` for more setup information.
