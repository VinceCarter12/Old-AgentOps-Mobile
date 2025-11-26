import { Stack } from "expo-router";
import { TamaguiProvider } from 'tamagui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import config from '../tamagui.config';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <TamaguiProvider config={config}>
        <Stack>
          {/* Hide header for login, show it for other pages if you want */}
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="dashboard" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="survey" options={{ headerShown: false }} />
        </Stack>
      </TamaguiProvider>
    </SafeAreaProvider>
  );
}