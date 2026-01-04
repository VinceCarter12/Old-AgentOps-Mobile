import React from 'react';
import { XStack, YStack, Text, Button } from 'tamagui';
import { X, Download } from '@tamagui/lucide-icons';
import { openAppStore } from '../services/versionService';

interface OptionalUpdateBannerProps {
  visible: boolean;
  onDismiss: () => void;
  message?: string;
  latestVersion: string;
}

export function OptionalUpdateBanner({
  visible,
  onDismiss,
  message,
  latestVersion,
}: OptionalUpdateBannerProps) {
  if (!visible) return null;

  const handleUpdate = async () => {
    await openAppStore();
  };

  return (
    <YStack
      backgroundColor="$blue3"
      borderBottomWidth={1}
      borderBottomColor="$blue6"
      padding="$3"
      gap="$2"
    >
      <XStack justifyContent="space-between" alignItems="flex-start" gap="$2">
        <XStack flex={1} alignItems="center" gap="$2">
          <Download size={20} color="$blue10" />
          <YStack flex={1}>
            <Text fontSize="$3" fontWeight="600" color="$blue12">
              New Version Available
            </Text>
            <Text fontSize="$2" color="$blue11" marginTop="$1">
              {message || `Version ${latestVersion} is now available`}
            </Text>
          </YStack>
        </XStack>

        <Button
          size="$2"
          chromeless
          circular
          onPress={onDismiss}
          icon={<X size={16} color="$gray11" />}
        />
      </XStack>

      <XStack gap="$2" marginTop="$1">
        <Button
          size="$3"
          flex={1}
          theme="blue"
          onPress={handleUpdate}
          backgroundColor="$blue10"
          pressStyle={{ backgroundColor: '$blue11' }}
        >
          <Text color="white" fontSize="$3" fontWeight="600">
            Update
          </Text>
        </Button>

        <Button
          size="$3"
          flex={1}
          onPress={onDismiss}
          backgroundColor="$gray4"
          pressStyle={{ backgroundColor: '$gray5' }}
        >
          <Text color="$gray11" fontSize="$3">
            Later
          </Text>
        </Button>
      </XStack>
    </YStack>
  );
}
