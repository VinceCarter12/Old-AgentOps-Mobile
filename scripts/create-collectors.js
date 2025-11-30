#!/usr/bin/env node

/**
 * Script to create collector users in Supabase
 * Usage: node scripts/create-collectors.js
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

// Collector user credentials
const COLLECTOR_USERS = [
  {
    email: 'collector1@agentops.com',
    password: 'Collector123!',
    role: 'collector',
    full_name: 'Maria Santos',
    phone_number: '+63 917 555 1111',
  },
  {
    email: 'collector2@agentops.com',
    password: 'Collector123!',
    role: 'collector',
    full_name: 'Juan Cruz',
    phone_number: '+63 917 555 2222',
  },
  {
    email: 'collector3@agentops.com',
    password: 'Collector123!',
    role: 'collector',
    full_name: 'Ana Reyes',
    phone_number: '+63 917 555 3333',
  },
];

async function createCollectorUser(userData) {
  console.log(`\n📝 Creating collector: ${userData.email}...`);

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

        // Try to find existing user
        if (supabaseServiceKey) {
          const { data: existingUsers } = await supabase.auth.admin.listUsers();
          const existingUser = existingUsers.users.find(u => u.email === userData.email);

          if (existingUser) {
            console.log(`✅ Found existing collector: ${userData.email}`);
            return existingUser;
          }
        } else {
          // Try to sign in
          const { data: signInData } = await supabase.auth.signInWithPassword({
            email: userData.email,
            password: userData.password,
          });

          if (signInData.user) {
            console.log(`✅ Found existing collector: ${userData.email}`);
            return signInData.user;
          }
        }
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
          role: userData.role,
          full_name: userData.full_name,
          phone_number: userData.phone_number,
          email: userData.email,
        })
        .eq('id', authData.user.id);

      if (!updateError) {
        console.log(`✅ Profile updated with collector role`);
      }
    } else {
      // 4. Create profile manually (trigger didn't work or doesn't exist)
      console.log(`⚠️  No profile created by trigger, creating manually...`);

      const { error: profileError } = await supabase.from('profiles').insert({
        id: authData.user.id,
        role: userData.role,
        full_name: userData.full_name,
        phone_number: userData.phone_number,
        email: userData.email,
      });

      if (profileError) {
        console.log(`⚠️  Profile creation failed: ${profileError.message}`);
        console.log(`   You may need to create the profile manually in Supabase Dashboard`);
        console.log(`   User ID: ${authData.user.id}`);
      } else {
        console.log(`✅ Profile created with collector role`);
      }
    }

    console.log(`\n🎉 Collector ${userData.email} is ready!`);
    console.log(`   Email: ${userData.email}`);
    console.log(`   Password: ${userData.password}`);
    console.log(`   Role: ${userData.role}`);
    console.log(`   Name: ${userData.full_name}`);
    console.log(`   Phone: ${userData.phone_number}`);

    return authData.user;
  } catch (error) {
    console.error(`❌ Error creating collector ${userData.email}:`, error.message);
    throw error;
  }
}

async function main() {
  console.log('💰 Creating Collector Users for AgentOps Mobile App\n');
  console.log('=' .repeat(60));

  if (!supabaseServiceKey) {
    console.log('⚠️  WARNING: SUPABASE_SERVICE_ROLE_KEY not found in .env');
    console.log('   Collectors will be created but emails will NOT be auto-confirmed.');
    console.log('   You have two options:');
    console.log('   1. Add SUPABASE_SERVICE_ROLE_KEY to .env and re-run this script');
    console.log('   2. Disable email confirmation in Supabase Dashboard:');
    console.log('      Authentication → Providers → Email → Disable "Enable email confirmations"');
    console.log('=' .repeat(60));
  } else {
    console.log('✅ Using service role key - emails will be auto-confirmed');
    console.log('=' .repeat(60));
  }

  for (const userData of COLLECTOR_USERS) {
    try {
      await createCollectorUser(userData);
    } catch (error) {
      console.error(`Failed to create ${userData.email}:`, error.message);
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log('\n✨ Collector account creation complete!');
  console.log('\n📱 Collectors can now log in to the Mobile App with:');
  console.log('\n💰 Collector 1:');
  console.log('  Email: collector1@agentops.com');
  console.log('  Password: Collector123!');
  console.log('  Name: Maria Santos');
  console.log('  Phone: +63 917 555 1111');
  console.log('\n💰 Collector 2:');
  console.log('  Email: collector2@agentops.com');
  console.log('  Password: Collector123!');
  console.log('  Name: Juan Cruz');
  console.log('  Phone: +63 917 555 2222');
  console.log('\n💰 Collector 3:');
  console.log('  Email: collector3@agentops.com');
  console.log('  Password: Collector123!');
  console.log('  Name: Ana Reyes');
  console.log('  Phone: +63 917 555 3333');
  console.log('\n💡 Tip: Edit this script to add more collectors');
  console.log('📝 Next: Test the collector features in the mobile app\n');

  process.exit(0);
}

// Run the script
main().catch((error) => {
  console.error('💥 Fatal error:', error);
  process.exit(1);
});
