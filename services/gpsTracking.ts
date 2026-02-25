import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from '../lib/supabase';

const LOCATION_TASK_NAME = 'background-location-task';
const GPS_QUEUE_KEY = 'gps_queue';
const SYNC_INTERVAL = 60000; // Sync every 60 seconds when online

// Store the location subscription for foreground tracking
let locationSubscription: Location.LocationSubscription | null = null;

interface GPSPoint {
  user_id: number;
  attendance_id: number;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: string;
  speed: number | null;
  heading: number | null;
}

// Define the background location task
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }: any) => {
  console.log('🎯 Background location task triggered!');

  if (error) {
    console.error('❌ Background location error:', error);
    return;
  }

  if (data) {
    const { locations } = data;
    console.log('📍 Received location update, locations count:', locations?.length);

    if (!locations || locations.length === 0) {
      console.log('⚠️ No locations in data');
      return;
    }

    const location = locations[0];
    console.log('📌 Location:', {
      lat: location.coords.latitude,
      lng: location.coords.longitude,
      accuracy: location.coords.accuracy
    });

    try {
      // Get current user and attendance info from storage
      const userId = await AsyncStorage.getItem('tracking_user_id');
      const attendanceId = await AsyncStorage.getItem('tracking_attendance_id');

      console.log('👤 Tracking session - User ID:', userId, 'Attendance ID:', attendanceId);

      if (!userId || !attendanceId) {
        console.log('⚠️ No tracking session active - skipping GPS point');
        return;
      }

      const gpsPoint: GPSPoint = {
        user_id: parseInt(userId),
        attendance_id: parseInt(attendanceId),
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy,
        timestamp: new Date(location.timestamp).toISOString(),
        speed: location.coords.speed,
        heading: location.coords.heading,
      };

      console.log('💾 Adding GPS point to queue:', gpsPoint);

      // Add to queue
      await addToQueue(gpsPoint);

      // Try to sync if online
      const netInfo = await NetInfo.fetch();
      if (netInfo.isConnected) {
        console.log('🌐 Online - attempting to sync');
        await syncQueuedPoints();
      } else {
        console.log('📵 Offline - GPS point queued for later sync');
      }
    } catch (err) {
      console.error('❌ Error processing location:', err);
    }
  } else {
    console.log('⚠️ No data received in background task');
  }
});

// Add GPS point to local queue
async function addToQueue(point: GPSPoint): Promise<void> {
  try {
    const queueJson = await AsyncStorage.getItem(GPS_QUEUE_KEY);
    const queue: GPSPoint[] = queueJson ? JSON.parse(queueJson) : [];
    queue.push(point);
    await AsyncStorage.setItem(GPS_QUEUE_KEY, JSON.stringify(queue));
    console.log(`GPS point queued. Queue size: ${queue.length}`);
  } catch (error) {
    console.error('Error adding to GPS queue:', error);
  }
}

// Sync queued GPS points to Supabase
export async function syncQueuedPoints(): Promise<void> {
  try {
    const queueJson = await AsyncStorage.getItem(GPS_QUEUE_KEY);
    if (!queueJson) {
      console.log('No GPS points in queue to sync');
      return;
    }

    const queue: GPSPoint[] = JSON.parse(queueJson);
    if (queue.length === 0) {
      console.log('Queue is empty');
      return;
    }

    console.log(`📍 Syncing ${queue.length} GPS points to Supabase...`);
    console.log('First point sample:', JSON.stringify(queue[0], null, 2));

    // Check authentication
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      console.error('❌ No active session - cannot sync GPS points');
      return;
    }
    console.log('✅ Session valid, user:', session.user.email);

    // Validate attendance IDs exist before inserting
    const attendanceIds = [...new Set(queue.map(p => p.attendance_id))];
    const { data: validAttendances } = await supabase
      .from('attendance')
      .select('id')
      .in('id', attendanceIds);

    const validAttendanceIds = new Set(validAttendances?.map(a => a.id) || []);

    // Filter out GPS points with invalid attendance IDs
    const validPoints = queue.filter(point => validAttendanceIds.has(point.attendance_id));
    const invalidPoints = queue.filter(point => !validAttendanceIds.has(point.attendance_id));

    if (invalidPoints.length > 0) {
      console.warn(`⚠️ Skipping ${invalidPoints.length} GPS points with invalid attendance IDs`);
    }

    if (validPoints.length === 0) {
      console.log('ℹ️ No valid GPS points to sync, clearing queue');
      await AsyncStorage.setItem(GPS_QUEUE_KEY, JSON.stringify([]));
      return;
    }

    // Insert only valid GPS points into Supabase
    const { data, error } = await supabase
      .from('gps_tracking_points')
      .insert(validPoints.map(point => ({
        user_id: point.user_id,
        attendance_id: point.attendance_id,
        latitude: point.latitude,
        longitude: point.longitude,
        accuracy: point.accuracy,
        timestamp: point.timestamp,
        speed: point.speed,
        heading: point.heading,
        synced_at: new Date().toISOString(),
      })));

    if (error) {
      console.error('❌ Error syncing GPS points to Supabase:', error);
      console.error('Error details:', JSON.stringify(error, null, 2));
      return;
    }

    // Clear the queue on successful sync
    await AsyncStorage.setItem(GPS_QUEUE_KEY, JSON.stringify([]));
    console.log(`✅ Successfully synced ${validPoints.length} GPS points to Supabase`);
  } catch (error) {
    console.error('❌ Exception while syncing GPS points:', error);
  }
}

