import { useEffect } from 'react';
import { Stack } from "expo-router";
import { TamaguiProvider } from 'tamagui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import config from '../tamagui.config';
import { offlineSyncService } from '../lib/offlineSync';

export default function RootLayout() {
  useEffect(() => {
    // Initialize offline sync service when app starts
    offlineSyncService.initialize().catch((error) => {
      console.error('Failed to initialize offline sync:', error);
    });
  }, []);

  return (
    <SafeAreaProvider>
      <TamaguiProvider config={config}>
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
        </Stack>
      </TamaguiProvider>
    </SafeAreaProvider>
  );
}