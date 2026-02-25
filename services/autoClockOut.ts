import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { stopGPSTracking } from './gpsTracking';

const AUTO_CLOCK_OUT_TIME = '17:30'; // 5:30 PM in 24-hour format
const AUTO_CLOCK_OUT_CHECK_KEY = 'last_auto_clockout_check';

interface AutoClockOutResult {
  clockedOut: boolean;
  reason: 'auto' | 'manual' | 'none';
  timestamp?: string;
  location?: { lat: number; lng: number };
}

/**
 * Check if current time is past 5:30 PM and auto clock-out if needed
 */
export async function checkAndAutoClockOut(userId: string): Promise<AutoClockOutResult> {
  try {
    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    const today = now.toISOString().split('T')[0];

    console.log('🕐 Checking auto clock-out...', { currentTime, autoClockOutTime: AUTO_CLOCK_OUT_TIME });

    // Check if we've already done auto clock-out today
    const lastCheckDate = await AsyncStorage.getItem(AUTO_CLOCK_OUT_CHECK_KEY);
    if (lastCheckDate === today) {
      console.log('✅ Auto clock-out already processed today');
      return { clockedOut: false, reason: 'none' };
    }

    // Check if current time is >= 5:30 PM
    if (currentTime < AUTO_CLOCK_OUT_TIME) {
      console.log('⏰ Not yet 5:30 PM - no auto clock-out needed');
      return { clockedOut: false, reason: 'none' };
    }

    // Check if user has an active attendance record (clocked in but not clocked out)
    const { data: attendanceRecords, error: fetchError } = await supabase
      .from('attendance')
      .select('*')
      .eq('user_id', userId)
      .eq('work_date', today)
      .is('clock_out_time', null)
      .single();

    if (fetchError || !attendanceRecords) {
      console.log('ℹ️ No active attendance record - user already clocked out or never clocked in');
      // Mark as checked so we don't keep checking
      await AsyncStorage.setItem(AUTO_CLOCK_OUT_CHECK_KEY, today);
      return { clockedOut: false, reason: 'none' };
    }

    console.log('⚠️ User forgot to clock out! Initiating auto clock-out at 5:30 PM...');

    // Get current location for clock-out
    let clockOutLat: number | null = null;
    let clockOutLong: number | null = null;

    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status === 'granted') {
        const location = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        clockOutLat = location.coords.latitude;
        clockOutLong = location.coords.longitude;
        console.log('📍 Auto clock-out location captured:', { lat: clockOutLat, lng: clockOutLong });
      } else {
        console.log('⚠️ No location permission - auto clock-out without location');
      }
    } catch (locError) {
      console.error('❌ Error getting location for auto clock-out:', locError);
    }

    // Perform auto clock-out
    const clockOutTime = new Date();
    clockOutTime.setHours(17, 30, 0, 0); // Set to exactly 5:30 PM

    const { error: updateError } = await supabase
      .from('attendance')
      .update({
        clock_out_time: clockOutTime.toISOString(),
        clock_out_lat: clockOutLat,
        clock_out_long: clockOutLong,
        auto_clocked_out: true, // Flag to indicate this was automatic
      })
      .eq('id', attendanceRecords.id);

    if (updateError) {
      console.error('❌ Error updating attendance for auto clock-out:', updateError);
      return { clockedOut: false, reason: 'none' };
    }

    // Stop GPS tracking
    await stopGPSTracking();

    // Mark as checked for today
    await AsyncStorage.setItem(AUTO_CLOCK_OUT_CHECK_KEY, today);

    console.log('✅ Auto clock-out successful at 5:30 PM');

    return {
      clockedOut: true,
      reason: 'auto',
      timestamp: clockOutTime.toISOString(),
      location: clockOutLat && clockOutLong ? { lat: clockOutLat, lng: clockOutLong } : undefined,
    };
  } catch (error) {
    console.error('❌ Error in auto clock-out check:', error);
    return { clockedOut: false, reason: 'none' };
  }
}

/**
 * Schedule periodic checks for auto clock-out
 * Should be called when app starts or when user clocks in
 */
export function startAutoClockOutMonitoring(userId: string): NodeJS.Timeout {
  console.log('🔄 Starting auto clock-out monitoring...');

  // Check immediately
  checkAndAutoClockOut(userId);

  // Check every 5 minutes
  const interval = setInterval(() => {
    checkAndAutoClockOut(userId);
  }, 5 * 60 * 1000); // 5 minutes

  return interval;
}

/**
 * Stop auto clock-out monitoring
 */
export function stopAutoClockOutMonitoring(interval: NodeJS.Timeout): void {
  if (interval) {
    clearInterval(interval);
    console.log('⏹️ Auto clock-out monitoring stopped');
  }
}

/**
 * Reset the auto clock-out check (for testing purposes)
 */
export async function resetAutoClockOutCheck(): Promise<void> {
  await AsyncStorage.removeItem(AUTO_CLOCK_OUT_CHECK_KEY);
  console.log('🔄 Auto clock-out check reset');
}

/**
 * Check if attendance was auto-clocked out
 */
export async function wasAutoClockOut(attendanceId: number): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('attendance')
      .select('auto_clocked_out')
      .eq('id', attendanceId)
      .single();

    if (error || !data) {
      return false;
    }

    return data.auto_clocked_out === true;
  } catch (error) {
    console.error('Error checking auto clock-out status:', error);
    return false;
  }
}
