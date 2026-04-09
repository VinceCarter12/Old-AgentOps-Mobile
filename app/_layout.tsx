import { useEffect } from 'react';
import { Stack } from "expo-router";
import { TamaguiProvider, PortalProvider } from 'tamagui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import config from '../tamagui.config';
import { offlineSyncService } from '../lib/offlineSync';
import { initializePushNotifications } from '../lib/pushNotifications';
import { useVersionCheck } from '../hooks/useVersionCheck';
import { ForceUpdateModal } from '../components/ForceUpdateModal';
import { OptionalUpdateBanner } from '../components/OptionalUpdateBanner';
import { ErrorBoundary } from '../components/ErrorBoundary';

export default function RootLayout() {
  console.log('RootLayout: Rendering');

  // Version check hook for OTA updates
  const {
    updateStatus,
    showForcedUpdate,
    showOptionalUpdate,
    dismissBanner,
  } = useVersionCheck();

  useEffect(() => {
    console.log('RootLayout: Mount effect running');

    // Initialize services when app starts
    const initializeServices = async () => {
      try {
        // Initialize offline sync service
        await offlineSyncService.initialize();
        console.log('Offline sync initialized');

        // Initialize push notifications
        await initializePushNotifications();
        console.log('Push notifications initialized');
      } catch (error) {
        console.error('Failed to initialize services:', error);
      }
    };

    initializeServices();
  }, []);

  console.log('RootLayout: Returning JSX');

  return (
    <SafeAreaProvider>
      <TamaguiProvider config={config}>
        <PortalProvider shouldAddRootHost>
          {/* Optional update banner */}
          {showOptionalUpdate && updateStatus && (
            <OptionalUpdateBanner
              visible={showOptionalUpdate}
              latestVersion={updateStatus.latestVersion}
              onDismiss={dismissBanner}
            />
          )}

          <ErrorBoundary>
            <Stack screenOptions={{ headerShown: false }} />
          </ErrorBoundary>

          {/* Force update modal (blocks app if update is required) */}
          {showForcedUpdate && updateStatus && (
            <ForceUpdateModal
              visible={showForcedUpdate}
              currentVersion={updateStatus.currentVersion}
              requiredVersion={updateStatus.latestVersion}
            />
          )}
        </PortalProvider>
      </TamaguiProvider>
    </SafeAreaProvider>
  );
}