#!/usr/bin/env node

/**
 * Script to create a test user in Supabase
 * Usage: node scripts/create-test-user.js
 */

require('dotenv').config({ path: '.env' });
const { createClient } = require('@supabase/supabase-js');

// Supabase credentials from .env
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY; // Optional: for auto-confirming emails

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('❌ Error: Missing Supabase credentials in .env file');
  console.error('Make sure EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set');
  process.exit(1);
}

// Use service role key if available (for auto-confirming emails), otherwise use anon key
const supabase = createClient(
  supabaseUrl,
  supabaseServiceKey || supabaseAnonKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

// Test user credentials
// Note: Use real-looking email addresses to pass Supabase validation
const TEST_USERS = [
  {
    email: 'admin.test@gmail.com',
    password: 'Password123!',
    role: 'admin',
    full_name: 'Admin User',
    assigned_territory: 'All Territories',
    phone_number: '+63 917 111 1111',
  },
  {
    email: 'subadmin.test@gmail.com',
    password: 'Password123!',
    role: 'sub_admin',
    full_name: 'Sub Admin User',
    assigned_territory: 'Metro Manila',
    phone_number: '+63 917 222 2222',
  },
  {
    email: 'surveyor.test@gmail.com',
    password: 'Password123!',
    role: 'surveyor',
    full_name: 'John Surveyor',
    assigned_territory: 'Quezon City',
    phone_number: '+63 917 333 3333',
  },
  {
    email: 'sales.test@gmail.com',
    password: 'Password123!',
    role: 'sales',
    full_name: 'Jane Sales',
    assigned_territory: 'Makati City',
    phone_number: '+63 917 444 4444',
  },
  {
    email: 'delivery.test@gmail.com',
    password: 'Password123!',
    role: 'delivery',
    full_name: 'Mark Delivery',
    assigned_territory: 'Pasig City',
    phone_number: '+63 917 555 5555',
  },
  {
    email: 'collector.test@gmail.com',
    password: 'Password123!',
    role: 'collector',
    full_name: 'Sarah Collector',
    assigned_territory: 'Manila City',
    phone_number: '+63 917 666 6666',
  },
];

async function createTestUser(userData) {
  console.log(`\n📝 Creating user: ${userData.email}...`);

  try {
    // 1. Create auth user (with admin API if service key available)
    let authData, authError;

    if (supabaseServiceKey) {
      // Use Admin API to create user with auto-confirmation
      const result = await supabase.auth.admin.createUser({
        email: userData.email,
        password: userData.password,
        email_confirm: true, // Auto-confirm email
        user_metadata: {
          full_name: userData.full_name,
        },
      });
      authData = result.data;
      authError = result.error;
    } else {
      // Use regular signup (requires email confirmation)
      const result = await supabase.auth.signUp({
        email: userData.email,
        password: userData.password,
        options: {
          data: {
            full_name: userData.full_name,
          },
        },
      });
      authData = result.data;
      authError = result.error;
    }

    if (authError) {
      // Check if user already exists
      if (authError.message.includes('already registered')) {
        console.log(`⚠️  User ${userData.email} already exists`);

        // Try to sign in to get the user ID
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: userData.email,
          password: userData.password,
        });

        if (signInError) {
          throw new Error(`Could not sign in: ${signInError.message}`);
        }

        console.log(`✅ Signed in as ${userData.email}`);
        return signInData.user;
      }
      throw authError;
    }

    if (!authData.user) {
      throw new Error('User creation failed - no user returned');
    }

    console.log(`✅ Auth user created with ID: ${authData.user.id}`);

    // 2. Wait a moment for trigger to fire (if it exists)
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // 3. Check if profile was created by trigger
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .single();

    if (existingProfile) {
      console.log(`✅ Profile auto-created by trigger with role: ${existingProfile.role}`);

      // Update with our data
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          email: userData.email,
          role: userData.role,
          full_name: userData.full_name,
          assigned_territory: userData.assigned_territory,
          phone_number: userData.phone_number,
        })
        .eq('id', authData.user.id);

      if (!updateError) {
        console.log(`✅ Profile updated with role: ${userData.role}`);
      }
    } else {
      // 4. Create profile manually (trigger didn't work or doesn't exist)
      console.log(`⚠️  No profile created by trigger, creating manually...`);

      const { error: profileError } = await supabase.from('profiles').insert({
        id: authData.user.id,
        email: userData.email,
        role: userData.role,
        full_name: userData.full_name,
        assigned_territory: userData.assigned_territory,
        phone_number: userData.phone_number,
      });

      if (profileError) {
        console.log(`⚠️  Profile creation failed: ${profileError.message}`);
        console.log(`   You may need to create the profile manually in Supabase Dashboard`);
        console.log(`   User ID: ${authData.user.id}`);
      } else {
        console.log(`✅ Profile created with role: ${userData.role}`);
      }
    }

    console.log(`\n🎉 User ${userData.email} is ready!`);
    console.log(`   Email: ${userData.email}`);
    console.log(`   Password: ${userData.password}`);
    console.log(`   Role: ${userData.role}`);

    return authData.user;
  } catch (error) {
    console.error(`❌ Error creating user ${userData.email}:`, error.message);
    throw error;
  }
}

async function main() {
  console.log('🚀 Creating test users for AgentOps Mobile App\n');
  console.log('Creating 6 users (all roles): admin, sub_admin, surveyor, sales, delivery, collector');
  console.log('=' .repeat(50));

  if (!supabaseServiceKey) {
    console.log('⚠️  WARNING: SUPABASE_SERVICE_ROLE_KEY not found in .env');
    console.log('   Users will be created but emails will NOT be auto-confirmed.');
    console.log('   You have two options:');
    console.log('   1. Add SUPABASE_SERVICE_ROLE_KEY to .env and re-run this script');
    console.log('   2. Disable email confirmation in Supabase Dashboard:');
    console.log('      Authentication → Providers → Email → Disable "Enable email confirmations"');
    console.log('=' .repeat(50));
  } else {
    console.log('✅ Using service role key - emails will be auto-confirmed');
    console.log('=' .repeat(50));
  }

  for (const userData of TEST_USERS) {
    try {
      await createTestUser(userData);
    } catch (error) {
      console.error(`Failed to create ${userData.email}:`, error.message);
    }
  }

  console.log('\n' + '='.repeat(50));
  console.log('\n✨ Test user creation complete!');
  console.log('\n📱 You can now log in with any of these credentials:');
  console.log('\n👑 Admin Account:');
  console.log('  Email: admin.test@gmail.com');
  console.log('  Password: Password123!');
  console.log('  Role: admin');
  console.log('\n👤 Sub Admin Account:');
  console.log('  Email: subadmin.test@gmail.com');
  console.log('  Password: Password123!');
  console.log('  Role: sub_admin');
  console.log('\n🔍 Surveyor Account:');
  console.log('  Email: surveyor.test@gmail.com');
  console.log('  Password: Password123!');
  console.log('  Role: surveyor');
  console.log('\n💼 Sales Account:');
  console.log('  Email: sales.test@gmail.com');
  console.log('  Password: Password123!');
  console.log('  Role: sales');
  console.log('\n🚚 Delivery Account:');
  console.log('  Email: delivery.test@gmail.com');
  console.log('  Password: Password123!');
  console.log('  Role: delivery');
  console.log('\n💰 Collector Account:');
  console.log('  Email: collector.test@gmail.com');
  console.log('  Password: Password123!');
  console.log('  Role: collector\n');

  process.exit(0);
}

// Run the script
main().catch((error) => {
  console.error('💥 Fatal error:', error);
  process.exit(1);
});
