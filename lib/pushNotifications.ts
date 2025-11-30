import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform, Alert } from 'react-native';
import { supabase } from './supabase';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

interface PushNotificationState {
  expoPushToken: string | null;
  notification: Notifications.Notification | null;
}

class PushNotificationService {
  private state: PushNotificationState = {
    expoPushToken: null,
    notification: null,
  };

  private notificationListener: any;
  private responseListener: any;

  /**
   * Initialize push notifications
   * Request permissions and register device for push tokens
   */
  async initialize(): Promise<string | null> {
    try {
      console.log('Initializing push notifications...');

      // Request permissions
      const token = await this.registerForPushNotificationsAsync();

      if (token) {
        this.state.expoPushToken = token;
        console.log('Push token registered successfully');

        // Save token to Supabase
        await this.savePushTokenToDatabase(token);

        // Set up notification listeners
        this.setupNotificationListeners();
      } else {
        console.log('Push notifications initialized (local notifications only)');
        // Still set up listeners for local notifications
        this.setupNotificationListeners();
      }

      return token;
    } catch (error) {
      console.log('Push notifications unavailable:', error.message);
      // Still set up local notification listeners
      try {
        this.setupNotificationListeners();
      } catch (listenerError) {
        console.log('Could not set up notification listeners');
      }
      return null;
    }
  }

  /**
   * Register for push notifications and get Expo push token
   */
  private async registerForPushNotificationsAsync(): Promise<string | null> {
    try {
      // Check if running in Expo Go
      if (!Device.isDevice) {
        console.log('Push notifications require a physical device or development build');
        return null;
      }

      // Get existing permission status
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      // Request permission if not granted
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      // Check if permission was granted
      if (finalStatus !== 'granted') {
        console.log('Push notification permission not granted');
        return null;
      }

      // Try to get Expo push token (will fail in Expo Go, that's OK)
      try {
        const tokenData = await Notifications.getExpoPushTokenAsync({
          projectId: 'your-project-id', // Only works in development builds, not Expo Go
        });
        return tokenData.data;
      } catch (tokenError) {
        // This is expected in Expo Go - just log and continue
        console.log('Push token unavailable (use development build for push notifications)');
        return null;
      }

      // Configure notification channel for Android (only if we got a token)
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'default',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#58a375',
        });

        // Create collection notifications channel
        await Notifications.setNotificationChannelAsync('collections', {
          name: 'Collection Reminders',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#58a375',
          sound: 'default',
        });

