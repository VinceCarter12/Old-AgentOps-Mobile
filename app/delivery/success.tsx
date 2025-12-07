import { useEffect } from 'react';
import { TouchableOpacity, StyleSheet, View } from 'react-native';
import { YStack, XStack, Text } from 'tamagui';
import { CheckCircle, Home, Package, Calendar } from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';

const PRIMARY_GREEN = '#2b805c';

export default function DeliverySuccessScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { orderNumber, receiverName } = useLocalSearchParams();

  useEffect(() => {
    // Play success haptic feedback
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  const handleBackToDashboard = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.replace('/delivery');
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <YStack flex={1} backgroundColor="#f8fafc">
        {/* Header */}
        <LinearGradient
          colors={['#1e5c44', '#2b805c']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.header, { paddingTop: insets.top + 20 }]}
        >
          <View style={styles.headerContent}>
            <Text fontSize={15} color="white" opacity={0.85} fontWeight="600" letterSpacing={0.5}>
              DELIVERY COMPLETED
            </Text>
          </View>
        </LinearGradient>

        {/* Success Content */}
        <YStack flex={1} justifyContent="center" alignItems="center" padding="$6">
          {/* Success Icon */}
          <View style={styles.successIconContainer}>
            <View style={styles.successIconInner}>
              <CheckCircle size={80} color={PRIMARY_GREEN} strokeWidth={2.5} />
            </View>
            <View style={styles.pulseRing1} />
            <View style={styles.pulseRing2} />
          </View>

          {/* Success Message */}
          <YStack alignItems="center" gap="$3" marginTop="$6" marginBottom="$8">
            <Text fontSize={32} fontWeight="900" color="#1e293b" letterSpacing={-1} textAlign="center">
              Delivery Complete!
            </Text>
            <Text fontSize={17} color="#64748b" textAlign="center" lineHeight={24} paddingHorizontal="$4" fontWeight="500">
              Your delivery has been successfully completed and recorded in the system.
            </Text>
          </YStack>

          {/* Delivery Details Card */}
          <View style={styles.detailsCard}>
            <YStack gap="$4">
              {/* Order Number */}
              <XStack alignItems="center" gap="$3">
                <View style={styles.detailIconContainer}>
                  <Package size={20} color={PRIMARY_GREEN} strokeWidth={2.5} />
                </View>
                <YStack flex={1}>
                  <Text fontSize={13} color="#64748b" fontWeight="600" marginBottom="$1">
                    ORDER NUMBER
                  </Text>
                  <Text fontSize={18} fontWeight="800" color="#1e293b" letterSpacing={-0.3}>
                    {orderNumber || 'N/A'}
                  </Text>
                </YStack>
              </XStack>

              <View style={styles.divider} />

              {/* Receiver Name */}
              {receiverName && (
                <>
                  <XStack alignItems="center" gap="$3">
                    <View style={styles.detailIconContainer}>
                      <CheckCircle size={20} color={PRIMARY_GREEN} strokeWidth={2.5} />
                    </View>
                    <YStack flex={1}>
                      <Text fontSize={13} color="#64748b" fontWeight="600" marginBottom="$1">
                        RECEIVED BY
                      </Text>
                      <Text fontSize={18} fontWeight="800" color="#1e293b" letterSpacing={-0.3}>
                        {receiverName}
                      </Text>
                    </YStack>
                  </XStack>

                  <View style={styles.divider} />
                </>
              )}

              {/* Completion Time */}
              <XStack alignItems="center" gap="$3">
                <View style={styles.detailIconContainer}>
                  <Calendar size={20} color={PRIMARY_GREEN} strokeWidth={2.5} />
                </View>
                <YStack flex={1}>
                  <Text fontSize={13} color="#64748b" fontWeight="600" marginBottom="$1">
                    COMPLETED AT
                  </Text>
                  <Text fontSize={18} fontWeight="800" color="#1e293b" letterSpacing={-0.3}>
                    {format(new Date(), 'MMM d, yyyy • h:mm a')}
                  </Text>
                </YStack>
              </XStack>
            </YStack>
          </View>

          {/* Success Badge */}
          <View style={styles.successBadge}>
            <Text fontSize={13} fontWeight="800" color="#065f46" letterSpacing={0.5}>
              ✓ PROOF OF DELIVERY SAVED
            </Text>
          </View>

          {/* Back to Dashboard Button */}
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBackToDashboard}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={['#2b805c', '#1e5c44']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.backButtonGradient}
            >
              <Home size={24} color="white" strokeWidth={2.5} />
              <Text fontSize={18} fontWeight="800" color="white" letterSpacing={-0.3}>
                Back to Dashboard
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </YStack>
      </YStack>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: 24,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 8,
  },
  headerContent: {
    alignItems: 'center',
    paddingTop: 8,
  },
  successIconContainer: {
    position: 'relative',
    width: 160,
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
  },
  successIconInner: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: PRIMARY_GREEN,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
    zIndex: 2,
  },
  pulseRing1: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: PRIMARY_GREEN,
    opacity: 0.1,
    zIndex: 1,
  },
  pulseRing2: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: PRIMARY_GREEN,
    opacity: 0.05,
    zIndex: 0,
  },
  detailsCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    marginBottom: 24,
  },
  detailIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
  },
  successBadge: {
    backgroundColor: '#d1fae5',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#a7f3d0',
    marginBottom: 32,
  },
  backButton: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: PRIMARY_GREEN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  backButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 20,
    paddingHorizontal: 32,
  },
});
