import { useEffect } from 'react';
import { Stack } from "expo-router";
import { TamaguiProvider, PortalProvider } from 'tamagui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import config from '../tamagui.config';
import { offlineSyncService } from '../lib/offlineSync';
import { initializePushNotifications } from '../lib/pushNotifications';

export default function RootLayout() {
  useEffect(() => {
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

  return (
    <SafeAreaProvider>
      <TamaguiProvider config={config}>
        <PortalProvider shouldAddRootHost>
          <Stack>
            {/* Hide header for all screens */}
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="dashboard" options={{ headerShown: false }} />
            <Stack.Screen name="account" options={{ headerShown: false }} />
            <Stack.Screen name="announcement" options={{ headerShown: false }} />
            <Stack.Screen name="map" options={{ headerShown: false }} />
            <Stack.Screen name="survey" options={{ headerShown: false }} />
            <Stack.Screen name="sales" options={{ headerShown: false }} />
            <Stack.Screen name="attendance" options={{ headerShown: false }} />
            <Stack.Screen name="collector" options={{ headerShown: false }} />
          </Stack>
        </PortalProvider>
      </TamaguiProvider>
    </SafeAreaProvider>
  );
}