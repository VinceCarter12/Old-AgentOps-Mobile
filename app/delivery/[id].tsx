import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, Alert, Linking, StyleSheet, View } from 'react-native';
import { YStack, XStack, Text, Spinner, TextArea } from 'tamagui';
import {
  ArrowLeft,
  Package,
  MapPin,
  Calendar,
  Truck,
  CheckCircle,
  XCircle,
  Camera,
  AlertCircle,
  Navigation,
  FileText,
  Phone
} from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { format } from 'date-fns';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';

const PRIMARY_GREEN = '#2b805c';

interface DeliveryOrder {
  id: string;
  order_number: string;
  status: string;
  delivery_date: string;
  total_items: number;
  items_description: string;
  delivery_notes: string | null;
  special_instructions: string | null;
  store: {
    store_name: string;
    address: string;
    contact_person: string | null;
    contact_number: string | null;
  };
  created_at: string;
}

export default function DeliveryDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams();
  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<DeliveryOrder | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [showFailureModal, setShowFailureModal] = useState(false);
  const [failureReason, setFailureReason] = useState('');

  useEffect(() => {
    fetchOrderDetails();
  }, [id]);

  const fetchOrderDetails = async () => {
    try {
      const { data, error } = await supabase
        .from('delivery_orders')
        .select(`
          *,
          store:stores!store_id (
            store_name,
            address,
            contact_person,
            contact_number
          )
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      setOrder(data as any);
    } catch (error: any) {
      console.error('Error fetching order:', error);
      Alert.alert('Error', 'Failed to load order details');
    } finally {
      setLoading(false);
    }
  };

  const handleStartDelivery = async () => {
    setActionLoading(true);
    try {
      // Get current GPS location
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Error', 'Location permission is required to start delivery');
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const location = {
        latitude: currentLocation.coords.latitude,
        longitude: currentLocation.coords.longitude,
      };

      const { error } = await supabase
        .from('delivery_orders')
        .update({
          status: 'IN_TRANSIT',
          started_at: new Date().toISOString(),
          time_out: new Date().toISOString(),
          start_latitude: location.latitude,
          start_longitude: location.longitude,
        })
        .eq('id', id);

      if (error) throw error;

      Alert.alert('Success', 'Delivery started! GPS location captured.');
      fetchOrderDetails();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to start delivery');
    } finally {
      setActionLoading(false);
    }
  };

  const handleNavigate = async (app: 'google' | 'waze') => {
    if (!order) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const address = encodeURIComponent(order.store.address);
      let url = '';

      if (app === 'waze') {
        url = `waze://?q=${address}`;
      } else {
        url = `https://www.google.com/maps/search/?api=1&query=${address}`;
      }

      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        if (app === 'waze') {
          Alert.alert('Waze Not Installed', 'Please install Waze app to use this feature');
        } else {
          Alert.alert('Error', 'Unable to open maps');
        }
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to open navigation');
    }
  };

  const handleCallStore = () => {
    if (!order?.store.contact_number) {
      Alert.alert('No Contact Number', 'This store does not have a contact number on file');
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Linking.openURL(`tel:${order.store.contact_number}`);
  };

  const handleMarkDelivered = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(`/delivery/${id}/proof`);
  };

  const handleMarkFailed = async () => {
    if (!failureReason.trim()) {
      Alert.alert('Error', 'Please provide a failure reason');
      return;
    }

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('delivery_orders')
        .update({
          status: 'FAILED',
          failed_at: new Date().toISOString(),
          failure_reason: failureReason.trim(),
        })
        .eq('id', id);

      if (error) throw error;

      Alert.alert('Success', 'Delivery marked as failed');
      setShowFailureModal(false);
      setFailureReason('');
      fetchOrderDetails();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusInfo = (status: string) => {
    switch (status) {
      case 'ASSIGNED':
        return { label: 'Pending', color: '#f59e0b', bgColor: '#fef3c7' };
      case 'IN_TRANSIT':
        return { label: 'In Transit', color: '#8b5cf6', bgColor: '#ede9fe' };
      case 'DELIVERED':
        return { label: 'Delivered', color: '#10b981', bgColor: '#d1fae5' };
      case 'FAILED':
        return { label: 'Failed', color: '#ef4444', bgColor: '#fee2e2' };
      default:
        return { label: status, color: '#6b7280', bgColor: '#f3f4f6' };
    }
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f8fafc">
        <Spinner size="large" color={PRIMARY_GREEN} />
        <Text marginTop="$4" color="#64748b" fontSize={15}>Loading order details...</Text>
      </YStack>
    );
  }

  if (!order) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f8fafc" padding="$4">
        <View style={styles.errorIconContainer}>
          <AlertCircle size={40} color="#ef4444" />
        </View>
        <Text fontSize={20} fontWeight="700" color="#1e293b" marginTop="$4">
          Order Not Found
        </Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Text style={styles.buttonText}>Go Back</Text>
        </TouchableOpacity>
      </YStack>
    );
  }

  const statusInfo = getStatusInfo(order.status);

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <YStack flex={1} backgroundColor="#f8fafc">
        {/* Header */}
        <LinearGradient
          colors={['#1e5c44', '#2b805c']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.header, { paddingTop: insets.top + 12 }]}
        >
          <XStack alignItems="center" gap="$3" marginBottom="$3">
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.back();
              }}
              style={styles.backButton}
              activeOpacity={0.7}
            >
              <ArrowLeft size={22} color="white" />
            </TouchableOpacity>
            <YStack flex={1}>
              <Text fontSize={22} fontWeight="800" color="white">
                {order.order_number}
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
                <Text fontSize={11} fontWeight="700" color="white">
                  {statusInfo.label.toUpperCase()}
                </Text>
              </View>
            </YStack>
          </XStack>
        </LinearGradient>

        <ScrollView showsVerticalScrollIndicator={false}>
          <YStack padding="$4" gap="$3" paddingBottom="$8">
            {/* Store Information */}
            <View style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <View style={styles.iconContainer}>
                  <MapPin size={20} color={PRIMARY_GREEN} />
                </View>
                <Text fontSize={18} fontWeight="700" color="#1e293b">
                  Delivery Location
                </Text>
              </XStack>

              <YStack gap="$2" marginBottom="$3">
                <Text fontSize={17} fontWeight="700" color="#1e293b">
                  {order.store.store_name}
                </Text>
                <Text fontSize={14} color="#64748b" lineHeight={20}>
                  {order.store.address}
                </Text>
                {order.store.contact_person && (
                  <Text fontSize={13} color="#64748b">
                    Contact: {order.store.contact_person}
                  </Text>
                )}
              </YStack>

              <XStack gap="$2">
                <TouchableOpacity
                  style={[styles.navButton, { backgroundColor: '#4285F4' }]}
                  onPress={() => handleNavigate('google')}
                  activeOpacity={0.8}
                >
                  <Navigation size={18} color="white" />
                  <Text fontSize={14} fontWeight="700" color="white">
                    Google Maps
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.navButton, { backgroundColor: '#33CCFF' }]}
                  onPress={() => handleNavigate('waze')}
                  activeOpacity={0.8}
                >
                  <Navigation size={18} color="white" />
                  <Text fontSize={14} fontWeight="700" color="white">
                    Waze
                  </Text>
                </TouchableOpacity>

                {order.store.contact_number && (
                  <TouchableOpacity
                    style={[styles.navButton, { backgroundColor: '#10b981', paddingHorizontal: 12 }]}
                    onPress={handleCallStore}
                    activeOpacity={0.8}
                  >
                    <Phone size={18} color="white" />
                  </TouchableOpacity>
                )}
              </XStack>
            </View>

            {/* Delivery Details */}
            <View style={styles.card}>
              <Text fontSize={18} fontWeight="700" color="#1e293b" marginBottom="$3">
                Delivery Details
              </Text>

              <YStack gap="$3">
                <XStack justifyContent="space-between" alignItems="center">
                  <XStack alignItems="center" gap="$2">
                    <Calendar size={16} color="#64748b" />
                    <Text fontSize={14} color="#64748b" fontWeight="500">
                      Delivery Date
                    </Text>
                  </XStack>
                  <Text fontSize={15} fontWeight="700" color="#1e293b">
                    {format(new Date(order.delivery_date), 'MMM d, yyyy')}
                  </Text>
                </XStack>

                <View style={styles.divider} />

                <XStack justifyContent="space-between" alignItems="center">
                  <XStack alignItems="center" gap="$2">
                    <Package size={16} color="#64748b" />
                    <Text fontSize={14} color="#64748b" fontWeight="500">
                      Total Items
                    </Text>
                  </XStack>
                  <Text fontSize={15} fontWeight="700" color="#1e293b">
                    {order.total_items} items
                  </Text>
                </XStack>
              </YStack>
            </View>

            {/* Items Description */}
            <View style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <View style={styles.iconContainer}>
                  <FileText size={20} color={PRIMARY_GREEN} />
                </View>
                <Text fontSize={18} fontWeight="700" color="#1e293b">
                  Items to Deliver
                </Text>
              </XStack>
              <Text fontSize={15} color="#374151" lineHeight={22}>
                {order.items_description}
              </Text>
            </View>

            {/* Special Instructions */}
            {order.special_instructions && (
              <View style={styles.instructionsCard}>
                <XStack alignItems="center" gap="$2" marginBottom="$2">
                  <AlertCircle size={20} color="#92400e" />
                  <Text fontSize={15} fontWeight="700" color="#92400e">
                    SPECIAL INSTRUCTIONS
                  </Text>
                </XStack>
                <Text fontSize={14} color="#78350f" lineHeight={20}>
                  {order.special_instructions}
                </Text>
              </View>
            )}

            {/* Failure Modal */}
            {showFailureModal && (
              <View style={styles.card}>
                <Text fontSize={18} fontWeight="700" color="#1e293b" marginBottom="$3">
                  Mark as Failed
                </Text>
                <YStack gap="$3">
                  <YStack gap="$2">
                    <Text fontSize={14} fontWeight="600" color="#475569">
                      Failure Reason *
                    </Text>
                    <TextArea
                      placeholder="e.g., Store closed, Unable to contact recipient..."
                      value={failureReason}
                      onChangeText={setFailureReason}
                      numberOfLines={4}
                      style={styles.textarea}
                    />
                  </YStack>

                  <XStack gap="$2">
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#ef4444', flex: 1 }]}
                      onPress={handleMarkFailed}
                      disabled={actionLoading}
                      activeOpacity={0.8}
                    >
                      {actionLoading ? (
                        <Spinner color="white" size="small" />
                      ) : (
                        <Text fontSize={16} fontWeight="700" color="white">
                          Confirm Failed
                        </Text>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#e2e8f0', flex: 1 }]}
                      onPress={() => setShowFailureModal(false)}
                      activeOpacity={0.8}
                    >
                      <Text fontSize={16} fontWeight="700" color="#1e293b">
                        Cancel
                      </Text>
                    </TouchableOpacity>
                  </XStack>
                </YStack>
              </View>
            )}

            {/* Action Buttons */}
            {order.status !== 'DELIVERED' && order.status !== 'FAILED' && !showFailureModal && (
              <YStack gap="$3" marginTop="$2">
                {order.status === 'ASSIGNED' && (
                  <TouchableOpacity
                    style={[styles.actionButton, { backgroundColor: PRIMARY_GREEN }]}
                    onPress={handleStartDelivery}
                    disabled={actionLoading}
                    activeOpacity={0.8}
                  >
                    {actionLoading ? (
                      <Spinner color="white" size="small" />
                    ) : (
                      <>
                        <Truck size={22} color="white" />
                        <Text fontSize={18} fontWeight="700" color="white">
                          Start Delivery
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}

                {order.status === 'IN_TRANSIT' && (
                  <>
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: PRIMARY_GREEN }]}
                      onPress={handleMarkDelivered}
                      activeOpacity={0.8}
                    >
                      <Camera size={22} color="white" />
                      <Text fontSize={18} fontWeight="700" color="white">
                        Mark as Delivered
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#ef4444' }]}
                      onPress={() => setShowFailureModal(true)}
                      activeOpacity={0.8}
                    >
                      <XCircle size={22} color="white" />
                      <Text fontSize={18} fontWeight="700" color="white">
                        Mark as Failed
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </YStack>
            )}
          </YStack>
        </ScrollView>
      </YStack>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  navButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
  },
  instructionsCard: {
    backgroundColor: '#fef3c7',
    borderRadius: 16,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b',
  },
  textarea: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#1e293b',
    minHeight: 100,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  errorIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  button: {
    marginTop: 24,
    backgroundColor: PRIMARY_GREEN,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
  },
});
