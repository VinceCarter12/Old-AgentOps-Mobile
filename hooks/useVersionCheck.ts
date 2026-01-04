import { useState, useEffect, useCallback } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  checkForUpdate,
  shouldCheckForUpdate,
  updateLastCheckTime,
} from '../services/versionService';
import { UpdateStatus } from '../lib/versionCompare';

const BANNER_DISMISSED_KEY = '@update_banner_dismissed';
const DISMISS_DURATION = 24 * 60 * 60 * 1000; // 24 hours

export function useVersionCheck() {
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Check if banner was previously dismissed
  const checkBannerDismissal = useCallback(async () => {
    try {
      const dismissedAt = await AsyncStorage.getItem(BANNER_DISMISSED_KEY);
      if (dismissedAt) {
        const timeSinceDismiss = Date.now() - parseInt(dismissedAt, 10);
        if (timeSinceDismiss < DISMISS_DURATION) {
          setBannerDismissed(true);
          return true;
        } else {
          // Clear old dismissal
          await AsyncStorage.removeItem(BANNER_DISMISSED_KEY);
        }
      }
      return false;
    } catch (error) {
      console.error('Error checking banner dismissal:', error);
      return false;
    }
  }, []);

  // Perform version check with timeout
  const performVersionCheck = useCallback(async (force: boolean = false) => {
    try {
      // Skip if not enough time has passed (unless forced)
      if (!force && !shouldCheckForUpdate()) {
        setLoading(false);
        return;
      }

      setLoading(true);

      // Add timeout to prevent blocking
      const timeoutPromise = new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), 5000); // 5 second timeout
      });

      const status = await Promise.race([
        checkForUpdate(),
        timeoutPromise
      ]);

      if (status) {
        setUpdateStatus(status);
        updateLastCheckTime();

        // Check if banner should be shown for optional updates
        if (status.optionalUpdate) {
          await checkBannerDismissal();
        }
      }
    } catch (error) {
      // Silently fail - don't block app
      if (__DEV__) {
        console.log('Version check failed:', error);
      }
    } finally {
      setLoading(false);
    }
  }, [checkBannerDismissal]);

  // Initial check on mount - non-blocking
  useEffect(() => {
    // Run version check without blocking render
    setTimeout(() => {
      performVersionCheck();
    }, 0);
  }, []); // Empty deps - only run once on mount

  // Check when app comes to foreground
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        performVersionCheck();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [performVersionCheck]);

  // Periodic check every 30 minutes while app is active
  useEffect(() => {
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') {
        performVersionCheck();
      }
    }, 30 * 60 * 1000); // 30 minutes

    return () => clearInterval(interval);
  }, [performVersionCheck]);

  // Dismiss optional update banner
  const dismissBanner = useCallback(async () => {
    try {
      await AsyncStorage.setItem(BANNER_DISMISSED_KEY, Date.now().toString());
      setBannerDismissed(true);
    } catch (error) {
      console.error('Error dismissing banner:', error);
    }
  }, []);

  // Force a version check (useful for manual refresh)
  const forceCheck = useCallback(() => {
    performVersionCheck(true);
  }, [performVersionCheck]);

  return {
    updateStatus,
    loading,
    showForcedUpdate: updateStatus?.forceUpdate || false,
    showOptionalUpdate: updateStatus?.optionalUpdate && !bannerDismissed,
    dismissBanner,
    forceCheck,
  };
}
