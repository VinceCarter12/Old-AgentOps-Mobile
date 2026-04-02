import { useEffect, useState } from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { XStack, Text, YStack } from 'tamagui';
import { WifiOff, RefreshCw, CheckCircle, AlertCircle, Wifi } from '@tamagui/lucide-icons';
import { offlineSyncService, SyncStatus } from '../lib/offlineSync';

export function SyncStatusBanner() {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const updateStatus = (newStatus: SyncStatus) => {
      setStatus(newStatus);
      // Auto-collapse when sync completes
      if (!newStatus.isSyncing && newStatus.pendingCount === 0) {
        setTimeout(() => setIsExpanded(false), 3000);
      }
    };

    offlineSyncService.addListener(updateStatus);

    return () => {
      offlineSyncService.removeListener(updateStatus);
    };
  }, []);

  // TEMPORARILY DISABLED: Hide banner during development/testing
  // Remove this to re-enable offline sync banners

  // Suppress unused variable warnings for now since feature is disabled
  const handlePress = () => {
    if (status && (status.pendingCount > 0 || status.failedCount > 0)) {
      setIsExpanded(!isExpanded);
    }
  };

  const handleRetry = () => {
    offlineSyncService.syncPendingItems();
  };

  return null;

  /* eslint-disable no-unreachable */
  // Don't show banner until initialized
  if (!status) {
    return null;
  }

  // Don't show banner if everything is synced and online
  if (status.isOnline && status.pendingCount === 0 && status.failedCount === 0 && !status.isSyncing) {
    return null;
  }

  const getStatusColor = () => {
    if (status.failedCount > 0) return '#EF4444'; // Red
    if (!status.isOnline) return '#F59E0B'; // Orange
    if (status.isSyncing) return '#3B82F6'; // Blue
    if (status.pendingCount > 0) return '#F59E0B'; // Orange
    return '#10B981'; // Green
  };

  const getStatusIcon = () => {
    const color = 'white';
    const size = 16;

    if (status.failedCount > 0) return <AlertCircle size={size} color={color} />;
    if (!status.isOnline) return <WifiOff size={size} color={color} />;
    if (status.isSyncing) return <RefreshCw size={size} color={color} />;
    if (status.pendingCount > 0) return <RefreshCw size={size} color={color} />;
    return <CheckCircle size={size} color={color} />;
  };

  const getStatusMessage = () => {
    if (status.failedCount > 0) return `${status.failedCount} failed to sync`;
    if (!status.isOnline) return 'Offline - Changes saved locally';
    if (status.isSyncing) return 'Syncing...';
    if (status.pendingCount > 0) return `${status.pendingCount} items pending`;
    return 'All synced';
  };

  // Suppress warnings - these functions are used in the unreachable code below
  void handlePress;
  void handleRetry;
  void getStatusColor;
  void getStatusIcon;
  void getStatusMessage;

  return (
    <TouchableOpacity activeOpacity={0.8}>
      <YStack
        backgroundColor={getStatusColor()}
        paddingHorizontal="$4"
        paddingVertical="$2"
        style={styles.banner}
      >
        <XStack alignItems="center" gap="$2" justifyContent="space-between">
          <XStack alignItems="center" gap="$2" flex={1}>
            {getStatusIcon()}
            <Text color="white" fontSize="$3" fontWeight="600" flex={1}>
              {getStatusMessage()}
            </Text>
          </XStack>

          {status.pendingCount > 0 && (
            <YStack
              backgroundColor="rgba(255,255,255,0.3)"
              paddingHorizontal="$2"
              paddingVertical="$1"
              borderRadius="$2"
            >
              <Text color="white" fontSize="$2" fontWeight="700">
                {status.pendingCount}
              </Text>
            </YStack>
          )}

          {status.isOnline && (
            <Wifi size={16} color="white" />
          )}
        </XStack>

        {isExpanded && (
          <YStack marginTop="$2" gap="$2">
            <XStack justifyContent="space-between" alignItems="center">
              <Text color="white" fontSize="$2" opacity={0.9}>
                {status.pendingCount} pending • {status.failedCount} failed
              </Text>

              {(status.failedCount > 0 || status.pendingCount > 0) && !status.isSyncing && (
                <TouchableOpacity onPress={handleRetry}>
                  <XStack
                    backgroundColor="rgba(255,255,255,0.2)"
                    paddingHorizontal="$3"
                    paddingVertical="$1"
                    borderRadius="$2"
                    alignItems="center"
                    gap="$1"
                  >
                    <RefreshCw size={14} color="white" />
                    <Text color="white" fontSize="$2" fontWeight="600">
                      Retry
                    </Text>
                  </XStack>
                </TouchableOpacity>
              )}
            </XStack>

            {status.lastSyncTime && (
              <Text color="white" fontSize="$1" opacity={0.7}>
                Last synced: {new Date(status.lastSyncTime).toLocaleTimeString()}
              </Text>
            )}
          </YStack>
        )}
      </YStack>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
});
/* eslint-enable no-unreachable */
