#!/usr/bin/env node

/**
 * Script to delete test users from Supabase
 * Usage: node scripts/delete-test-users.js
 */

require('dotenv').config({ path: '.env' });
const { createClient } = require('@supabase/supabase-js');

// Supabase credentials from .env
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Error: Missing Supabase credentials in .env file');
  console.error('Make sure EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set');
  console.error('\nYou need the SERVICE_ROLE_KEY to delete users.');
  console.error('Get it from: Supabase Dashboard → Settings → API → service_role key');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Test user emails
const TEST_USER_EMAILS = [
  'surveyor.test@gmail.com',
  'sales.test@gmail.com',
  'admin.test@gmail.com',
];

async function deleteTestUsers() {
  console.log('🗑️  Deleting test users from Supabase\n');
  console.log('='.repeat(50));

  let deletedCount = 0;

  for (const email of TEST_USER_EMAILS) {
    console.log(`\n📧 Looking for user: ${email}...`);

    try {
      // 1. Find user by email using admin API
      const { data: users, error: listError } = await supabase.auth.admin.listUsers();

      if (listError) {
        throw listError;
      }

      const user = users.users.find((u) => u.email === email);

      if (!user) {
        console.log(`⚠️  User ${email} not found - already deleted or never created`);
        continue;
      }

      // 2. Delete the user
      console.log(`   Found user ID: ${user.id}`);
      const { error: deleteError } = await supabase.auth.admin.deleteUser(user.id);

      if (deleteError) {
        throw deleteError;
      }

      console.log(`✅ Deleted user: ${email}`);
      deletedCount++;
    } catch (error) {
      console.error(`❌ Error deleting ${email}:`, error.message);
    }
  }

  console.log('\n' + '='.repeat(50));
  console.log(`\n✨ Deletion complete! Deleted ${deletedCount} user(s).`);
  console.log('\n💡 Now you can run: npm run create-users\n');

  process.exit(0);
}

// Run the script
deleteTestUsers().catch((error) => {
  console.error('💥 Fatal error:', error);
  process.exit(1);
});
