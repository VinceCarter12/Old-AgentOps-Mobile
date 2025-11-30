import { useEffect } from 'react';
import { Stack } from "expo-router";
import { TamaguiProvider, PortalProvider } from 'tamagui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import config from '../tamagui.config';
import { offlineSyncService } from '../lib/offlineSync';
import { initializePushNotifications } from '../lib/pushNotifications';

export default function RootLayout() {
  console.log('RootLayout: Rendering');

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
          <Stack screenOptions={{ headerShown: false }} />
        </PortalProvider>
      </TamaguiProvider>
    </SafeAreaProvider>
  );
}