        // Create sync notifications channel
        await Notifications.setNotificationChannelAsync('sync', {
          name: 'Data Sync',
          importance: Notifications.AndroidImportance.LOW,
          vibrationPattern: [0, 100],
          lightColor: '#58a375',
        });
      }

      return null; // No token in Expo Go, but that's OK
    } catch (error) {
      console.log('Push notifications not available:', error.message);
      return null;
    }
  }

  /**
   * Save push token to Supabase database
   */
  private async savePushTokenToDatabase(token: string): Promise<void> {
    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        console.log('No user logged in, skipping token save');
        return;
      }

      // Upsert push token
      const { error } = await supabase
        .from('push_tokens')
        .upsert({
          user_id: user.id,
          push_token: token,
          device_type: Platform.OS,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'user_id',
        });

      if (error) {
        console.error('Error saving push token:', error);
      } else {
        console.log('Push token saved successfully');
      }
    } catch (error) {
      console.error('Error in savePushTokenToDatabase:', error);
    }
  }

  /**
   * Set up listeners for incoming notifications
   */
  private setupNotificationListeners(): void {
    // Listener for notifications received while app is foregrounded
    this.notificationListener = Notifications.addNotificationReceivedListener(notification => {
      console.log('Notification received:', notification);
      this.state.notification = notification;
      this.handleNotificationReceived(notification);
    });

    // Listener for when user taps on notification
    this.responseListener = Notifications.addNotificationResponseReceivedListener(response => {
      console.log('Notification tapped:', response);
      this.handleNotificationResponse(response);
    });
  }

  /**
   * Handle notification received while app is open
   */
  private handleNotificationReceived(notification: Notifications.Notification): void {
    const { request } = notification;
    const { content } = request;

    // You can customize handling based on notification data
    console.log('Notification title:', content.title);
    console.log('Notification body:', content.body);
    console.log('Notification data:', content.data);
  }

  /**
   * Handle user tapping on notification
   */
  private handleNotificationResponse(response: Notifications.NotificationResponse): void {
    const { notification } = response;
    const { data } = notification.request.content;

    // Handle different notification types
    if (data?.type === 'collection_reminder') {
      // Navigate to collection screen
      console.log('Navigate to collection screen for store:', data.storeId);
      // You can emit events here to navigate in your app
    } else if (data?.type === 'sync_complete') {
      // Show sync completion message
      console.log('Sync completed:', data.message);
    }
  }

  /**
   * Schedule a local notification
   */
  async scheduleLocalNotification(
    title: string,
    body: string,
    data?: any,
    trigger?: Notifications.NotificationTriggerInput
  ): Promise<string> {
    try {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data: data || {},
          sound: 'default',
        },
        trigger: trigger || null, // null means show immediately
      });

      return id;
    } catch (error) {
      console.error('Error scheduling notification:', error);
      throw error;
    }
  }

  /**
   * Schedule a collection reminder notification
   */
  async scheduleCollectionReminder(
    storeName: string,
    storeId: string,
    amount: number,
    triggerDate: Date
  ): Promise<string> {
    return this.scheduleLocalNotification(
      'Collection Reminder',
      `Collect ₱${amount.toFixed(2)} from ${storeName}`,
      {
        type: 'collection_reminder',
        storeId,
        storeName,
        amount,
      },
      {
        date: triggerDate,
      }
    );
  }

  /**
   * Cancel a scheduled notification
   */
  async cancelNotification(notificationId: string): Promise<void> {
    try {
      await Notifications.cancelScheduledNotificationAsync(notificationId);
    } catch (error) {
      console.error('Error canceling notification:', error);
    }
  }

  /**
   * Cancel all scheduled notifications
   */
  async cancelAllNotifications(): Promise<void> {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch (error) {
      console.error('Error canceling all notifications:', error);
    }
  }

  /**
   * Get all scheduled notifications
   */
  async getScheduledNotifications(): Promise<Notifications.NotificationRequest[]> {
    try {
      return await Notifications.getAllScheduledNotificationsAsync();
    } catch (error) {
      console.error('Error getting scheduled notifications:', error);
      return [];
    }
  }

  /**
   * Show notification when offline sync completes
   */
  async notifySyncComplete(successCount: number, failedCount: number): Promise<void> {
    if (successCount > 0) {
      await this.scheduleLocalNotification(
        'Sync Complete',
        `${successCount} collection${successCount > 1 ? 's' : ''} synced successfully!`,
        {
          type: 'sync_complete',
          successCount,
          failedCount,
        }
      );
    }

    if (failedCount > 0) {
      await this.scheduleLocalNotification(
        'Sync Failed',
        `${failedCount} collection${failedCount > 1 ? 's' : ''} failed to sync. Please check your connection.`,
        {
          type: 'sync_failed',
          failedCount,
        }
      );
    }
  }

  /**
   * Clean up listeners
   */
  cleanup(): void {
    if (this.notificationListener) {
      Notifications.removeNotificationSubscription(this.notificationListener);
    }
    if (this.responseListener) {
      Notifications.removeNotificationSubscription(this.responseListener);
    }
  }

  /**
   * Get current push token
   */
  getPushToken(): string | null {
    return this.state.expoPushToken;
  }

  /**
   * Get last received notification
   */
  getLastNotification(): Notifications.Notification | null {
    return this.state.notification;
  }
}

export const pushNotificationService = new PushNotificationService();

/**
 * Initialize push notifications (call this in app startup)
 */
export async function initializePushNotifications(): Promise<void> {
  try {
    await pushNotificationService.initialize();
  } catch (error) {
    console.error('Failed to initialize push notifications:', error);
  }
}
