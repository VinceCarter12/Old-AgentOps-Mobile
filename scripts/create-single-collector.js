#!/usr/bin/env node

/**
 * Script to create a single collector user
 * Usage: node scripts/create-single-collector.js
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

async function createCollector() {
  console.log('💰 Creating Collector User\n');
  console.log('=' .repeat(60));

  const userData = {
    email: 'collector.test@gmail.com',
    password: 'Password123!',
    role: 'collector',
    full_name: 'Sarah Collector',
    phone_number: '+63 917 666 6666',
  };

  try {
    // 1. Create auth user
    console.log(`📝 Creating auth user: ${userData.email}...`);

    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: userData.email,
      password: userData.password,
      email_confirm: true,
      user_metadata: {
        full_name: userData.full_name,
      },
    });

    if (authError) {
      if (authError.message.includes('already registered')) {
        console.log('⚠️  User already exists in auth, trying to update profile...');

        // Get existing user
        const { data: { users } } = await supabase.auth.admin.listUsers();
        const existingUser = users.find(u => u.email === userData.email);

        if (!existingUser) {
          throw new Error('User exists but could not be found');
        }

        // Check/create profile
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', existingUser.id)
          .single();

        if (profile) {
          // Update profile
          const { error: updateError } = await supabase
            .from('profiles')
            .update({
              role: userData.role,
              full_name: userData.full_name,
              phone_number: userData.phone_number,
              email: userData.email,
            })
            .eq('id', existingUser.id);

          if (updateError) throw updateError;
          console.log('✅ Profile updated');
        } else {
          // Create profile
          const { error: insertError } = await supabase
            .from('profiles')
            .insert({
              id: existingUser.id,
              email: userData.email,
              full_name: userData.full_name,
              phone_number: userData.phone_number,
              role: userData.role,
            });

          if (insertError) throw insertError;
          console.log('✅ Profile created');
        }

        console.log('\n🎉 Collector user is ready!');
        console.log('   Email: collector.test@gmail.com');
        console.log('   Password: Password123!');
        process.exit(0);
      }
      throw authError;
    }

    if (!authData.user) {
      throw new Error('User creation failed');
    }

    console.log(`✅ Auth user created: ${authData.user.id}`);

    // 2. Wait for trigger
    await new Promise(resolve => setTimeout(resolve, 1500));

    // 3. Check if profile exists
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .single();

    if (profile) {
      // Update profile
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          role: userData.role,
          full_name: userData.full_name,
          phone_number: userData.phone_number,
          email: userData.email,
        })
        .eq('id', authData.user.id);

      if (updateError) throw updateError;
      console.log('✅ Profile updated');
    } else {
      // Create profile
      const { error: insertError } = await supabase
        .from('profiles')
        .insert({
          id: authData.user.id,
          email: userData.email,
          full_name: userData.full_name,
          phone_number: userData.phone_number,
          role: userData.role,
        });

      if (insertError) throw insertError;
      console.log('✅ Profile created');
    }

    console.log('\n' + '='.repeat(60));
    console.log('🎉 Collector user successfully created!');
    console.log('\n📱 Login with:');
    console.log('   Email: collector.test@gmail.com');
    console.log('   Password: Password123!');
    console.log('   Role: collector');
    console.log('');

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('\nDetails:', error);
    process.exit(1);
  }
}

// Run
createCollector();