// Start GPS tracking
export async function startGPSTracking(
  userId: number,
  attendanceId: number
): Promise<boolean> {
  try {
    console.log('🚀 Starting GPS tracking for user:', userId, 'attendance:', attendanceId);

    // Request foreground permissions
    const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
    console.log('📍 Foreground permission status:', foregroundStatus);
    if (foregroundStatus !== 'granted') {
      console.error('❌ Foreground location permission not granted');
      return false;
    }

    // Request background permissions
    const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
    console.log('📍 Background permission status:', backgroundStatus);
    if (backgroundStatus !== 'granted') {
      console.warn('⚠️ Background location permission not granted - tracking will only work in foreground');
    }

    // Store tracking session info
    await AsyncStorage.setItem('tracking_user_id', userId.toString());
    await AsyncStorage.setItem('tracking_attendance_id', attendanceId.toString());
    await AsyncStorage.setItem('tracking_active', 'true');
    console.log('💾 Tracking session stored in AsyncStorage');

    // Stop any existing subscription
    if (locationSubscription) {
      console.log('⚠️ GPS tracking already running, stopping first...');
      locationSubscription.remove();
      locationSubscription = null;
    }

    // Check if background task is already registered
    const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
    if (isRegistered) {
      console.log('⚠️ Background task already registered, stopping first...');
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    }

    // Start BACKGROUND location tracking with notification
    console.log('🎯 Starting BACKGROUND location tracking');
    await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 10000, // Update every 10 seconds
      distanceInterval: 10, // Or when moved 10 meters
      foregroundService: {
        notificationTitle: '🚚 Shift Hours Active',
        notificationBody: 'Tracking your route - GPS points being collected',
        notificationColor: '#58a375',
      },
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
    });

    console.log('✅ Background GPS tracking started successfully!');
    console.log('📱 Tracking will continue even when app is minimized/closed');
    console.log('🔔 Notification will show "Shift Hours Active"');
    return true;
  } catch (error) {
    console.error('❌ Error starting GPS tracking:', error);
    return false;
  }
}

// Stop GPS tracking
export async function stopGPSTracking(): Promise<void> {
  try {
    // Stop background location task if registered
    const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
    if (isRegistered) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
      console.log('✅ Background location tracking stopped');
    }

    // Stop foreground location subscription
    if (locationSubscription) {
      locationSubscription.remove();
      locationSubscription = null;
      console.log('✅ Foreground location subscription stopped');
    }

    // Final sync attempt
    await syncQueuedPoints();

    // Clear tracking session
    await AsyncStorage.removeItem('tracking_user_id');
    await AsyncStorage.removeItem('tracking_attendance_id');
    await AsyncStorage.setItem('tracking_active', 'false');

    console.log('✅ GPS tracking stopped - Notification removed');
  } catch (error) {
    console.error('Error stopping GPS tracking:', error);
    // Still clear tracking session even if stop fails
    try {
      await AsyncStorage.removeItem('tracking_user_id');
      await AsyncStorage.removeItem('tracking_attendance_id');
      await AsyncStorage.setItem('tracking_active', 'false');
    } catch (cleanupError) {
      console.error('Error during cleanup:', cleanupError);
    }
  }
}

// Check if tracking is active
export async function isTrackingActive(): Promise<boolean> {
  try {
    const active = await AsyncStorage.getItem('tracking_active');
    return active === 'true';
  } catch (error) {
    return false;
  }
}

// Get queue size (for debugging/display)
export async function getQueueSize(): Promise<number> {
  try {
    const queueJson = await AsyncStorage.getItem(GPS_QUEUE_KEY);
    if (!queueJson) return 0;
    const queue: GPSPoint[] = JSON.parse(queueJson);
    return queue.length;
  } catch (error) {
    return 0;
  }
}

// Get queued points (for debugging)
export async function getQueuedPoints(): Promise<GPSPoint[]> {
  try {
    const queueJson = await AsyncStorage.getItem(GPS_QUEUE_KEY);
    if (!queueJson) return [];
    return JSON.parse(queueJson);
  } catch (error) {
    return [];
  }
}

// Force sync now (for testing)
export async function forceSyncNow(): Promise<boolean> {
  console.log('🔄 Force syncing GPS points...');
  try {
    await syncQueuedPoints();
    return true;
  } catch (error) {
    console.error('Force sync failed:', error);
    return false;
  }
}

// Setup periodic sync when app is in foreground
let syncInterval: NodeJS.Timeout | null = null;

export function startPeriodicSync(): void {
  if (syncInterval) return;

  syncInterval = setInterval(async () => {
    const netInfo = await NetInfo.fetch();
    if (netInfo.isConnected) {
      await syncQueuedPoints();
    }
  }, SYNC_INTERVAL);

  console.log('Periodic sync started');
}

export function stopPeriodicSync(): void {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
    console.log('Periodic sync stopped');
  }
}
