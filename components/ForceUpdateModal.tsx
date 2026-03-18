import React from 'react';
import { Modal, StyleSheet, Image, BackHandler } from 'react-native';
import { YStack, Text, Button } from 'tamagui';
import { openAppStore } from '../services/versionService';

interface ForceUpdateModalProps {
  visible: boolean;
  message?: string;
  currentVersion: string;
  requiredVersion: string;
}

export function ForceUpdateModal({
  visible,
  message,
  currentVersion,
  requiredVersion,
}: ForceUpdateModalProps) {
  // Prevent back button from closing modal on Android
  React.useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      return visible; // Return true to prevent default back behavior
    });

    return () => backHandler.remove();
  }, [visible]);

  const handleUpdate = async () => {
    await openAppStore();
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      statusBarTranslucent
    >
      <YStack flex={1} backgroundColor="$background" justifyContent="center" alignItems="center" padding="$4">
        {/* App Icon/Logo */}
        <YStack marginBottom="$6" alignItems="center">
          <Image
            source={require('../assets/icons/app-icon.png')}
            style={styles.appIcon}
            resizeMode="contain"
          />
        </YStack>

        {/* Title */}
        <Text fontSize="$8" fontWeight="bold" marginBottom="$3" textAlign="center">
          Update Required
        </Text>

        {/* Message */}
        <Text
          fontSize="$5"
          color="$gray11"
          textAlign="center"
          marginBottom="$6"
          paddingHorizontal="$4"
        >
          {message || 'A new version of the app is required to continue. Please update to the latest version.'}
        </Text>

        {/* Version Info */}
        <YStack gap="$2" marginBottom="$8" alignItems="center">
          <Text fontSize="$3" color="$gray10">
            Current Version: {currentVersion}
          </Text>
          <Text fontSize="$3" color="$gray10">
            Required Version: {requiredVersion}
          </Text>
        </YStack>

        {/* Update Button */}
        <Button
          size="$5"
          theme="blue"
          onPress={handleUpdate}
          width="80%"
          maxWidth={400}
          backgroundColor="$blue10"
          pressStyle={{ backgroundColor: '$blue11' }}
        >
          <Text color="white" fontWeight="bold" fontSize="$5">
            Update Now
          </Text>
        </Button>

        {/* Info Text */}
        <Text
          fontSize="$2"
          color="$gray9"
          textAlign="center"
          marginTop="$6"
          paddingHorizontal="$4"
        >
          You&apos;ll be redirected to the app store to download the latest version.
        </Text>
      </YStack>
    </Modal>
  );
}

const styles = StyleSheet.create({
  appIcon: {
    width: 120,
    height: 120,
    borderRadius: 24,
  },
});
