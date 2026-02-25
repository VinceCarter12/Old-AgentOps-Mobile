import { Stack } from 'expo-router';

export default function SalesLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="visit" options={{ headerShown: false }} />
      <Stack.Screen name="activities" options={{ headerShown: false }} />
      <Stack.Screen name="add-activity" options={{ headerShown: false }} />
      <Stack.Screen name="assigned-stores" options={{ headerShown: false, title: 'Assigned Stores' }} />
      <Stack.Screen name="store-details" options={{ headerShown: false, title: 'Store Details' }} />
      <Stack.Screen name="record-visit" options={{ headerShown: false, title: 'Record Visit' }} />
      <Stack.Screen name="record-activity" options={{ headerShown: false, title: 'Record Activity' }} />
    </Stack>
  );
}
