#!/usr/bin/env node

/**
 * Script to add/fix collector profile
 * Usage: node scripts/fix-collector-profile.js
 */

require('dotenv').config({ path: '.env' });
const { createClient } = require('@supabase/supabase-js');

// Supabase credentials from .env
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Error: Missing Supabase credentials in .env file');
  console.error('Make sure EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set');
  process.exit(1);
}

// Use service role key for admin operations
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function fixCollectorProfile() {
  console.log('🔧 Fixing Collector Profile\n');
  console.log('=' .repeat(60));

  try {
    // 1. Find the collector user in auth.users
    console.log('📝 Looking for collector.test@gmail.com in auth.users...');

    const { data: { users }, error: listError } = await supabase.auth.admin.listUsers();

    if (listError) throw listError;

    const collectorUser = users.find(u => u.email === 'collector.test@gmail.com');

    if (!collectorUser) {
      console.error('❌ User collector.test@gmail.com not found in auth.users');
      console.log('\n💡 Please create the user first:');
      console.log('   node scripts/create-test-user.js');
      process.exit(1);
    }

    console.log(`✅ Found user ID: ${collectorUser.id}`);

    // 2. Check if profile exists
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', collectorUser.id)
      .single();

    if (existingProfile) {
      // Update existing profile
      console.log('📝 Profile exists, updating to collector role...');

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          role: 'collector',
          full_name: 'Sarah Collector',
          phone_number: '+63 917 666 6666',
          email: 'collector.test@gmail.com',
        })
        .eq('id', collectorUser.id);

      if (updateError) throw updateError;

      console.log('✅ Profile updated to collector role');
    } else {
      // Create new profile
      console.log('📝 No profile found, creating new one...');

      const { error: insertError } = await supabase
        .from('profiles')
        .insert({
          id: collectorUser.id,
          email: 'collector.test@gmail.com',
          full_name: 'Sarah Collector',
          phone_number: '+63 917 666 6666',
          role: 'collector',
        });

      if (insertError) throw insertError;

      console.log('✅ Profile created with collector role');
    }

    // 3. Verify
    const { data: verifyProfile, error: verifyError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', collectorUser.id)
      .single();

    if (verifyError) throw verifyError;

    console.log('\n' + '='.repeat(60));
    console.log('🎉 Collector profile is ready!');
    console.log('\n📋 Profile Details:');
    console.log(`   ID: ${verifyProfile.id}`);
    console.log(`   Email: ${verifyProfile.email}`);
    console.log(`   Name: ${verifyProfile.full_name}`);
    console.log(`   Role: ${verifyProfile.role}`);
    console.log(`   Phone: ${verifyProfile.phone_number}`);
    console.log('\n📱 You can now login with:');
    console.log('   Email: collector.test@gmail.com');
    console.log('   Password: Password123!');
    console.log('');

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

// Run
fixCollectorProfile();
