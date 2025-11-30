import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, Alert, Linking } from 'react-native';
import { YStack, XStack, Text, Button, Spinner, TextArea, Input } from 'tamagui';
import {
  ArrowLeft,
  Package,
  MapPin,
  Calendar,
  Clock,
  User,
  FileText,
  Navigation,
  Truck,
  CheckCircle,
  XCircle,
  Camera,
  AlertCircle
} from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { format } from 'date-fns';
import * as Location from 'expo-location';

const PRIMARY_GREEN = '#58a375';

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
  };
  created_at: string;
}

export default function DeliveryDetailsScreen() {
  const router = useRouter();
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
            address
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
    Alert.alert(
      'Start Delivery',
      'Mark this delivery as in transit?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start',
          onPress: async () => {
            setActionLoading(true);
            try {
              const { error } = await supabase
                .from('delivery_orders')
                .update({
                  status: 'IN_TRANSIT',
                  started_at: new Date().toISOString(),
                })
                .eq('id', id);

              if (error) throw error;

              Alert.alert('Success', 'Delivery started!');
              fetchOrderDetails();
            } catch (error: any) {
              Alert.alert('Error', error.message);
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleNavigate = async (app: 'google' | 'waze') => {
    if (!order) return;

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

  const handleMarkDelivered = () => {
    // Navigate to proof of delivery screen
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
      fetchOrderDetails();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ASSIGNED': return '#f59e0b';
      case 'IN_TRANSIT': return '#8b5cf6';
      case 'DELIVERED': return '#10b981';
      case 'FAILED': return '#ef4444';
      default: return '#6b7280';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'ASSIGNED': return 'Pending';
      case 'IN_TRANSIT': return 'In Transit';
      case 'DELIVERED': return 'Delivered';
      case 'FAILED': return 'Failed';
      default: return status;
    }
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f9fafb">
        <Spinner size="large" color={PRIMARY_GREEN} />
        <Text marginTop="$4" color="#6b7280">Loading order details...</Text>
      </YStack>
    );
  }

  if (!order) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f9fafb" padding="$4">
        <AlertCircle size={64} color="#ef4444" />
        <Text fontSize="$6" fontWeight="700" color="#374151" marginTop="$4">
          Order Not Found
        </Text>
        <Button marginTop="$4" onPress={() => router.back()}>
          Go Back
        </Button>
      </YStack>
    );
  }

  return (
    <YStack flex={1} backgroundColor="#f9fafb">
      {/* Header */}
      <LinearGradient
        colors={[PRIMARY_GREEN, '#3a9970']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <YStack paddingTop="$12" paddingBottom="$5" paddingHorizontal="$4">
          <XStack alignItems="center" gap="$3" marginBottom="$4">
            <TouchableOpacity onPress={() => router.back()}>
              <ArrowLeft size={24} color="white" />
            </TouchableOpacity>
            <YStack flex={1}>
              <Text fontSize="$7" fontWeight="900" color="white">
                {order.order_number}
              </Text>
              <XStack alignItems="center" gap="$2" marginTop="$1">
                <YStack
                  paddingHorizontal="$2.5"
                  paddingVertical="$1"
                  borderRadius="$10"
                  backgroundColor="rgba(255,255,255,0.25)"
                >
                  <Text fontSize="$2" fontWeight="700" color="white">
                    {getStatusLabel(order.status)}
                  </Text>
                </YStack>
              </XStack>
            </YStack>
          </XStack>
        </YStack>
      </LinearGradient>

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={true}
      >
        <YStack padding="$4" gap="$4" paddingBottom="$48">
          {/* Store Information */}
          <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
            <XStack alignItems="center" gap="$2" marginBottom="$2">
              <MapPin size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Delivery Location
              </Text>
            </XStack>
            <YStack gap="$2">
              <Text fontSize="$6" fontWeight="700" color="#111827">
                {order.store.store_name}
              </Text>
              <Text fontSize="$4" color="#374151" lineHeight={22} fontWeight="500">
                {order.store.address}
              </Text>
            </YStack>
            <XStack gap="$3" marginTop="$2">
              <Button
                flex={1}
                backgroundColor="#4285F4"
                onPress={() => handleNavigate('google')}
                icon={<Navigation size={20} color="white" />}
                height={48}
                borderRadius="$4"
                pressStyle={{ opacity: 0.8, scale: 0.98 }}
              >
                <Text color="white" fontWeight="700" fontSize="$4">Google Maps</Text>
              </Button>
              <Button
                flex={1}
                backgroundColor="#33CCFF"
                onPress={() => handleNavigate('waze')}
                icon={<Navigation size={20} color="white" />}
                height={48}
                borderRadius="$4"
                pressStyle={{ opacity: 0.8, scale: 0.98 }}
              >
                <Text color="white" fontWeight="700" fontSize="$4">Waze</Text>
              </Button>
            </XStack>
          </YStack>

          {/* Delivery Details */}
          <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
            <Text fontSize="$5" fontWeight="900" color="#111827" marginBottom="$2">
              Delivery Details
            </Text>

            <XStack justifyContent="space-between" alignItems="center">
              <XStack alignItems="center" gap="$2">
                <Calendar size={18} color="#6b7280" />
                <Text fontSize="$4" color="#6b7280" fontWeight="600">
                  Delivery Date
                </Text>
              </XStack>
              <Text fontSize="$5" fontWeight="700" color="#111827">
                {format(new Date(order.delivery_date), 'MMM d, yyyy')}
              </Text>
            </XStack>

            <XStack justifyContent="space-between" alignItems="center">
              <XStack alignItems="center" gap="$2">
                <Package size={18} color="#6b7280" />
                <Text fontSize="$4" color="#6b7280" fontWeight="600">
                  Total Items
                </Text>
              </XStack>
              <Text fontSize="$5" fontWeight="700" color="#111827">
                {order.total_items} items
              </Text>
            </XStack>
          </YStack>

          {/* Items Description */}
          <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
            <XStack alignItems="center" gap="$2" marginBottom="$2">
              <FileText size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Items to Deliver
              </Text>
            </XStack>
            <Text fontSize="$5" color="#111827" lineHeight={24} fontWeight="500">
              {order.items_description}
            </Text>
          </YStack>

          {/* Special Instructions */}
          {order.special_instructions && (
            <YStack backgroundColor="#fef3c7" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#fde68a" gap="$3">
              <XStack alignItems="center" gap="$2">
                <AlertCircle size={20} color="#92400e" />
                <Text fontSize="$5" fontWeight="900" color="#92400e">
                  SPECIAL INSTRUCTIONS
                </Text>
              </XStack>
              <Text fontSize="$5" color="#78350f" lineHeight={24} fontWeight="500">
                {order.special_instructions}
              </Text>
            </YStack>
          )}

          {/* Delivery Notes */}
          {order.delivery_notes && (
            <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
              <Text fontSize="$5" fontWeight="700" color="#111827" marginBottom="$1">
                Delivery Notes
              </Text>
              <Text fontSize="$5" color="#374151" lineHeight={24} fontWeight="500">
                {order.delivery_notes}
              </Text>
            </YStack>
          )}

          {/* Failure Modal */}
          {showFailureModal && (
            <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$4">
              <Text fontSize="$6" fontWeight="900" color="#111827">
                Mark as Failed
              </Text>
              <YStack gap="$2.5">
                <Text fontSize="$4" fontWeight="700" color="#374151">
                  Failure Reason *
                </Text>
                <TextArea
                  placeholder="e.g., Store closed, Unable to contact recipient..."
                  value={failureReason}
                  onChangeText={setFailureReason}
                  numberOfLines={4}
                  backgroundColor="#f9fafb"
                  borderColor="#e5e7eb"
                  borderWidth={1}
                  borderRadius="$4"
                  fontSize="$4"
                  padding="$3.5"
                  minHeight={100}
                />
              </YStack>
              <XStack gap="$3">
                <Button
                  flex={1}
                  backgroundColor="#ef4444"
                  onPress={handleMarkFailed}
                  disabled={actionLoading}
                  height={56}
                  borderRadius="$4"
                  pressStyle={{ opacity: 0.8, scale: 0.98 }}
                >
                  {actionLoading ? (
                    <Spinner color="white" size="large" />
                  ) : (
                    <Text color="white" fontWeight="700" fontSize="$5">Confirm Failed</Text>
                  )}
                </Button>
                <Button
                  flex={1}
                  variant="outlined"
                  onPress={() => setShowFailureModal(false)}
                  height={56}
                  borderRadius="$4"
                  pressStyle={{ opacity: 0.8, scale: 0.98 }}
                >
                  <Text fontWeight="700" fontSize="$5">Cancel</Text>
                </Button>
              </XStack>
            </YStack>
          )}

          {/* Action Buttons - Inside scrollable area */}
          {order.status !== 'DELIVERED' && order.status !== 'FAILED' && !showFailureModal && (
            <YStack
              backgroundColor="white"
              padding="$4"
              borderRadius="$4"
              borderWidth={1}
              borderColor="#e5e7eb"
              gap="$3"
              marginTop="$4"
            >
              {order.status === 'ASSIGNED' && (
                <Button
                  backgroundColor={PRIMARY_GREEN}
                  onPress={handleStartDelivery}
                  disabled={actionLoading}
                  icon={<Truck size={24} color="white" />}
                  size="$6"
                  height={60}
                  borderRadius="$4"
                  pressStyle={{ opacity: 0.8, scale: 0.98 }}
                >
                  {actionLoading ? (
                    <Spinner color="white" size="large" />
                  ) : (
                    <Text color="white" fontWeight="900" fontSize="$6">Start Delivery</Text>
                  )}
                </Button>
              )}

              {order.status === 'IN_TRANSIT' && (
                <>
                  <Button
                    backgroundColor={PRIMARY_GREEN}
                    onPress={handleMarkDelivered}
                    icon={<Camera size={24} color="white" />}
                    size="$6"
                    height={60}
                    borderRadius="$4"
                    pressStyle={{ opacity: 0.8, scale: 0.98 }}
                  >
                    <Text color="white" fontWeight="900" fontSize="$6">Mark as Delivered</Text>
                  </Button>
                  <Button
                    backgroundColor="#ef4444"
                    onPress={() => setShowFailureModal(true)}
                    icon={<XCircle size={24} color="white" />}
                    size="$6"
                    height={60}
                    borderRadius="$4"
                    pressStyle={{ opacity: 0.8, scale: 0.98 }}
                  >
                    <Text color="white" fontWeight="900" fontSize="$6">Mark as Failed</Text>
                  </Button>
                </>
              )}
            </YStack>
          )}
        </YStack>
      </ScrollView>
    </YStack>
  );
}
