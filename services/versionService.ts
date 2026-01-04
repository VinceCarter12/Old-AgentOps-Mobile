import { supabase } from '../lib/supabase';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { determineUpdateStatus, UpdateStatus } from '../lib/versionCompare';

export interface AppConfig {
  platform: 'android' | 'ios';
  minimum_version: string;
  latest_version: string;
  force_update: boolean;
  update_message: string | null;
  store_url: string | null;
}

/**
 * Get current app version from app.json via expo-constants
 */
export function getCurrentAppVersion(): string {
  return Constants.expoConfig?.version || '1.0.0';
}

/**
 * Get current platform
 */
export function getCurrentPlatform(): 'android' | 'ios' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

/**
 * Fetch version configuration from Supabase with timeout
 */
export async function fetchVersionConfig(): Promise<AppConfig | null> {
  try {
    const platform = getCurrentPlatform();

    // Create timeout promise
    const timeout = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 3000); // 3 second timeout
    });

    // Race between fetch and timeout
    const result = await Promise.race([
      supabase
        .from('app_config')
        .select('*')
        .eq('platform', platform)
        .eq('is_active', true)
        .single(),
      timeout.then(() => ({ data: null, error: { message: 'Timeout' } as any }))
    ]);

    const { data, error } = result || { data: null, error: null };

    if (error) {
      // Only log if it's not a "no rows" error or timeout (which are expected)
      if (error.code !== 'PGRST116' && error.message !== 'Timeout') {
        if (__DEV__) {
          console.log('Version config fetch error:', error.message);
        }
      }
      return null;
    }

    return data as AppConfig;
  } catch (error) {
    // Fail silently - app should continue working even if version check fails
    return null;
  }
}

/**
 * Check if app needs update
 */
export async function checkForUpdate(): Promise<UpdateStatus | null> {
  try {
    const config = await fetchVersionConfig();

    if (!config) {
      // Silently skip - version check is optional, app should work without it
      return null;
    }

    const currentVersion = getCurrentAppVersion();
    const updateStatus = determineUpdateStatus(
      currentVersion,
      config.minimum_version,
      config.latest_version,
      config.force_update
    );

    return {
      ...updateStatus,
      message: config.update_message || undefined,
    };
  } catch (error) {
    // Fail silently - version check failure shouldn't break the app
    if (__DEV__) {
      console.log('Update check failed:', error);
    }
    return null;
  }
}

/**
 * Get the appropriate store URL for current platform
 */
export async function getStoreUrl(): Promise<string> {
  const config = await fetchVersionConfig();

  if (config?.store_url) {
    return config.store_url;
  }

  // Fallback URLs based on package name
  const platform = getCurrentPlatform();
  const packageName = Constants.expoConfig?.android?.package || 'com.johnbrew.agentopsmobile';

  if (platform === 'android') {
    return `market://details?id=${packageName}`;
  } else {
    // For iOS, you'll need to replace with actual App Store ID once published
    return `https://apps.apple.com/app/id{YOUR_APP_ID}`;
  }
}

/**
 * Open the app store for update
 */
export async function openAppStore(): Promise<void> {
  try {
    const storeUrl = await getStoreUrl();
    const canOpen = await Linking.canOpenURL(storeUrl);

    if (canOpen) {
      await Linking.openURL(storeUrl);
    } else {
      console.error('Cannot open store URL:', storeUrl);

      // Fallback to web URL for Android
      if (getCurrentPlatform() === 'android') {
        const packageName = Constants.expoConfig?.android?.package || 'com.johnbrew.agentopsmobile';
        const webUrl = `https://play.google.com/store/apps/details?id=${packageName}`;
        await Linking.openURL(webUrl);
      }
    }
  } catch (error) {
    console.error('Error opening app store:', error);
  }
}

/**
 * Cache last update check time to avoid too frequent checks
 */
let lastCheckTime: number = 0;
const CHECK_INTERVAL = 30 * 60 * 1000; // 30 minutes

/**
 * Check if enough time has passed since last check
 */
export function shouldCheckForUpdate(): boolean {
  const now = Date.now();
  const timeSinceLastCheck = now - lastCheckTime;
  return timeSinceLastCheck >= CHECK_INTERVAL;
}

/**
 * Update last check time
 */
export function updateLastCheckTime(): void {
  lastCheckTime = Date.now();
}

/**
 * Force a version check regardless of last check time
 */
export async function forceVersionCheck(): Promise<UpdateStatus | null> {
  updateLastCheckTime();
  return await checkForUpdate();
}
