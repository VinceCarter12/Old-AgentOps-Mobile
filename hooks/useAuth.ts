import { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { User, UserRole } from '../types/user';
import { Session } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { offlineSyncService } from '../lib/offlineSync';
import { offlineStorage } from '../lib/offlineStorage';

export const useAuth = () => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        fetchUserProfile(session.user.email!);
      } else {
        setLoading(false);
      }
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user) {
        fetchUserProfile(session.user.email!);
      } else {
        setUser(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchUserProfile = async (userEmail: string) => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', userEmail)
        .single();

      if (error) throw error;

      if (data) {
        setUser({
          id: data.id,
          email: data.email,
          role: data.role.toLowerCase() as UserRole,
          fullName: data.name,
          phone: null,
          avatar: data.avatar,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch user profile');
    } finally {
      setLoading(false);
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      setLoading(true);
      setError(null);
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign in');
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const signUp = async (email: string, password: string, fullName: string, role: UserRole) => {
    try {
      setLoading(true);
      setError(null);
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            role,
          },
        },
      });
      if (error) throw error;
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign up');
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    try {
      setLoading(true);

      // Clear all offline data before signing out
      console.log('Clearing all offline data on logout...');

      // IMPORTANT: Sign out from Supabase FIRST to clear auth tokens
      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      // Clear offline sync service data (SQLite)
      await offlineSyncService.clearAllData();

      // Clear offline storage data (AsyncStorage)
      await offlineStorage.clearAllOfflineData();

      // Clear all user-specific AsyncStorage data
      await AsyncStorage.multiRemove([
        'cached_user_profile',
        'cached_user_email',
        'cached_user_id',
        'cached_user_info',
        'cached_map_stores',
        'cached_map_surveys',
        'cached_announcements',
        'cached_assigned_stores',
        'read_announcements',
        'announcements_last_read',
        'tracking_user_id',
        'tracking_attendance_id',
        'tracking_active',
        'supabase_session',
        '@update_banner_dismissed',
      ]);

      // Clear ALL Supabase auth tokens (in case there are project-specific keys)
      const allKeys = await AsyncStorage.getAllKeys();
      const supabaseKeys = allKeys.filter(key => key.startsWith('sb-') || key.includes('supabase'));
      if (supabaseKeys.length > 0) {
        await AsyncStorage.multiRemove(supabaseKeys);
      }

      console.log('All offline data and auth tokens cleared');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign out');
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return {
    user,
    session,
    loading,
    error,
    signIn,
    signUp,
    signOut,
  };
};
