import { useState, useEffect } from 'react';
import { View, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { WifiOff, Cloud, RefreshCw, AlertCircle } from '@tamagui/lucide-icons';
import { offlineSyncService, SyncStatus } from '../lib/offlineSync';

export default function SyncStatusIndicator() {
  const [status, setStatus] = useState<SyncStatus>({
    isOnline: true,
    isSyncing: false,
    pendingCount: 0,
    failedCount: 0,
    lastSyncTime: null,
  });
  const [pulseAnim] = useState(new Animated.Value(1));

  useEffect(() => {
    // Listen for status changes
    const handleStatusChange = (newStatus: SyncStatus) => {
      setStatus(newStatus);
    };

    offlineSyncService.addListener(handleStatusChange);

    // Pulse animation when syncing
    if (status.isSyncing) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }

    return () => {
      offlineSyncService.removeListener(handleStatusChange);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.isSyncing]);

  const handleManualSync = async () => {
    if (!status.isSyncing && status.isOnline) {
      await offlineSyncService.syncPendingItems();
    }
  };

  // Don't show if online and nothing pending
  if (status.isOnline && status.pendingCount === 0 && status.failedCount === 0) {
    return null;
  }

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={handleManualSync}
      activeOpacity={0.8}
      disabled={status.isSyncing || !status.isOnline}
    >
      <View
        style={[
          styles.badge,
          {
            backgroundColor: !status.isOnline
              ? '#f59e0b'
              : status.isSyncing
              ? '#3b82f6'
              : status.failedCount > 0
              ? '#ef4444'
              : '#10b981',
          },
        ]}
      >
        <XStack alignItems="center" gap="$2" paddingHorizontal="$3" paddingVertical="$2">
          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            {!status.isOnline ? (
              <WifiOff size={16} color="white" />
            ) : status.isSyncing ? (
              <RefreshCw size={16} color="white" />
            ) : status.failedCount > 0 ? (
              <AlertCircle size={16} color="white" />
            ) : (
              <Cloud size={16} color="white" />
            )}
          </Animated.View>

          <YStack>
            <Text fontSize={12} fontWeight="700" color="white">
              {!status.isOnline
                ? 'Offline Mode'
                : status.isSyncing
                ? 'Syncing...'
                : status.failedCount > 0
                ? `${status.failedCount} Failed`
                : status.pendingCount > 0
                ? `${status.pendingCount} Pending`
                : 'Synced'}
            </Text>
            {status.pendingCount > 0 && !status.isSyncing && (
              <Text fontSize={10} color="white" opacity={0.9}>
                {status.isOnline ? 'Tap to sync now' : 'Will sync when online'}
              </Text>
            )}
          </YStack>
        </XStack>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    alignItems: 'center',
    paddingTop: 50,
  },
  badge: {
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
});
