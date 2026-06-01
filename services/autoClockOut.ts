import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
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

    // Use Philippine timezone (Asia/Manila, UTC+8) for all date/time computations
    const phDateTimeString = now.toLocaleString('en-US', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const [datePart, timePart] = phDateTimeString.split(', ');
    const [phMonth, phDay, phYear] = datePart.split('/');
    const [phHours, phMinutes] = timePart.split(':');
    const today = `${phYear}-${phMonth}-${phDay}`;
    const currentTime = `${phHours}:${phMinutes}`;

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
      .from('attendance_sessions')
      .select('*')
      .eq('user_id', parseInt(userId))
      .eq('work_date', today)
      .is('clock_out_time', null)
      .single();

    if (fetchError || !attendanceRecords) {
      console.log('ℹ️ No active attendance record - user already clocked out or never clocked in');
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

    // PH local time string matching the format used throughout the rest of the app
    const clockOutTime = `${phYear}-${phMonth}-${phDay} 17:30:00.000`;

    const { error: updateError } = await supabase
      .from('attendance_sessions')
      .update({
        clock_out_time: clockOutTime,
        clock_out_lat: clockOutLat,
        clock_out_long: clockOutLong,
      })
      .eq('id', attendanceRecords.id);

    if (updateError) {
      console.error('❌ Error updating attendance for auto clock-out:', updateError);
      return { clockedOut: false, reason: 'none' };
    }

    // Update AsyncStorage cache so loadTodayAttendance reads the completed session
    const cacheKey = `attendance_sessions_${today}`;
    const cached = await AsyncStorage.getItem(cacheKey);
    if (cached) {
      const sessions = JSON.parse(cached);
      const updated = sessions.map((s: any) =>
        s.id === attendanceRecords.id ? { ...s, clock_out_time: clockOutTime } : s,
      );
      await AsyncStorage.setItem(cacheKey, JSON.stringify(updated));
    }

    // Stop GPS tracking
    await stopGPSTracking();

    // Mark as checked for today
    await AsyncStorage.setItem(AUTO_CLOCK_OUT_CHECK_KEY, today);

    console.log('✅ Auto clock-out successful at 5:30 PM');

    return {
      clockedOut: true,
      reason: 'auto',
      timestamp: clockOutTime,
      location: clockOutLat && clockOutLong ? { lat: clockOutLat, lng: clockOutLong } : undefined,
    };
  } catch (error) {
    console.error('❌ Error in auto clock-out check:', error);
    return { clockedOut: false, reason: 'none' };
  }
}


/**
 * Reset the auto clock-out check (for testing purposes)
 */
export async function resetAutoClockOutCheck(): Promise<void> {
  await AsyncStorage.removeItem(AUTO_CLOCK_OUT_CHECK_KEY);
  console.log('🔄 Auto clock-out check reset');
}

const CLOCK_OUT_REMINDER_KEY = 'clock_out_reminder_id';

/**
 * Schedule a local notification at 5:30 PM today reminding the user to clock out.
 * Call this when the user clocks in. Safe to call multiple times — cancels any
 * existing reminder before scheduling a new one.
 */
export async function scheduleClockOutReminder(): Promise<void> {
  await cancelClockOutReminder();

  const now = new Date();
  const reminderTime = new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })}T17:30:00+08:00`);

  if (now >= reminderTime) {
    console.log('ℹ️ Already past 5:30 PM — no reminder scheduled');
    return;
  }

  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: '⏰ Time to Clock Out',
        body: "It's 5:30 PM — don't forget to clock out of your shift.",
        data: { type: 'clock_out_reminder' },
        sound: 'default',
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminderTime },
    });
    await AsyncStorage.setItem(CLOCK_OUT_REMINDER_KEY, id);
    console.log('🔔 Clock-out reminder scheduled for 5:30 PM');
  } catch (error) {
    console.error('Failed to schedule clock-out reminder:', error);
  }
}

/**
 * Cancel the pending clock-out reminder notification (call on clock-out).
 */
export async function cancelClockOutReminder(): Promise<void> {
  const id = await AsyncStorage.getItem(CLOCK_OUT_REMINDER_KEY);
  if (id) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch { /* already fired or cancelled */ }
    await AsyncStorage.removeItem(CLOCK_OUT_REMINDER_KEY);
    console.log('🔕 Clock-out reminder cancelled');
  }
}
