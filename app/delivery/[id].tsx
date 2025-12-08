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
  Phone,
  Map,
  Navigation2,
  DollarSign,
  Fuel,
  Receipt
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
  total_expense: number | null;
  diesel_consumed: number | null;
  diesel_price: number | null;
  total_diesel_cost: number | null;
  store: {
    store_name: string;
    address: string;
    contact_person: string | null;
    contact_number: string | null;
  };
  vehicle?: {
    plate_number: string;
    truck_capacity: number;
  } | null;
  helper?: {
    name: string;
  } | null;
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
          ),
          vehicle:vehicles!vehicle_id (
            plate_number,
            truck_capacity
          ),
          helper:helpers!helper_id (
            name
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

  const handleStartDelivery = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(`/delivery/${id}/start`);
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
              <ArrowLeft size={24} color="white" />
            </TouchableOpacity>
            <YStack flex={1}>
              <Text fontSize={26} fontWeight="900" color="white" letterSpacing={-0.5}>
                {order.order_number}
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
                <Text fontSize={12} fontWeight="800" color="white" letterSpacing={0.5}>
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
              <Text fontSize={13} fontWeight="700" color="#64748b" letterSpacing={0.3} marginBottom="$3">
                DELIVERY LOCATION
              </Text>

              <View style={styles.storeInfoBox}>
                <XStack alignItems="flex-start" gap="$3">
                  <View style={styles.storeIconContainer}>
                    <MapPin size={20} color={PRIMARY_GREEN} />
                  </View>
                  <YStack flex={1} gap="$1.5">
                    <Text fontSize={18} fontWeight="800" color="#1e293b" letterSpacing={-0.3}>
                      {order.store.store_name}
                    </Text>
                    <Text fontSize={14} color="#64748b" lineHeight={20}>
                      {order.store.address}
                    </Text>
                    {order.store.contact_person && (
                      <XStack alignItems="center" gap="$1.5" marginTop="$1">
                        <View style={styles.contactDot} />
                        <Text fontSize={13} color="#64748b" fontWeight="600">
                          {order.store.contact_person}
                        </Text>
                      </XStack>
                    )}
                  </YStack>
                </XStack>
              </View>

              <XStack justifyContent="center" gap="$5" marginTop="$4">
                <YStack alignItems="center" gap="$2">
                  <TouchableOpacity
                    style={[styles.quickActionButton, { backgroundColor: '#4285F4' }]}
                    onPress={() => handleNavigate('google')}
                    activeOpacity={0.8}
                  >
                    <Map size={20} color="white" strokeWidth={2.5} />
                  </TouchableOpacity>
                  <Text fontSize={11} fontWeight="700" color="#64748b">
                    Google
                  </Text>
                </YStack>

                <YStack alignItems="center" gap="$2">
                  <TouchableOpacity
                    style={[styles.quickActionButton, { backgroundColor: '#33CCFF' }]}
                    onPress={() => handleNavigate('waze')}
                    activeOpacity={0.8}
                  >
                    <Navigation2 size={20} color="white" strokeWidth={2.5} />
                  </TouchableOpacity>
                  <Text fontSize={11} fontWeight="700" color="#64748b">
                    Waze
                  </Text>
                </YStack>

                {order.store.contact_number && (
                  <YStack alignItems="center" gap="$2">
                    <TouchableOpacity
                      style={[styles.quickActionButton, { backgroundColor: '#10b981' }]}
                      onPress={handleCallStore}
                      activeOpacity={0.8}
                    >
                      <Phone size={20} color="white" strokeWidth={2.5} />
                    </TouchableOpacity>
                    <Text fontSize={11} fontWeight="700" color="#64748b">
                      Call
                    </Text>
                  </YStack>
                )}
              </XStack>
            </View>

            {/* Delivery Details */}
            <View style={styles.card}>
              <Text fontSize={13} fontWeight="700" color="#64748b" letterSpacing={0.3} marginBottom="$3">
                DELIVERY INFO
              </Text>

              <YStack gap="$2.5">
                <View style={styles.infoRow}>
                  <XStack alignItems="center" gap="$2">
                    <View style={styles.infoIconContainer}>
                      <Calendar size={16} color={PRIMARY_GREEN} />
                    </View>
                    <Text fontSize={13} color="#64748b" fontWeight="600">
                      Delivery Date
                    </Text>
                  </XStack>
                  <Text fontSize={14} fontWeight="800" color="#1e293b">
                    {format(new Date(order.delivery_date), 'MMM d, yyyy')}
                  </Text>
                </View>

                <View style={styles.infoRow}>
                  <XStack alignItems="center" gap="$2">
                    <View style={styles.infoIconContainer}>
                      <Package size={16} color={PRIMARY_GREEN} />
                    </View>
                    <Text fontSize={13} color="#64748b" fontWeight="600">
                      Total Items
                    </Text>
                  </XStack>
                  <Text fontSize={14} fontWeight="800" color="#1e293b">
                    {order.total_items} items
                  </Text>
                </View>
              </YStack>
            </View>

            {/* Vehicle & Helper Info */}
            {(order.vehicle || order.helper) && (
              <View style={styles.card}>
                <Text fontSize={13} fontWeight="700" color="#64748b" letterSpacing={0.3} marginBottom="$3">
                  TRIP DETAILS
                </Text>

                <YStack gap="$2.5">
                  {order.vehicle && (
                    <View style={styles.infoRow}>
                      <XStack alignItems="center" gap="$2">
                        <View style={styles.infoIconContainer}>
                          <Truck size={16} color={PRIMARY_GREEN} />
                        </View>
                        <YStack flex={1}>
                          <Text fontSize={13} color="#64748b" fontWeight="600">
                            Vehicle
                          </Text>
                          <Text fontSize={11} color="#94a3b8" fontWeight="500">
                            {order.vehicle.truck_capacity.toFixed(1)} m³ capacity
                          </Text>
                        </YStack>
                      </XStack>
                      <Text fontSize={14} fontWeight="800" color="#1e293b">
                        {order.vehicle.plate_number}
                      </Text>
                    </View>
                  )}

                  {order.helper && (
                    <View style={styles.infoRow}>
                      <XStack alignItems="center" gap="$2">
                        <View style={styles.infoIconContainer}>
                          <FileText size={16} color={PRIMARY_GREEN} />
                        </View>
                        <Text fontSize={13} color="#64748b" fontWeight="600">
                          Helper
                        </Text>
                      </XStack>
                      <Text fontSize={14} fontWeight="800" color="#1e293b">
                        {order.helper.name}
                      </Text>
                    </View>
                  )}
                </YStack>
              </View>
            )}

            {/* Items Description */}
            <View style={styles.card}>
              <Text fontSize={13} fontWeight="700" color="#64748b" letterSpacing={0.3} marginBottom="$3">
                ITEMS TO DELIVER
              </Text>
              <View style={styles.descriptionBox}>
                <Text fontSize={14} color="#1e293b" lineHeight={22} fontWeight="500">
                  {order.items_description}
                </Text>
              </View>
            </View>

            {/* Financial Details */}
            {(order.total_expense !== null || order.total_diesel_cost !== null) && (
              <View style={styles.card}>
                <Text fontSize={13} fontWeight="700" color="#64748b" letterSpacing={0.3} marginBottom="$3">
                  FINANCIAL DETAILS
                </Text>

                <YStack gap="$2.5">
                  {order.total_diesel_cost !== null && order.total_diesel_cost > 0 && (
                    <View style={styles.infoRow}>
                      <XStack alignItems="center" gap="$2">
                        <View style={styles.infoIconContainer}>
                          <Fuel size={16} color={PRIMARY_GREEN} />
                        </View>
                        <YStack flex={1}>
                          <Text fontSize={13} color="#64748b" fontWeight="600">
                            Diesel Cost
                          </Text>
                          {order.diesel_consumed && (
                            <Text fontSize={11} color="#94a3b8" fontWeight="500">
                              {order.diesel_consumed.toFixed(2)}L @ ₱{order.diesel_price?.toFixed(2) || 0}/L
                            </Text>
                          )}
                        </YStack>
                      </XStack>
                      <Text fontSize={14} fontWeight="800" color="#1e293b">
                        ₱{order.total_diesel_cost.toFixed(2)}
                      </Text>
                    </View>
                  )}

                  {order.total_expense !== null && order.total_expense > 0 && (
                    <View style={styles.infoRow}>
                      <XStack alignItems="center" gap="$2">
                        <View style={styles.infoIconContainer}>
                          <Receipt size={16} color={PRIMARY_GREEN} />
                        </View>
                        <Text fontSize={13} color="#64748b" fontWeight="600">
                          Total Expenses
                        </Text>
                      </XStack>
                      <Text fontSize={14} fontWeight="800" color="#1e293b">
                        ₱{order.total_expense.toFixed(2)}
                      </Text>
                    </View>
                  )}
                </YStack>
              </View>
            )}

            {/* Special Instructions */}
            {order.special_instructions && (
              <View style={styles.instructionsCard}>
                <XStack alignItems="center" gap="$2" marginBottom="$2">
                  <AlertCircle size={20} color="#92400e" />
                  <Text fontSize={15} fontWeight="800" color="#92400e" letterSpacing={0.5}>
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
                <Text fontSize={19} fontWeight="800" color="#1e293b" marginBottom="$3" letterSpacing={-0.3}>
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
                        <Truck size={24} color="white" />
                        <Text fontSize={18} fontWeight="800" color="white" letterSpacing={-0.3}>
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
                      <Camera size={24} color="white" />
                      <Text fontSize={18} fontWeight="800" color="white" letterSpacing={-0.3}>
                        Mark as Delivered
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#ef4444' }]}
                      onPress={() => setShowFailureModal(true)}
                      activeOpacity={0.8}
                    >
                      <XCircle size={24} color="white" />
                      <Text fontSize={18} fontWeight="800" color="white" letterSpacing={-0.3}>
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
    paddingBottom: 24,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 8,
  },
  backButton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    alignSelf: 'flex-start',
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 18,
    padding: 20,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionButton: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  storeInfoBox: {
    backgroundColor: '#f8fafc',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  storeIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  contactDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: PRIMARY_GREEN,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 10,
  },
  infoIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  descriptionBox: {
    backgroundColor: '#f8fafc',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
  },
  instructionsCard: {
    backgroundColor: '#fef3c7',
    borderRadius: 18,
    padding: 18,
    borderLeftWidth: 5,
    borderLeftColor: '#f59e0b',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  textarea: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 16,
    fontSize: 16,
    color: '#1e293b',
    minHeight: 100,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 18,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 5,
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
    paddingVertical: 16,
    paddingHorizontal: 36,
    borderRadius: 14,
    shadowColor: PRIMARY_GREEN,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  buttonText: {
    color: 'white',
    fontSize: 17,
    fontWeight: '700',
  },
});
