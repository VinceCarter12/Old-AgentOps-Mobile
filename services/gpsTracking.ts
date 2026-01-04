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

    // Insert GPS points directly into Supabase
    const { data, error } = await supabase
      .from('gps_tracking_points')
      .insert(queue.map(point => ({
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
    console.log(`✅ Successfully synced ${queue.length} GPS points to Supabase`);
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

    // Request permissions
    const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
    console.log('📍 Foreground permission status:', foregroundStatus);
    if (foregroundStatus !== 'granted') {
      console.error('❌ Foreground location permission not granted');
      return false;
    }

    // Skip background permission for Expo Go - it won't work anyway
    console.log('⚠️ Skipping background permission (not supported in Expo Go)');
    console.log('📱 GPS will only track when app is open (foreground mode)');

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

    // Start FOREGROUND-ONLY location tracking (Expo Go compatible)
    console.log('🎯 Starting FOREGROUND location tracking (Expo Go mode)');
    console.log('⚠️ This will ONLY work when the app is OPEN');

    locationSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 10000, // Update every 10 seconds
        distanceInterval: 10, // Or when moved 10 meters
      },
      async (location) => {
        console.log('🎯 Foreground location update received!');
        console.log('📌 Location:', {
          lat: location.coords.latitude,
          lng: location.coords.longitude,
          accuracy: location.coords.accuracy
        });

        try {
          // Get tracking session info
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
      }
    );

    console.log('✅ GPS tracking started successfully (FOREGROUND ONLY)!');
    console.log('📱 Keep the app OPEN to collect GPS points');
    console.log('⚠️ GPS tracking will STOP if you minimize/close the app');
    return true;
  } catch (error) {
    console.error('❌ Error starting GPS tracking:', error);
    return false;
  }
}

// Stop GPS tracking
export async function stopGPSTracking(): Promise<void> {
  try {
    // Stop foreground location subscription
    if (locationSubscription) {
      locationSubscription.remove();
      locationSubscription = null;
      console.log('✅ Foreground location subscription stopped');
    } else {
      console.log('⚠️ No active location subscription to stop');
    }

    // Final sync attempt
    await syncQueuedPoints();

    // Clear tracking session
    await AsyncStorage.removeItem('tracking_user_id');
    await AsyncStorage.removeItem('tracking_attendance_id');
    await AsyncStorage.setItem('tracking_active', 'false');

    console.log('GPS tracking stopped');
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
